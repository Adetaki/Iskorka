use crate::library::{AppData, Playlist, Track, scanner, storage};
use crate::soundcloud::{client::SoundCloudClient, downloader};
use crate::yandex::client::YandexMusicClient;
use crate::youtube::{client::YouTubeClient, downloader as yt_downloader};
use regex::Regex;
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize)]
pub struct ImportedTrackItem {
    pub artist: String,
    pub title: String,
}

#[tauri::command]
pub fn get_library_state() -> Result<(AppData, Vec<Track>), String> {
    let data = storage::load_data();
    let local_tracks = scanner::scan_folders(&data.folders);
    Ok((data, local_tracks))
}

#[tauri::command]
pub fn add_local_folder(
    app: tauri::AppHandle,
    folder_path: String,
) -> Result<(AppData, Vec<Track>), String> {
    use tauri::Manager;

    let mut data = storage::load_data();
    if !data.folders.contains(&folder_path) {
        data.folders.push(folder_path.clone());
        storage::save_data(&data)?;
    }
    // Новый каталог медиатеки сразу разрешаем для asset-протокола,
    // иначе локальные треки не заиграют.
    let _ = app
        .asset_protocol_scope()
        .allow_directory(std::path::Path::new(&folder_path), true);
    let local_tracks = scanner::scan_folders(&data.folders);
    Ok((data, local_tracks))
}

#[tauri::command]
pub fn toggle_favorite(track_id: String) -> Result<Vec<String>, String> {
    let mut data = storage::load_data();
    if let Some(pos) = data.favorites.iter().position(|id| id == &track_id) {
        data.favorites.remove(pos);
    } else {
        data.favorites.push(track_id.clone());
        if !data.history_seeds.contains(&track_id) {
            data.history_seeds.push(track_id);
        }
    }
    storage::save_data(&data)?;
    Ok(data.favorites)
}

#[tauri::command]
pub fn record_play_seed(seed: String) -> Result<(), String> {
    let mut data = storage::load_data();
    data.history_seeds.retain(|s| s != &seed);
    data.history_seeds.push(seed);
    if data.history_seeds.len() > 30 {
        data.history_seeds.remove(0);
    }
    storage::save_data(&data)
}

#[tauri::command]
pub fn create_playlist(name: String) -> Result<Vec<Playlist>, String> {
    let mut data = storage::load_data();
    data.playlists.push(Playlist {
        id: Uuid::new_v4().to_string(),
        name,
        track_ids: Vec::new(),
    });
    storage::save_data(&data)?;
    Ok(data.playlists)
}

#[tauri::command]
pub fn add_to_playlist(playlist_id: String, track_id: String) -> Result<Vec<Playlist>, String> {
    let mut data = storage::load_data();
    if let Some(pl) = data.playlists.iter_mut().find(|p| p.id == playlist_id) {
        if !pl.track_ids.contains(&track_id) {
            pl.track_ids.push(track_id);
        }
    }
    storage::save_data(&data)?;
    Ok(data.playlists)
}

#[tauri::command]
pub async fn sc_search(
    query: String,
    sc: State<'_, SoundCloudClient>,
) -> Result<Vec<Track>, String> {
    sc.search(&query).await
}

#[tauri::command]
pub async fn sc_get_wave(
    seed_track_id: Option<String>,
    fallback_query: Option<String>,
    exclude_ids: Vec<String>,
    sc: State<'_, SoundCloudClient>,
) -> Result<Vec<Track>, String> {
    let data = storage::load_data();
    let effective_seed = seed_track_id.or_else(|| data.history_seeds.last().cloned());
    sc.get_wave_tracks(effective_seed, fallback_query, &exclude_ids)
        .await
}

#[tauri::command]
pub async fn sc_prepare_stream(
    track_id: String,
    transcoding_url: String,
    force: Option<bool>,
    sc: State<'_, SoundCloudClient>,
) -> Result<String, String> {
    downloader::proxy_stream_to_temp(&sc, &track_id, &transcoding_url, force.unwrap_or(false))
        .await
        .map_err(|e| {
            if e.contains("403") {
                "UNAVAILABLE_PLAYBACK".to_string()
            } else {
                e
            }
        })
}

