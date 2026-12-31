use super::parser;
use crate::library::{Track, storage};
use regex::Regex;
use reqwest::Client;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::sync::RwLock;

const CHROME_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
const INNERTUBE_KEY_FALLBACK: &str = "AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30";
const INNERTUBE_VERSION_FALLBACK: &str = "1.20261213.16.00";
const PLAYER_KEY: &str = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const VR_CLIENT_VERSION: &str = "1.62.27";
const VR_USER_AGENT: &str = "com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip";

// Зеркала Invidious (запасной путь получения аудио, если youtubei player
// отвечает LOGIN_REQUIRED). Список дополняется из api.invidious.io.
const INVIDIOUS_FALLBACK_HOSTS: &[&str] = &[
    "yt.chocolatemoo53.com",
    "invidious.nerdvpn.de",
    "invidious.tiekoetter.com",
    "inv.nadeko.net",
    "yewtu.be",
    "invidious.f5.si",
    "invidious.privacyredirect.com",
    "iv.melmac.space",
    "invidious.jing.rocks",
    "invidious.materialio.us",
    "inv.us.projectsegfau.lt",
    "invidious.drgns.space",
];

// Piped API — ещё один тип зеркал: отдаёт уже проксированные аудиопотоки.
const PIPED_FALLBACK_HOSTS: &[&str] = &[
    "pipedapi.adminforge.de",
    "api.piped.private.coffee",
    "pipedapi.reallyaweso.me",
    "pipedapi.drgns.space",
    "pipedapi.leptons.xyz",
];

const WEB_CONFIG_MAX_AGE: Duration = Duration::from_secs(3 * 60 * 60);
const WEB_CONFIG_FILE_TTL_SECS: u64 = 24 * 60 * 60;
const INVIDIOUS_HOSTS_TTL: Duration = Duration::from_secs(60 * 60);

#[derive(Clone)]
struct WebConfig {
    key: String,
    version: String,
    visitor: String,
    fetched_at: Instant,
}

const AUDIO_CACHE_TTL: Duration = Duration::from_secs(60 * 60);

#[derive(Debug, Clone)]
pub struct ResolvedAudio {
    pub url: String,
    #[allow(dead_code)]
    pub mime: String,
    pub ext: String,
    /// Ожидаемая длительность из метаданных источника — для отсечения 30-сек превью.
    pub expected_duration: Option<u64>,
}

pub struct YouTubeClient {
    http: RwLock<Client>,
    proxy_url: Mutex<String>,
    web_config: Mutex<Option<WebConfig>>,
    invidious_hosts: Mutex<Option<(Instant, Vec<String>)>>,
    /// Последнее рабочее зеркало: пробуем его первым, чтобы не перебирать
    /// остальные при каждом треке.
    preferred_host: Mutex<Option<String>>,
    // Разрешённые ссылки на аудио живут несколько часов: повторные
    // запросы к player только увеличивают риск bot-check.
    audio_cache: Mutex<HashMap<String, (ResolvedAudio, Instant)>>,
}

fn build_yt_http_client(proxy_url: &str) -> Result<Client, String> {
    let mut builder = Client::builder()
        .user_agent(CHROME_UA)
        .http1_only()
        .no_gzip()
        .no_brotli()
        .no_deflate()
        .pool_max_idle_per_host(8)
        .pool_idle_timeout(Duration::from_secs(30))
        .tcp_keepalive(Duration::from_secs(30))
        .tcp_nodelay(true)
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(120))
        .redirect(reqwest::redirect::Policy::limited(8));

    let trimmed = proxy_url.trim();
    let effective_proxy = if !trimmed.is_empty() && trimmed != "direct" {
        Some(trimmed.to_string())
    } else {
        std::env::var("HTTPS_PROXY")
            .or_else(|_| std::env::var("ALL_PROXY"))
            .ok()
            .filter(|s| !s.trim().is_empty())
    };

    if let Some(p_url) = effective_proxy {
        let validated = crate::security::validate_proxy_url(&p_url)?;
        if !validated.is_empty() && !validated.eq_ignore_ascii_case("direct") {
            let proxy = reqwest::Proxy::all(&validated)
                .map_err(|e| format!("Неверный формат адреса прокси ({}): {}", validated, e))?;
            builder = builder.proxy(proxy);
        }
    }

    builder
        .build()
        .map_err(|e| format!("Ошибка инициализации HTTP: {}", e))
}

