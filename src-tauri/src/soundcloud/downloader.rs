use super::client::SoundCloudClient;
use crate::library::{Track, storage};
use futures_util::{StreamExt, stream};
use regex::Regex;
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

fn resolve_relative_url(base_url: &str, rel: &str) -> String {
    if rel.starts_with("http://") || rel.starts_with("https://") {
        return rel.to_string();
    }
    let clean_base = base_url.split('?').next().unwrap_or(base_url);
    let base_dir = clean_base
        .rfind('/')
        .map(|i| &clean_base[..=i])
        .unwrap_or("");
    format!("{}{}", base_dir, rel)
}

async fn fetch_audio_bytes(
    sc: &SoundCloudClient,
    direct_url: &str,
    my_gen: Option<u64>,
) -> Result<(Vec<u8>, &'static str), String> {
    if let Some(g) = my_gen {
        if stream_gen().load(Ordering::SeqCst) != g {
            return Err("Загрузка отменена при переключении трека".into());
        }
    }

    let raw = sc.download_raw_bytes(direct_url).await?;

    if let Some(g) = my_gen {
        if stream_gen().load(Ordering::SeqCst) != g {
            return Err("Загрузка отменена при переключении трека".into());
        }
    }

    if raw.starts_with(b"#EXTM3U") {
        let playlist = String::from_utf8_lossy(&raw);
        let mut combined = Vec::new();
        let mut is_fmp4 = false;

        let map_re = Regex::new(r#"#EXT-X-MAP:URI="([^"]+)""#).unwrap();
        if let Some(cap) = map_re.captures(&playlist) {
            if let Some(m) = cap.get(1) {
                is_fmp4 = true;
                let init_url = resolve_relative_url(direct_url, m.as_str());
                let init_bytes = sc
                    .download_chunked_bypass(&init_url)
                    .await
                    .map_err(|e| format!("Ошибка init-сегмента HLS: {}", e))?;
                combined.extend_from_slice(&init_bytes);
            }
        }

        let mut seg_urls = Vec::new();
        for line in playlist.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') {
                continue;
            }
            if trimmed.contains(".m4s") || trimmed.contains(".mp4") {
                is_fmp4 = true;
            }
            seg_urls.push(resolve_relative_url(direct_url, trimmed));
        }

        if seg_urls.is_empty() {
            return Err("Плейлист HLS пуст".into());
        }

        let chunks: Vec<Result<Vec<u8>, String>> = stream::iter(seg_urls)
            .map(|url| async move {
                if let Some(g) = my_gen {
                    if stream_gen().load(Ordering::SeqCst) != g {
                        return Err("CANCELLED".to_string());
                    }
                }
                sc.download_chunked_bypass(&url).await
            })
            .buffered(3)
            .collect()
            .await;

        for chunk_res in chunks {
            let chunk = chunk_res.map_err(|e| {
                if e == "CANCELLED" {
                    "Загрузка отменена при переключении трека".to_string()
                } else {
                    format!("Ошибка сегмента HLS: {}", e)
                }
            })?;
            combined.extend_from_slice(&chunk);
        }

        if combined.is_empty() {
            return Err("Не удалось загрузить сегменты HLS-потока".into());
        }

        let ext = if is_fmp4 { "m4a" } else { "mp3" };
        return Ok((combined, ext));
    }

    if raw.len() < 1024 {
        return Err("Получен пустой или повреждённый аудиофайл".into());
    }

    Ok((raw, "mp3"))
}

pub async fn download_track(sc: &SoundCloudClient, mut track: Track) -> Result<Track, String> {
    let transcoding_url = track
        .stream_url
        .as_ref()
        .ok_or_else(|| "У трека нет ссылки для скачивания".to_string())?;

    let _permit = download_semaphore()
        .acquire()
        .await
        .map_err(|e| e.to_string())?;
    let direct_url = sc.resolve_stream_url(transcoding_url).await?;
    let (bytes, ext) = fetch_audio_bytes(sc, &direct_url, None).await?;

    let safe_name: String = format!("{} - {}", track.artist, track.title)
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    // track.id приходит из интерфейса: без очистки через него можно
    // выйти из каталога загрузок (../library.json и т.п.).
    let safe_id = crate::security::sanitize_component(&track.id);
    let file_name = format!("{}_{}.{}", safe_name.trim(), safe_id, ext);

    let file_path = storage::get_downloads_dir().join(file_name);
    fs::write(&file_path, &bytes).map_err(|e| format!("Ошибка записи на диск: {}", e))?;

    track.source = "offline".into();
    track.file_path = Some(file_path.to_string_lossy().to_string());

    let mut data = storage::load_data();
    data.offline_tracks.retain(|t| t.id != track.id);
    data.offline_tracks.push(track.clone());
    storage::save_data(&data)?;

    Ok(track)
}

fn check_cached_track(cache_dir: &std::path::Path, track_id: &str) -> Option<String> {
    for ext in ["m4a", "mp3"] {
        let candidate = cache_dir.join(format!("{}.{}", track_id, ext));
        if candidate.exists() {
            if let Ok(existing) = fs::read(&candidate) {
                if existing.starts_with(b"#EXTM3U") || existing.len() < 1024 {
                    let _ = fs::remove_file(&candidate);
                } else {
                    return Some(candidate.to_string_lossy().to_string());
                }
            }
        }
    }
    None
}

pub async fn proxy_stream_to_temp(
    sc: &SoundCloudClient,
    track_id: &str,
    transcoding_url: &str,
    force: bool,
) -> Result<String, String> {
    // Имя файла кэша строится из track_id, поэтому оставляем только
    // безопасные символы (защита от path traversal).
    let track_id = crate::security::sanitize_component(track_id);
    let track_id = track_id.as_str();
    let my_gen = stream_gen().fetch_add(1, Ordering::SeqCst) + 1;

    let cache_dir = storage::get_base_dir().join("stream_cache");
    let _ = fs::create_dir_all(&cache_dir);

    if force {
        for ext in ["m4a", "mp3"] {
            let _ = fs::remove_file(cache_dir.join(format!("{}.{}", track_id, ext)));
        }
    } else if let Some(cached) = check_cached_track(&cache_dir, track_id) {
        return Ok(cached);
    }

    loop {
        if stream_gen().load(Ordering::SeqCst) != my_gen {
            return Err("Загрузка отменена при переключении трека".into());
        }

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
            notify.notified().await;
            if stream_gen().load(Ordering::SeqCst) != my_gen {
                return Err("Загрузка отменена при переключении трека".into());
            }
            if let Some(cached) = check_cached_track(&cache_dir, track_id) {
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

    if stream_gen().load(Ordering::SeqCst) != my_gen {
        return Err("Загрузка отменена при переключении трека".into());
    }

    if let Some(cached) = check_cached_track(&cache_dir, track_id) {
        return Ok(cached);
    }

    let t0 = Instant::now();
    let direct_url = sc.resolve_stream_url(transcoding_url).await?;
    let (bytes, ext) = fetch_audio_bytes(sc, &direct_url, Some(my_gen)).await?;

    if stream_gen().load(Ordering::SeqCst) != my_gen {
        return Err("Загрузка отменена при переключении трека".into());
    }

    let temp_path = cache_dir.join(format!("{}.{}", track_id, ext));

    fs::write(&temp_path, &bytes).map_err(|e| e.to_string())?;
    eprintln!(
        "[timing] Track {} ready ({} bytes) in {:?}",
        track_id,
        bytes.len(),
        t0.elapsed()
    );
    Ok(temp_path.to_string_lossy().to_string())
}