#[tauri::command]
pub async fn sc_download_track(
    track: Track,
    sc: State<'_, SoundCloudClient>,
) -> Result<Track, String> {
    downloader::download_track(&sc, track).await
}

#[tauri::command]
pub async fn yt_search(
    query: String,
    yt: State<'_, YouTubeClient>,
) -> Result<Vec<Track>, String> {
    yt.search(&query).await
}

#[tauri::command]
pub async fn yt_prepare_stream(
    track_id: String,
    video_id: String,
    duration: Option<u64>,
    yt: State<'_, YouTubeClient>,
) -> Result<String, String> {
    yt_downloader::proxy_stream_to_temp(&yt, &track_id, &video_id, duration).await
}

#[tauri::command]
pub async fn yt_download_track(
    track: Track,
    yt: State<'_, YouTubeClient>,
) -> Result<Track, String> {
    yt_downloader::download_track(&yt, track).await
}

#[tauri::command]
pub async fn ym_search(
    query: String,
    token: Option<String>,
    ym: State<'_, YandexMusicClient>,
) -> Result<Vec<Track>, String> {
    ym.search(&query, token.as_deref()).await
}

#[tauri::command]
pub async fn ym_prepare_stream(
    yandex_id: String,
    token: Option<String>,
    duration: Option<u64>,
    ym: State<'_, YandexMusicClient>,
) -> Result<String, String> {
    ym.prepare_stream_to_temp(&yandex_id, token.as_deref(), duration)
        .await
}

#[tauri::command]
pub async fn ym_download_track(
    track: Track,
    token: Option<String>,
    ym: State<'_, YandexMusicClient>,
) -> Result<Track, String> {
    ym.download_track(track, token.as_deref()).await
}

#[tauri::command]
pub fn get_proxy_config(sc: State<'_, SoundCloudClient>) -> String {
    sc.get_proxy()
}

#[tauri::command]
pub async fn set_proxy_config(
    proxy_url: String,
    sc: State<'_, SoundCloudClient>,
    yt: State<'_, YouTubeClient>,
    ym: State<'_, YandexMusicClient>,
) -> Result<String, String> {
    let saved = sc.set_proxy(proxy_url.clone()).await?;
    let _ = yt.set_proxy(saved.clone()).await;
    if let Err(e) = ym.set_proxy(saved.clone()) {
        eprintln!("[proxy] Не удалось применить прокси к Яндекс Музыке: {}", e);
    }
    // Пользователь явно задал прокси в настройках — CIADPI не должен его перезаписывать.
    crate::sidecar::mark_proxy_manual();
    Ok(saved)
}

#[tauri::command]
pub async fn get_track_lyrics(
    track_id: String,
    artist: String,
    title: String,
    duration: Option<f64>,
) -> Result<String, String> {
    crate::soundcloud::lyrics::fetch_genius_lyrics(&track_id, &artist, &title, duration).await
}

fn clean_html_text(raw: &str) -> String {
    let without_tags = Regex::new(r"<[^>]+>")
        .map(|r| r.replace_all(raw, " ").to_string())
        .unwrap_or_else(|_| raw.to_string());

    without_tags
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&mdash;", "—")
        .replace("&ndash;", "–")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .trim()
        .to_string()
}

fn push_unique_item(items: &mut Vec<ImportedTrackItem>, artist: &str, title: &str) {
    let a = artist.trim();
    let t = title.trim();
    if t.is_empty() {
        return;
    }

    let key_a = a.to_lowercase();
    let key_t = t.to_lowercase();

    let exists = items
        .iter()
        .any(|x| x.artist.to_lowercase() == key_a && x.title.to_lowercase() == key_t);
    if !exists {
        items.push(ImportedTrackItem {
            artist: a.to_string(),
            title: t.to_string(),
        });
    }
}