fn friendly_error(e: &reqwest::Error) -> String {
    if e.is_timeout() {
        "таймаут соединения".to_string()
    } else if e.is_connect() {
        format!("нет соединения ({})", e)
    } else {
        e.to_string()
    }
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn web_config_path() -> std::path::PathBuf {
    storage::get_base_dir().join("yt_web_config.json")
}

fn load_cached_web_config() -> Option<(String, String, String, u64)> {
    let raw = std::fs::read_to_string(web_config_path()).ok()?;
    let value: Value = serde_json::from_str(&raw).ok()?;
    let key = value.get("key")?.as_str()?.to_string();
    let version = value.get("version")?.as_str()?.to_string();
    let visitor = value
        .get("visitor")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let saved_at = value.get("saved_at")?.as_u64()?;
    if key.is_empty() || version.is_empty() {
        return None;
    }
    Some((key, version, visitor, saved_at))
}

fn save_cached_web_config(key: &str, version: &str, visitor: &str) {
    let path = web_config_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let payload =
        json!({ "key": key, "version": version, "visitor": visitor, "saved_at": now_secs() });
    let _ = std::fs::write(path, payload.to_string());
}

fn parsed_to_track(parsed: parser::ParsedYtTrack) -> Track {
    Track {
        id: format!("yt_{}", parsed.video_id),
        title: parsed.title,
        artist: parsed.artist,
        album: parsed.album,
        duration: parsed.duration,
        source: "youtube".into(),
        file_path: None,
        stream_url: Some(parsed.video_id),
        artwork_url: parsed.thumbnail,
        genre: None,
    }
}

fn value_u64(v: Option<&Value>) -> Option<u64> {
    v.and_then(|x| {
        x.as_u64()
            .or_else(|| x.as_str().and_then(|s| s.parse::<u64>().ok()))
    })
}

fn value_f64(v: Option<&Value>) -> Option<f64> {
    v.and_then(|x| {
        x.as_f64()
            .or_else(|| x.as_str().and_then(|s| s.parse::<f64>().ok()))
    })
}

/// Оценка длительности формата по approxDurationMs или по размеру/битрейту.
fn format_estimated_secs(format: &Value) -> Option<f64> {
    if let Some(ms) = value_f64(format.get("approxDurationMs")) {
        if ms > 1000.0 {
            return Some(ms / 1000.0);
        }
    }
    let content = value_u64(format.get("contentLength")).unwrap_or(0);
    let bitrate = value_u64(format.get("bitrate"))
        .or_else(|| value_u64(format.get("averageBitrate")))
        .unwrap_or(0);
    if content > 0 && bitrate > 0 {
        Some((content as f64 * 8.0) / bitrate as f64)
    } else {
        None
    }
}

fn pick_best_format(formats: &[Value], expected_secs: Option<f64>) -> Result<ResolvedAudio, String> {
    let mut candidates: Vec<(u64, String, String)> = Vec::new();
    for format in formats {
        let mime = format
            .get("mimeType")
            .or_else(|| format.get("type"))
            .and_then(Value::as_str)
            .unwrap_or("");
        if !mime.starts_with("audio/") {
            continue;
        }
        let Some(url) = format
            .get("url")
            .and_then(Value::as_str)
            .filter(|u| !u.is_empty())
        else {
            continue;
        };
        // Формат-превью (например, 30 секунд) не должен попасть в плеер.
        if let (Some(exp), Some(est)) = (expected_secs, format_estimated_secs(format)) {
            if exp > 75.0 && est > 1.0 && est < 45.0 && est < exp * 0.55 {
                continue;
            }
        }
        let bitrate = value_u64(format.get("bitrate"))
            .or_else(|| value_u64(format.get("averageBitrate")))
            .unwrap_or(0);
        candidates.push((bitrate, mime.to_string(), url.to_string()));
    }

    if candidates.is_empty() {
        return Err("нет аудиодорожек".into());
    }

    let mut mp4: Vec<(u64, String, String)> = candidates
        .iter()
        .filter(|(_, mime, _)| mime.starts_with("audio/mp4"))
        .cloned()
        .collect();

    let chosen = if !mp4.is_empty() {
        mp4.sort_by(|a, b| b.0.cmp(&a.0));
        mp4.remove(0)
    } else {
        candidates.sort_by(|a, b| b.0.cmp(&a.0));
        candidates.remove(0)
    };

    let ext = if chosen.1.starts_with("audio/mp4") {
        "m4a"
    } else if chosen.1.starts_with("audio/webm") {
        "webm"
    } else if chosen.1.starts_with("audio/mpeg") {
        "mp3"
    } else {
        "m4a"
    };

    Ok(ResolvedAudio {
        url: chosen.2,
        mime: chosen.1,
        ext: ext.to_string(),
        expected_duration: expected_secs.map(|d| d.round() as u64),
    })
}

async fn resolve_one_invidious(
    client: &Client,
    host: &str,
    video_id: &str,
) -> Result<ResolvedAudio, String> {
    let url = format!("https://{}/api/v1/videos/{}?local=true", host, video_id);
    let resp = client
        .get(&url)
        .header("Accept", "application/json")
        .header("Accept-Language", "en-US,en;q=0.9")
        .timeout(Duration::from_secs(8))
        .send()
        .await
        .map_err(|e| friendly_error(&e))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status().as_u16()));
    }
    let text = resp.text().await.map_err(|e| friendly_error(&e))?;
    let value: Value = serde_json::from_str(&text).map_err(|_| "некорректный JSON".to_string())?;
    if let Some(err) = value.get("error").and_then(Value::as_str) {
        return Err(err.to_string());
    }
    let expected = value_u64(value.get("lengthSeconds"))
        .map(|d| d as f64)
        .or_else(|| value.get("lengthSeconds").and_then(Value::as_f64));

    if let Some(formats) = value.get("adaptiveFormats").and_then(Value::as_array) {
        if let Ok(mut chosen) = pick_best_format(formats, expected) {
            if chosen.url.starts_with('/') {
                chosen.url = format!("https://{}{}", host, chosen.url);
            }
            // При local=true ссылка должна идти через зеркало. Прямые ссылки
            // googlevideo привязаны к IP зеркала и с нашего устройства не откроются.
            if chosen.url.starts_with("https://") && !chosen.url.contains("googlevideo.com") {
                return Ok(chosen);
            }
        }
    }

    // Последний шанс на этом зеркале: готовый проксированный эндпоинт
    // /latest_version для типовых аудио-итагов YouTube.
    for (itag, ext, mime) in [
        ("140", "m4a", "audio/mp4"),
        ("251", "webm", "audio/webm"),
        ("250", "webm", "audio/webm"),
    ] {
        let direct = format!(
            "https://{}/latest_version?id={}&itag={}&local=true",
            host, video_id, itag
        );
        if let Ok(r) = client
            .get(&direct)
            .header("Range", "bytes=0-1")
            .timeout(Duration::from_secs(8))
            .send()
            .await
        {
            if r.status().is_success() || r.status().as_u16() == 206 {
                return Ok(ResolvedAudio {
                    url: direct,
                    mime: mime.to_string(),
                    ext: ext.to_string(),
                    expected_duration: expected.map(|e| e.round() as u64),
                });
            }
        }
    }

    Err("нет пригодных аудиоформатов".to_string())
}

