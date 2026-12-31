use super::client::YouTubeClient;
use crate::library::{Track, storage};
use std::collections::HashMap;
use std::fs;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::Instant;
use tokio::sync::{Mutex, Notify, Semaphore};

static IN_FLIGHT: OnceLock<Mutex<HashMap<String, Arc<Notify>>>> = OnceLock::new();
static DOWNLOAD_LIMITER: OnceLock<Semaphore> = OnceLock::new();
static STREAM_GEN: OnceLock<AtomicU64> = OnceLock::new();

fn in_flight_map() -> &'static Mutex<HashMap<String, Arc<Notify>>> {
    IN_FLIGHT.get_or_init(|| Mutex::new(HashMap::new()))
}

fn download_semaphore() -> &'static Semaphore {
    DOWNLOAD_LIMITER.get_or_init(|| Semaphore::new(1))
}

fn stream_gen() -> &'static AtomicU64 {
    STREAM_GEN.get_or_init(|| AtomicU64::new(0))
}

fn check_cached_track(
    cache_dir: &std::path::Path,
    track_id: &str,
    expected_duration: Option<u64>,
) -> Option<String> {
    for ext in ["m4a", "webm", "mp3"] {
        let candidate = cache_dir.join(format!("{}.{}", track_id, ext));
        if candidate.exists() {
            if let Ok(existing) = fs::read(&candidate) {
                if existing.starts_with(b"#EXTM3U")
                    || existing.starts_with(b"<html")
                    || existing.len() < 1024
                {
                    let _ = fs::remove_file(&candidate);
                } else {
                    let is_preview = expected_duration
                        .and_then(|expected| {
                            storage::probe_duration_secs_file(&candidate)
                                .map(|actual| storage::is_probable_preview(actual, Some(expected as f64)))
                        })
                        .unwrap_or(false);
                    if is_preview {
                        let _ = fs::remove_file(&candidate);
                    } else {
                        return Some(candidate.to_string_lossy().to_string());
                    }
                }
            }
        }
    }
    None
}

async fn fetch_audio_bytes(
    yt: &YouTubeClient,
    video_id: &str,
    my_gen: Option<u64>,
) -> Result<(Vec<u8>, String), String> {
    if let Some(g) = my_gen {
        if stream_gen().load(Ordering::SeqCst) != g {
            return Err("Загрузка отменена при переключении трека".into());
        }
    }

    let (bytes, ext) = yt.download_full_audio(video_id).await?;

    if let Some(g) = my_gen {
        if stream_gen().load(Ordering::SeqCst) != g {
            return Err("Загрузка отменена при переключении трека".into());
        }
    }

    Ok((bytes, ext))
}

fn sanitize_file_name(raw: &str) -> String {
    raw.chars()
        .map(|c| {
            if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect()
}

pub async fn download_track(yt: &YouTubeClient, mut track: Track) -> Result<Track, String> {
    let video_id = track
        .stream_url
        .clone()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| track.id.strip_prefix("yt_").map(|s| s.to_string()))
        .ok_or_else(|| "У трека нет идентификатора YouTube Music".to_string())?;

    let _permit = download_semaphore()
        .acquire()
        .await
        .map_err(|e| e.to_string())?;

    let (bytes, ext) = fetch_audio_bytes(yt, &video_id, None).await?;

    if track.duration > 0 {
        if let Some(actual) = storage::probe_duration_secs_bytes(&bytes) {
            if storage::is_probable_preview(actual, Some(track.duration as f64)) {
                return Err("YT_PREVIEW_ONLY".into());
            }
        }
    }

    let safe_name = sanitize_file_name(&format!("{} - {}", track.artist, track.title));
    let safe_id = crate::security::sanitize_component(&track.id);
    let file_path =
        storage::get_downloads_dir().join(format!("{}_{}.{}", safe_name.trim(), safe_id, ext));
    fs::write(&file_path, &bytes).map_err(|e| format!("Ошибка записи на диск: {}", e))?;

    track.source = "offline".into();
    track.file_path = Some(file_path.to_string_lossy().to_string());

    let mut data = storage::load_data();
    data.offline_tracks.retain(|t| t.id != track.id);
    data.offline_tracks.push(track.clone());
    storage::save_data(&data)?;

    Ok(track)
}

pub async fn proxy_stream_to_temp(
    yt: &YouTubeClient,
    track_id: &str,
    video_id: &str,
    expected_duration: Option<u64>,
) -> Result<String, String> {
    let track_id = crate::security::sanitize_component(track_id);
    let track_id = track_id.as_str();
    let cache_dir = storage::get_base_dir().join("stream_cache");
    let _ = fs::create_dir_all(&cache_dir);

    if let Some(cached) = check_cached_track(&cache_dir, track_id, expected_duration) {
        return Ok(cached);
    }

    // Присоединяемся к уже идущей загрузке того же трека (например, preload),
    // не сбрасывая её генерацию.
    loop {
        let existing_notify = {
            let mut map = in_flight_map().lock().await;
            if let Some(notify) = map.get(track_id) {
                Some(notify.clone())
            } else {
                map.insert(track_id.to_string(), Arc::new(Notify::new()));
                None
            }
        };

        if let Some(notify) = existing_notify {
            let _ = tokio::time::timeout(std::time::Duration::from_secs(2), notify.notified()).await;
            if let Some(cached) = check_cached_track(&cache_dir, track_id, expected_duration) {
                return Ok(cached);
            }
            continue;
        }
        break;
    }

    struct InFlightGuard(String);
    impl Drop for InFlightGuard {
        fn drop(&mut self) {
            let id = self.0.clone();
            tauri::async_runtime::spawn(async move {
                if let Some(notify) = in_flight_map().lock().await.remove(&id) {
                    notify.notify_waiters();
                }
            });
        }
    }
    let _guard = InFlightGuard(track_id.to_string());

    let _permit = download_semaphore()
        .acquire()
        .await
        .map_err(|e| e.to_string())?;

    if let Some(cached) = check_cached_track(&cache_dir, track_id, expected_duration) {
        return Ok(cached);
    }

    let my_gen = stream_gen().fetch_add(1, Ordering::SeqCst) + 1;
    let t0 = Instant::now();
    let (bytes, ext) = fetch_audio_bytes(yt, video_id, Some(my_gen)).await?;

    if let Some(actual) = storage::probe_duration_secs_bytes(&bytes) {
        if storage::is_probable_preview(actual, expected_duration.map(|d| d as f64)) {
            return Err("YT_PREVIEW_ONLY".into());
        }
    }

    if stream_gen().load(Ordering::SeqCst) != my_gen {
        return Err("Загрузка отменена при переключении трека".into());
    }

    let temp_path = cache_dir.join(format!("{}.{}", track_id, ext));
    fs::write(&temp_path, &bytes).map_err(|e| e.to_string())?;
    eprintln!(
        "[timing] YT track {} ready ({} bytes) in {:?}",
        track_id,
        bytes.len(),
        t0.elapsed()
    );
    Ok(temp_path.to_string_lossy().to_string())
}