fn parse_tracks_from_html(html: &str) -> Vec<ImportedTrackItem> {
    let mut items = Vec::new();

    if let Ok(re_pair) =
        Regex::new(r#""artist"\s*:\s*"([^"]{1,120})"[^}]{0,300}?"title"\s*:\s*"([^"]{1,140})""#)
    {
        for cap in re_pair.captures_iter(html) {
            let artist = clean_html_text(&cap[1]);
            let title = clean_html_text(&cap[2]);
            if !title.is_empty() && !title.to_lowercase().contains("playlist") {
                push_unique_item(&mut items, &artist, &title);
            }
        }
    }

    if items.is_empty() {
        if let Ok(re_line) = Regex::new(r#">([^<>\n]{3,140}\s+[-–—]\s+[^<>\n]{2,140})<"#) {
            for cap in re_line.captures_iter(html) {
                let text = clean_html_text(&cap[1]);
                if let Some((left, right)) = text
                    .split_once(" - ")
                    .or_else(|| text.split_once(" – "))
                    .or_else(|| text.split_once(" — "))
                {
                    push_unique_item(&mut items, left, right);
                }
            }
        }
    }

    items
}

#[derive(Debug, Serialize)]
pub struct NetworkDiagnostics {
    pub proxy: String,
    pub reachable: bool,
    pub results: Vec<crate::soundcloud::network::EndpointDiagnostic>,
}

#[tauri::command]
pub async fn sc_network_diagnostics(
    sc: State<'_, SoundCloudClient>,
) -> Result<NetworkDiagnostics, String> {
    let proxy = sc.get_proxy();
    let client = sc.media_client().await;
    let results = crate::soundcloud::network::diagnose_endpoints(&client).await;
    let reachable = results.iter().any(|r| r.ok);
    Ok(NetworkDiagnostics {
        proxy,
        reachable,
        results,
    })
}

#[tauri::command]
pub async fn sc_refresh_client_id(sc: State<'_, SoundCloudClient>) -> Result<String, String> {
    sc.get_client_id(true).await
}

const MAX_PLAYLIST_PAGE_BYTES: usize = 4 * 1024 * 1024;

/// Не даёт увести запрос на localhost/в локальную сеть ни напрямую, ни редиректом.
fn public_redirect_policy() -> reqwest::redirect::Policy {
    reqwest::redirect::Policy::custom(|attempt| {
        if attempt.previous().len() >= 5 {
            return attempt.stop();
        }
        match crate::security::validate_public_http_url(attempt.url().as_str()) {
            Ok(_) => attempt.follow(),
            Err(_) => attempt.error(std::io::Error::new(
                std::io::ErrorKind::PermissionDenied,
                "редирект на локальный адрес заблокирован",
            )),
        }
    })
}

#[tauri::command]
pub async fn fetch_public_playlist_tracks(
    url: String,
    sc: State<'_, SoundCloudClient>,
) -> Result<Vec<ImportedTrackItem>, String> {
    let target = crate::security::validate_public_http_url(&url)?;

    let mut builder = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
        .redirect(public_redirect_policy())
        .timeout(std::time::Duration::from_secs(15));

    let proxy_url = sc.get_proxy();
    if !proxy_url.trim().is_empty() {
        let validated = crate::security::validate_proxy_url(&proxy_url)?;
        if !validated.is_empty() && !validated.eq_ignore_ascii_case("direct") {
            let proxy = reqwest::Proxy::all(&validated)
                .map_err(|e| format!("Неверный адрес прокси: {}", e))?;
            builder = builder.proxy(proxy);
        }
    }

    let client = builder
        .build()
        .map_err(|e| format!("Ошибка HTTP-клиента: {}", e))?;

    let mut resp = client
        .get(target.as_str())
        .send()
        .await
        .map_err(|e| format!("Не удалось открыть ссылку: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Страница вернула статус {}", resp.status()));
    }

    let mut html = String::new();
    let mut total = 0usize;
    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("Ошибка чтения ответа: {}", e))?
    {
        total += chunk.len();
        if total > MAX_PLAYLIST_PAGE_BYTES {
            return Err("Страница слишком большая для импорта".into());
        }
        html.push_str(&String::from_utf8_lossy(&chunk));
    }

    let items = parse_tracks_from_html(&html);
    if items.is_empty() {
        return Err(
            "Не удалось вытащить треки по ссылке (страница может требовать вход, капчу или рендериться только в браузере). Вставь список треков текстом или файлом."
                .to_string(),
        );
    }

    Ok(items)
}