async fn resolve_one_piped(
    client: &Client,
    host: &str,
    video_id: &str,
) -> Result<ResolvedAudio, String> {
    let url = format!("https://{}/streams/{}", host, video_id);
    let resp = client
        .get(&url)
        .header("Accept", "application/json")
        .timeout(Duration::from_secs(8))
        .send()
        .await
        .map_err(|e| friendly_error(&e))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status().as_u16()));
    }
    let value: Value = resp
        .json()
        .await
        .map_err(|_| "некорректный JSON".to_string())?;
    if let Some(err) = value.get("error").and_then(Value::as_str) {
        return Err(err.to_string());
    }
    let expected = value_u64(value.get("duration"))
        .map(|d| d as f64)
        .or_else(|| value.get("duration").and_then(Value::as_f64));
    let streams = value
        .get("audioStreams")
        .and_then(Value::as_array)
        .ok_or_else(|| "нет аудиопотоков".to_string())?;

    let mut formats: Vec<Value> = Vec::new();
    for stream in streams {
        let mime = stream
            .get("mimeType")
            .or_else(|| stream.get("type"))
            .and_then(Value::as_str)
            .unwrap_or("");
        let Some(stream_url) = stream
            .get("url")
            .and_then(Value::as_str)
            .filter(|u| !u.is_empty())
        else {
            continue;
        };
        let bitrate = value_u64(stream.get("bitrate")).unwrap_or(0);
        formats.push(json!({
            "mimeType": mime,
            "url": stream_url,
            "bitrate": bitrate,
        }));
    }

    let mut chosen = pick_best_format(&formats, expected)?;
    if chosen.url.starts_with('/') {
        chosen.url = format!("https://{}{}", host, chosen.url);
    }
    if !chosen.url.starts_with("https://") {
        return Err("некорректная ссылка".to_string());
    }
    if chosen.url.contains("googlevideo.com") {
        return Err("поток не проксируется зеркалом".to_string());
    }
    Ok(chosen)
}

impl YouTubeClient {
    pub async fn new() -> Self {
        let saved_proxy = crate::soundcloud::network::load_saved_proxy();
        let http = build_yt_http_client(&saved_proxy).unwrap_or_else(|_| Client::new());

        let initial_config =
            load_cached_web_config().and_then(|(key, version, visitor, saved_at)| {
                if now_secs().saturating_sub(saved_at) < WEB_CONFIG_FILE_TTL_SECS {
                    Some(WebConfig {
                        key,
                        version,
                        visitor,
                        fetched_at: Instant::now(),
                    })
                } else {
                    None
                }
            });

        Self {
            http: RwLock::new(http),
            proxy_url: Mutex::new(saved_proxy),
            web_config: Mutex::new(initial_config),
            invidious_hosts: Mutex::new(None),
            preferred_host: Mutex::new(None),
            audio_cache: Mutex::new(HashMap::new()),
        }
    }

    #[allow(dead_code)]
    pub fn get_proxy(&self) -> String {
        self.proxy_url.lock().unwrap().clone()
    }

    pub async fn set_proxy(&self, new_proxy: String) -> Result<String, String> {
        let trimmed = new_proxy.trim().to_string();
        let client = build_yt_http_client(&trimmed)?;
        *self.http.write().await = client;
        *self.proxy_url.lock().unwrap() = trimmed.clone();
        Ok(trimmed)
    }

    /// Возвращает актуальный HTTP-клиент. Если сохранённый прокси изменился
    /// (например, CIADPI поднял локальный SOCKS-прокси после старта клиента),
    /// пересобирает клиент на лету.
    async fn http_client(&self) -> Client {
        let saved = crate::soundcloud::network::load_saved_proxy();
        let current = self.proxy_url.lock().unwrap().clone();
        if saved != current {
            if let Ok(new_client) = build_yt_http_client(&saved) {
                *self.http.write().await = new_client;
                *self.proxy_url.lock().unwrap() = saved;
            }
        }
        self.http.read().await.clone()
    }

    async fn scrape_web_config(&self) -> Option<(String, String, String)> {
        let client = self.http_client().await;
        let resp = client
            .get("https://music.youtube.com/")
            .header(
                "Accept",
                "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            )
            .header("Accept-Language", "en-US,en;q=0.9")
            .timeout(Duration::from_secs(15))
            .send()
            .await
            .ok()?;
        if !resp.status().is_success() {
            return None;
        }
        let html = resp.text().await.ok()?;
        let key_re = Regex::new(r#""INNERTUBE_API_KEY":"([^"]+)""#).ok()?;
        let ver_re = Regex::new(r#""INNERTUBE_CLIENT_VERSION":"([^"]+)""#).ok()?;
        let visitor_re = Regex::new(r#""VISITOR_DATA":"([^"]+)""#).ok()?;
        let key = key_re
            .captures(&html)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string())?;
        let version = ver_re
            .captures(&html)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string())?;
        let visitor = visitor_re
            .captures(&html)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string())
            .unwrap_or_default();
        Some((key, version, visitor))
    }

    async fn get_web_config(&self, force: bool) -> (String, String, String) {
        if !force {
            if let Some(cfg) = self.web_config.lock().unwrap().clone() {
                if cfg.fetched_at.elapsed() < WEB_CONFIG_MAX_AGE {
                    return (cfg.key, cfg.version, cfg.visitor);
                }
            }
        }

        if let Some((key, version, visitor)) = self.scrape_web_config().await {
            let cfg = WebConfig {
                key: key.clone(),
                version: version.clone(),
                visitor: visitor.clone(),
                fetched_at: Instant::now(),
            };
            *self.web_config.lock().unwrap() = Some(cfg);
            save_cached_web_config(&key, &version, &visitor);
            return (key, version, visitor);
        }

        if let Some(cfg) = self.web_config.lock().unwrap().clone() {
            return (cfg.key, cfg.version, cfg.visitor);
        }
        if let Some((key, version, visitor, _)) = load_cached_web_config() {
            let cfg = WebConfig {
                key: key.clone(),
                version: version.clone(),
                visitor: visitor.clone(),
                fetched_at: Instant::now(),
            };
            *self.web_config.lock().unwrap() = Some(cfg);
            return (key, version, visitor);
        }

        (
            INNERTUBE_KEY_FALLBACK.to_string(),
            INNERTUBE_VERSION_FALLBACK.to_string(),
            String::new(),
        )
    }

    pub async fn search(&self, query: &str) -> Result<Vec<Track>, String> {
        let q = query.trim();
        if q.is_empty() {
            return Ok(Vec::new());
        }

        let mut last_status: Option<u16> = None;
        for attempt in 0..2 {
            let (key, version, visitor) = self.get_web_config(attempt > 0).await;
            let url = format!(
                "https://music.youtube.com/youtubei/v1/search?prettyPrint=false&key={}",
                key
            );
            let body = json!({
                "context": {
                    "client": {
                        "clientName": "WEB_REMIX",
                        "clientVersion": version,
                        "hl": "en",
                        "gl": "US",
                        "visitorData": visitor
                    }
                },
                "query": q,
                "params": "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D"
            });

            let client = self.http_client().await;
            let resp = client
                .post(&url)
                .header("Accept", "application/json")
                .header("Accept-Language", "en-US,en;q=0.9")
                .header("Origin", "https://music.youtube.com")
                .header("Referer", "https://music.youtube.com/")
                .timeout(Duration::from_secs(20))
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("YouTube Music недоступен: {}", friendly_error(&e)))?;

            let status = resp.status().as_u16();
            if matches!(status, 400 | 401 | 403) {
                last_status = Some(status);
                if attempt == 0 {
                    continue;
                }
            }
            if !(200..300).contains(&status) {
                return Err(format!("YouTube Music вернул статус {}", status));
            }

            let text = resp
                .text()
                .await
                .map_err(|e| format!("Ошибка чтения ответа YouTube Music: {}", friendly_error(&e)))?;
            let value: Value = serde_json::from_str(&text)
                .map_err(|_| "YouTube Music вернул некорректный ответ".to_string())?;
            let parsed = parser::parse_search_response(&value, 30);
            return Ok(parsed.into_iter().map(parsed_to_track).collect());
        }

        Err(format!(
            "YouTube Music отклонил поиск (статус {})",
            last_status.unwrap_or(0)
        ))
    }

    async fn resolve_via_player(&self, video_id: &str) -> Result<ResolvedAudio, String> {
        // Свежий visitorData заметно снижает вероятность bot-check.
        let visitor = self.get_web_config(false).await.2;
        let body = json!({
            "context": {
                "client": {
                    "clientName": "ANDROID_VR",
                    "clientVersion": VR_CLIENT_VERSION,
                    "androidSdkVersion": 32,
                    "osName": "Android",
                    "osVersion": "12L",
                    "deviceMake": "Oculus",
                    "deviceModel": "Quest 3",
                    "hl": "en",
                    "gl": "US",
                    "visitorData": visitor
                }
            },
            "videoId": video_id,
            "contentCheckOk": true,
            "racyCheckOk": true
        });

        let client = self.http_client().await;
        let resp = client
            .post(format!(
                "https://www.youtube.com/youtubei/v1/player?prettyPrint=false&key={}",
                PLAYER_KEY
            ))
            .header("Accept", "application/json")
            .header("Accept-Language", "en-US,en;q=0.9")
            .header("User-Agent", VR_USER_AGENT)
            .header("X-YouTube-Client-Name", "28")
            .header("X-YouTube-Client-Version", VR_CLIENT_VERSION)
            .header("X-Goog-Visitor-Id", visitor)
            .header("Origin", "https://www.youtube.com")
            .header("Referer", "https://www.youtube.com/")
            .timeout(Duration::from_secs(15))
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("player: {}", friendly_error(&e)))?;

        let status = resp.status();
        let text = resp
            .text()
            .await
            .map_err(|e| format!("player: {}", friendly_error(&e)))?;
        if !status.is_success() {
            return Err(format!("player HTTP {}", status.as_u16()));
        }
        let value: Value =
            serde_json::from_str(&text).map_err(|_| "player: некорректный ответ".to_string())?;

        if let Some(playability) = value.get("playabilityStatus") {
            let state = playability
                .get("status")
                .and_then(Value::as_str)
                .unwrap_or("");
            if state != "OK" {
                let reason = playability
                    .get("reason")
                    .and_then(Value::as_str)
                    .unwrap_or(state);
                return Err(format!("player: {}", reason));
            }
        }

        let expected = value
            .pointer("/videoDetails/lengthSeconds")
            .and_then(|v| {
                v.as_f64()
                    .or_else(|| v.as_str().and_then(|s| s.parse::<f64>().ok()))
            });
        let formats = value
            .get("streamingData")
            .and_then(|s| s.get("adaptiveFormats"))
            .and_then(Value::as_array)
            .ok_or_else(|| "player: нет аудиоформатов".to_string())?;
        pick_best_format(formats, expected).map_err(|e| format!("player: {}", e))
    }

    async fn invidious_hosts(&self) -> Vec<String> {
        if let Some((ts, hosts)) = self.invidious_hosts.lock().unwrap().as_ref() {
            if ts.elapsed() < INVIDIOUS_HOSTS_TTL {
                return hosts.clone();
            }
        }

        let mut hosts: Vec<String> = INVIDIOUS_FALLBACK_HOSTS
            .iter()
            .map(|s| s.to_string())
            .collect();

        let client = self.http_client().await;
        if let Ok(resp) = client
            .get("https://api.invidious.io/instances.json?sort_by=health")
            .header("Accept", "application/json")
            .timeout(Duration::from_secs(8))
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(value) = resp.json::<Value>().await {
                    if let Some(list) = value.as_array() {
                        for entry in list {
                            let Some(pair) = entry.as_array() else {
                                continue;
                            };
                            let host = pair
                                .first()
                                .and_then(Value::as_str)
                                .unwrap_or("")
                                .trim()
                                .to_string();
                            let info = pair.get(1);
                            let api_ok = info
                                .and_then(|i| i.get("api"))
                                .and_then(Value::as_bool)
                                .unwrap_or(false);
                            let kind = info
                                .and_then(|i| i.get("type"))
                                .and_then(Value::as_str)
                                .unwrap_or("");
                            let valid_host = !host.is_empty()
                                && host.chars().all(|c| {
                                    c.is_ascii_alphanumeric() || c == '.' || c == '-'
                                });
                            if api_ok
                                && kind == "https"
                                && valid_host
                                && !hosts.contains(&host)
                            {
                                hosts.push(host);
                            }
                        }
                    }
                }
            }
        }

        let static_len = INVIDIOUS_FALLBACK_HOSTS.len();
        let mut ordered: Vec<String> = hosts.iter().take(4).cloned().collect();
        ordered.extend(hosts.iter().skip(static_len).cloned());
        ordered.extend(hosts.iter().skip(4).take(static_len.saturating_sub(4)).cloned());
        ordered.truncate(16);
        *self.invidious_hosts.lock().unwrap() = Some((Instant::now(), ordered.clone()));
        ordered
    }

    async fn resolve_via_invidious(&self, video_id: &str) -> Result<ResolvedAudio, String> {
        let client = self.http_client().await;
        let hosts = self.invidious_hosts().await;
        let preferred = self.preferred_host.lock().unwrap().clone();

        let mut invidious_hosts: Vec<String> = Vec::new();
        if let Some(p) = preferred.filter(|p| !p.is_empty()) {
            invidious_hosts.push(p);
        }
        for host in hosts {
            if !invidious_hosts.contains(&host) {
                invidious_hosts.push(host);
            }
        }

        // Опрашиваем зеркала параллельно: первый успех выигрывает, остальные
        // отменяются. Это быстрее и надёжнее последовательного перебора.
        let mut jobs: Vec<(bool, String)> = invidious_hosts
            .into_iter()
            .take(10)
            .map(|h| (true, h))
            .collect();
        for host in PIPED_FALLBACK_HOSTS {
            jobs.push((false, (*host).to_string()));
        }

        let mut set = tokio::task::JoinSet::new();
        for (is_invidious, host) in jobs {
            let client_clone = client.clone();
            let video = video_id.to_string();
            set.spawn(async move {
                let result = if is_invidious {
                    resolve_one_invidious(&client_clone, &host, &video).await
                } else {
                    resolve_one_piped(&client_clone, &host, &video).await
                };
                (host, result)
            });
        }

        let mut errors: Vec<String> = Vec::new();
        while let Some(joined) = set.join_next().await {
            match joined {
                Ok((host, Ok(audio))) => {
                    *self.preferred_host.lock().unwrap() = Some(host);
                    set.abort_all();
                    return Ok(audio);
                }
                Ok((host, Err(e))) => errors.push(format!("{}: {}", host, e)),
                Err(_) => {}
            }
        }

        let summary = errors
            .into_iter()
            .rev()
            .take(3)
            .collect::<Vec<_>>()
            .join("; ");
        Err(if summary.is_empty() {
            "нет доступных зеркал".to_string()
        } else {
            summary
        })
    }

    pub async fn resolve_audio(&self, video_id: &str) -> Result<ResolvedAudio, String> {
        let id = video_id.trim();
        if id.len() < 5
            || !id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Err("Некорректный идентификатор трека YouTube Music".into());
        }

        {
            let cache = self.audio_cache.lock().unwrap();
            if let Some((audio, at)) = cache.get(id) {
                if at.elapsed() < AUDIO_CACHE_TTL {
                    return Ok(audio.clone());
                }
            }
        }

        let result = match self.resolve_via_player(id).await {
            Ok(audio) => Ok(audio),
            Err(player_err) => match self.resolve_via_invidious(id).await {
                Ok(audio) => Ok(audio),
                Err(mirror_err) => Err(format!(
                    "Не удалось получить поток YouTube Music ({}; зеркало: {})",
                    player_err, mirror_err
                )),
            },
        };

        if let Ok(audio) = &result {
            self.audio_cache
                .lock()
                .unwrap()
                .insert(id.to_string(), (audio.clone(), Instant::now()));
        }

        result
    }

    async fn fetch_audio_bytes_validated(
        &self,
        audio: &ResolvedAudio,
    ) -> Result<Vec<u8>, String> {
        let client = self.http_client().await;
        let resp = client
            .get(&audio.url)
            .header("Accept", "*/*")
            .header("Accept-Language", "en-US,en;q=0.9")
            .header("Range", "bytes=0-")
            .header("Referer", "https://music.youtube.com/")
            .timeout(Duration::from_secs(180))
            .send()
            .await
            .map_err(|e| format!("Ошибка загрузки аудио YouTube Music: {}", friendly_error(&e)))?;

        let status = resp.status();
        if !status.is_success() {
            return Err(format!(
                "Сервер YouTube вернул статус {}",
                status.as_u16()
            ));
        }
        if let Some(content_type) = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
        {
            if content_type.contains("text/html") || content_type.contains("application/json") {
                return Err("Сервер YouTube вернул не аудио".into());
            }
        }

        let bytes = resp
            .bytes()
            .await
            .map_err(|e| format!("Ошибка чтения аудио YouTube Music: {}", friendly_error(&e)))?
            .to_vec();

        if bytes.len() < 1024 {
            return Err("Получен пустой или повреждённый аудиофайл".into());
        }
        if bytes.starts_with(b"#EXTM3U")
            || bytes.starts_with(b"<!DOCTYPE")
            || bytes.starts_with(b"<html")
        {
            return Err("Сервер YouTube вернул не аудио".into());
        }

        // Проверка длительности: 30-секундное превью не должно попасть ни в кэш,
        // ни в плеер, даже если сервер отдал его под видом полного формата.
        if let Some(actual) = storage::probe_duration_secs_bytes(&bytes) {
            if storage::is_probable_preview(actual, audio.expected_duration.map(|d| d as f64)) {
                return Err("YT_PREVIEW_ONLY".into());
            }
        }

        Ok(bytes)
    }

    pub async fn download_full_audio(&self, video_id: &str) -> Result<(Vec<u8>, String), String> {
        let audio = self.resolve_audio(video_id).await?;
        match self.fetch_audio_bytes_validated(&audio).await {
            Ok(bytes) => Ok((bytes, audio.ext)),
            Err(err) if err == "YT_PREVIEW_ONLY" => {
                // Формат из player оказался превью — пробуем зеркало напрямую.
                self.audio_cache.lock().unwrap().remove(video_id);
                let alt = self.resolve_via_invidious(video_id).await?;
                let bytes = self.fetch_audio_bytes_validated(&alt).await?;
                self.audio_cache
                    .lock()
                    .unwrap()
                    .insert(video_id.to_string(), (alt.clone(), Instant::now()));
                Ok((bytes, alt.ext))
            }
            Err(err) => {
                // Ссылка могла протухнуть (403/404) — не держим её в кэше.
                if err.contains("403") || err.contains("404") || err.contains("статус") {
                    self.audio_cache.lock().unwrap().remove(video_id);
                }
                Err(err)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::YouTubeClient;

    /// Живая проверка поиска и получения потока (cargo test -- --ignored).
    #[tokio::test]
    #[ignore = "требует доступа к сети"]
    async fn youtube_search_and_resolve_smoke() {
        let client = YouTubeClient::new().await;
        let tracks = client.search("daft punk").await.expect("поиск");
        assert!(!tracks.is_empty(), "поиск вернул пусто");
        let track = tracks
            .iter()
            .find(|t| t.stream_url.is_some())
            .expect("нет трека с video_id");
        let audio = client
            .resolve_audio(track.stream_url.as_deref().unwrap_or_default())
            .await
            .expect("поток");
        assert!(
            audio.url.starts_with("https://"),
            "неожиданная ссылка: {}",
            audio.url
        );
    }
}