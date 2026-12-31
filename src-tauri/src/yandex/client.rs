//! Яндекс Музыка: поиск и воспроизведение.
//!
//! Публичный API `api.music.yandex.net` отдаёт каталог без авторизации,
//! а `download-info` без токена возвращает 30-секундное превью. Если в
//! настройках указан OAuth-токен аккаунта, отдаётся полный трек.

use crate::library::{storage, Track};
use reqwest::{Client, RequestBuilder};
use serde_json::Value;
use std::fs;
use std::sync::Mutex;
use std::time::Duration;

const API_BASE: &str = "https://api.music.yandex.net";
const CHROME_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
/// Соль подписи ссылок на хранилище, которую использует веб-клиент.
const SIGN_SALT: &str = "XGRlBW9FXlekgbPrRHuSiA";

pub struct YandexMusicClient {
    http: Mutex<Client>,
    proxy_url: Mutex<String>,
    /// Скачивание полных треков в кэш идёт по одному (как у YouTube),
    /// чтобы preload и немедленный переход не качали один файл дважды.
    download_lock: tokio::sync::Mutex<()>,
}

fn build_ym_http_client(proxy_url: &str) -> Result<Client, String> {
    let mut builder = Client::builder()
        .user_agent(CHROME_UA)
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(120));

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

fn yandex_cache_file_ok(path: &std::path::Path, expected_duration: Option<u64>) -> bool {
    let len = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    if len < 1024 {
        return false;
    }
    if let Some(expected) = expected_duration {
        if let Some(actual) = storage::probe_duration_secs_file(path) {
            if storage::is_probable_preview(actual, Some(expected as f64)) {
                return false;
            }
        }
    }
    true
}

fn with_token(request: RequestBuilder, token: Option<&str>) -> RequestBuilder {
    match token.map(str::trim) {
        Some(t) if !t.is_empty() => request.header("Authorization", format!("OAuth {}", t)),
        _ => request,
    }
}

fn cover_url(raw: Option<&str>) -> Option<String> {
    raw.map(|uri| format!("https://{}", uri.replace("%%", "400x400")))
}

fn track_id_string(value: &Value) -> Option<String> {
    value
        .as_i64()
        .map(|n| n.to_string())
        .or_else(|| value.as_str().map(str::to_string))
}

fn ym_item_to_track(item: &Value) -> Option<Track> {
    let raw_id = track_id_string(item.get("id")?)?;
    let title = item.get("title").and_then(Value::as_str).unwrap_or("").to_string();
    if title.is_empty() {
        return None;
    }
    let artist = item
        .get("artists")
        .and_then(Value::as_array)
        .map(|list| {
            list.iter()
                .filter_map(|a| a.get("name").and_then(Value::as_str))
                .collect::<Vec<_>>()
                .join(", ")
        })
        .unwrap_or_default();
    let album = item
        .get("albums")
        .and_then(Value::as_array)
        .and_then(|list| list.first())
        .and_then(|a| a.get("title"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let duration = item
        .get("durationMs")
        .and_then(Value::as_u64)
        .map(|ms| ms / 1000)
        .unwrap_or(0);
    let artwork = cover_url(item.get("coverUri").and_then(Value::as_str)).or_else(|| {
        item.get("albums")
            .and_then(Value::as_array)
            .and_then(|list| list.first())
            .and_then(|a| a.get("coverUri"))
            .and_then(Value::as_str)
            .and_then(|uri| cover_url(Some(uri)))
    });

    Some(Track {
        id: format!("ym_{}", raw_id),
        title,
        artist,
        album,
        duration,
        source: "yandex".into(),
        file_path: None,
        stream_url: Some(raw_id),
        artwork_url: artwork,
        genre: None,
    })
}

fn xml_tag(xml: &str, tag: &str) -> Option<String> {
    let open = format!("<{}>", tag);
    let close = format!("</{}>", tag);
    let start = xml.find(&open)? + open.len();
    let end = xml[start..].find(&close)? + start;
    Some(xml[start..end].to_string())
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

impl YandexMusicClient {
    pub fn new() -> Self {
        let saved_proxy = crate::soundcloud::network::load_saved_proxy();
        let http = build_ym_http_client(&saved_proxy).unwrap_or_else(|_| Client::new());
        Self {
            http: Mutex::new(http),
            proxy_url: Mutex::new(saved_proxy),
            download_lock: tokio::sync::Mutex::new(()),
        }
    }

    /// Применяет прокси (CIADPI или ручной) к HTTP-клиенту Яндекс Музыки.
    pub fn set_proxy(&self, new_proxy: String) -> Result<String, String> {
        let trimmed = new_proxy.trim().to_string();
        let client = build_ym_http_client(&trimmed)?;
        *self.http.lock().unwrap() = client;
        *self.proxy_url.lock().unwrap() = trimmed.clone();
        Ok(trimmed)
    }

    /// Возвращает актуальный клиент; если сохранённый прокси изменился
    /// (например, CIADPI поднялся уже после старта приложения) — пересобирает.
    fn http_client(&self) -> Client {
        let saved = crate::soundcloud::network::load_saved_proxy();
        let current = self.proxy_url.lock().unwrap().clone();
        if saved != current {
            if let Ok(new_client) = build_ym_http_client(&saved) {
                *self.http.lock().unwrap() = new_client;
                *self.proxy_url.lock().unwrap() = saved;
            }
        }
        self.http.lock().unwrap().clone()
    }

    /// Поиск треков. Токен не обязателен.
    pub async fn search(&self, query: &str, token: Option<&str>) -> Result<Vec<Track>, String> {
        let http = self.http_client();
        let request = with_token(
            http.get(format!("{}/search", API_BASE)).query(&[
                ("text", query),
                ("type", "track"),
                ("page", "0"),
            ]),
            token,
        );
        let res = request
            .send()
            .await
            .map_err(|e| format!("Яндекс Музыка недоступна: {}", e))?;
        let status = res.status();
        let body = res.text().await.map_err(|e| e.to_string())?;
        if !status.is_success() {
            let snippet: String = body.chars().take(160).collect();
            return Err(format!("Яндекс Музыка: HTTP {} {}", status.as_u16(), snippet));
        }
        let value: Value =
            serde_json::from_str(&body).map_err(|e| format!("Некорректный ответ Яндекса: {}", e))?;
        let results = value
            .pointer("/result/tracks/results")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        Ok(results.iter().filter_map(ym_item_to_track).collect())
    }

    /// Подписанная ссылка на mp3. Без токена это превью (30 секунд).
    pub async fn stream_url(&self, yandex_id: &str, token: Option<&str>) -> Result<String, String> {
        let http = self.http_client();
        let request = with_token(
            http.get(format!("{}/tracks/{}/download-info", API_BASE, yandex_id)),
            token,
        );
        let res = request
            .send()
            .await
            .map_err(|e| format!("Яндекс Музыка недоступна: {}", e))?;
        let status = res.status();
        let body = res.text().await.map_err(|e| e.to_string())?;
        if !status.is_success() {
            let snippet: String = body.chars().take(160).collect();
            return Err(format!("Яндекс Музыка: HTTP {} {}", status.as_u16(), snippet));
        }
        let value: Value =
            serde_json::from_str(&body).map_err(|e| format!("Некорректный ответ Яндекса: {}", e))?;
        let infos = value
            .get("result")
            .and_then(Value::as_array)
            .ok_or_else(|| "Яндекс Музыка не вернула данные трека".to_string())?;

        // 30-секундные превью помечены preview=true. Полный трек
        // предпочитаем всегда, а превью без токена даже не отдаём плееру.
        let full_infos: Vec<&Value> = infos
            .iter()
            .filter(|x| !x.get("preview").and_then(Value::as_bool).unwrap_or(false))
            .collect();
        let pool: Vec<&Value> = if full_infos.is_empty() {
            infos.iter().collect()
        } else {
            full_infos
        };

        let best = pool
            .iter()
            .filter(|x| x.get("codec").and_then(Value::as_str) == Some("mp3"))
            .max_by_key(|x| x.get("bitrate").and_then(Value::as_u64).unwrap_or(0))
            .or_else(|| {
                pool.iter()
                    .max_by_key(|x| x.get("bitrate").and_then(Value::as_u64).unwrap_or(0))
            })
            .ok_or_else(|| "Яндекс Музыка не вернула доступных форматов".to_string())?;

        if best.get("preview").and_then(Value::as_bool).unwrap_or(false) {
            let has_token = token
                .map(str::trim)
                .filter(|t| !t.is_empty())
                .is_some();
            return Err(if has_token {
                "Яндекс Музыка отдаёт только 30-секундное превью: проверь токен или доступность трека"
                    .into()
            } else {
                "Яндекс Музыка без OAuth-токена отдаёт только 30-секундное превью. Добавь токен в Настройки → Источник музыки"
                    .into()
            });
        }

        let info_url = best
            .get("downloadInfoUrl")
            .and_then(Value::as_str)
            .ok_or_else(|| "Яндекс Музыка не вернула ссылку на аудио".to_string())?;

        let xml = http
            .get(info_url)
            .send()
            .await
            .map_err(|e| format!("Хранилище Яндекса недоступно: {}", e))?
            .text()
            .await
            .map_err(|e| e.to_string())?;

        let host = xml_tag(&xml, "host").ok_or_else(|| "Нет host в ответе Яндекса".to_string())?;
        let path = xml_tag(&xml, "path").ok_or_else(|| "Нет path в ответе Яндекса".to_string())?;
        let ts = xml_tag(&xml, "ts").ok_or_else(|| "Нет ts в ответе Яндекса".to_string())?;
        let s = xml_tag(&xml, "s").ok_or_else(|| "Нет подписи в ответе Яндекса".to_string())?;

        let sign_input = format!("{}{}{}", SIGN_SALT, path.trim_start_matches('/'), s);
        let sign = md5_hex(sign_input.as_bytes());

        Ok(format!("https://{}/get-mp3/{}/{}{}", host, sign, ts, path))
    }

    /// Готовит полный трек для проигрывателя: скачивает mp3 во временный кэш
    /// (как SoundCloud/YouTube) и возвращает локальный путь. Превью отсекаются,
    /// чтобы WebView не упирался в CSP/CORS и не играл 30 секунд.
    pub async fn prepare_stream_to_temp(
        &self,
        yandex_id: &str,
        token: Option<&str>,
        expected_duration: Option<u64>,
    ) -> Result<String, String> {
        let safe_id = crate::security::sanitize_component(yandex_id);
        let cache_dir = storage::get_base_dir().join("stream_cache");
        let _ = fs::create_dir_all(&cache_dir);
        let file_path = cache_dir.join(format!("ym_{}.mp3", safe_id));

        let _guard = self.download_lock.lock().await;

        if file_path.exists() {
            if yandex_cache_file_ok(&file_path, expected_duration) {
                return Ok(file_path.to_string_lossy().to_string());
            }
            let _ = fs::remove_file(&file_path);
        }

        let http = self.http_client();
        let url = self.stream_url(yandex_id, token).await?;
        let res = http
            .get(&url)
            .header("Accept", "*/*")
            .send()
            .await
            .map_err(|e| format!("Не удалось скачать трек Яндекс Музыки: {}", e))?;
        if !res.status().is_success() {
            return Err(format!(
                "Не удалось скачать трек Яндекс Музыки: HTTP {}",
                res.status().as_u16()
            ));
        }
        let bytes = res.bytes().await.map_err(|e| e.to_string())?;
        if bytes.len() < 1024 {
            return Err("Яндекс Музыка вернула пустой аудиофайл".into());
        }
        if let Some(actual) = storage::probe_duration_secs_bytes(&bytes) {
            if storage::is_probable_preview(actual, expected_duration.map(|d| d as f64)) {
                return Err("YANDEX_PREVIEW_ONLY".into());
            }
        }

        let tmp_path = cache_dir.join(format!("ym_{}.mp3.part", safe_id));
        fs::write(&tmp_path, &bytes).map_err(|e| format!("Ошибка записи на диск: {}", e))?;
        fs::rename(&tmp_path, &file_path).map_err(|e| format!("Ошибка сохранения трека: {}", e))?;
        Ok(file_path.to_string_lossy().to_string())
    }

    /// Скачивает трек в офлайн-коллекцию.
    pub async fn download_track(
        &self,
        mut track: Track,
        token: Option<&str>,
    ) -> Result<Track, String> {
        let yandex_id = track
            .stream_url
            .clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| track.id.strip_prefix("ym_").map(str::to_string))
            .ok_or_else(|| "У трека нет идентификатора Яндекс Музыки".to_string())?;

        let http = self.http_client();
        let url = self.stream_url(&yandex_id, token).await?;
        let res = http
            .get(&url)
            .header("Accept", "*/*")
            .send()
            .await
            .map_err(|e| format!("Не удалось скачать трек: {}", e))?;
        if !res.status().is_success() {
            return Err(format!("Не удалось скачать трек: HTTP {}", res.status().as_u16()));
        }
        let bytes = res.bytes().await.map_err(|e| e.to_string())?;
        if bytes.len() < 1024 {
            return Err("Яндекс Музыка вернула пустой аудиофайл".into());
        }
        if let Some(actual) = storage::probe_duration_secs_bytes(&bytes) {
            if storage::is_probable_preview(actual, Some(track.duration as f64)) {
                return Err("YANDEX_PREVIEW_ONLY".into());
            }
        }

        let safe_name = sanitize_file_name(&format!("{} - {}", track.artist, track.title));
        let safe_id = crate::security::sanitize_component(&track.id);
        let file_path = storage::get_downloads_dir()
            .join(format!("{}_{}.mp3", safe_name.trim(), safe_id));
        fs::write(&file_path, &bytes).map_err(|e| format!("Ошибка записи на диск: {}", e))?;

        track.source = "offline".into();
        track.file_path = Some(file_path.to_string_lossy().to_string());

        let mut data = storage::load_data();
        data.offline_tracks.retain(|t| t.id != track.id);
        data.offline_tracks.push(track.clone());
        storage::save_data(&data)?;

        Ok(track)
    }
}

/// MD5 (RFC 1321) — нужен для подписи ссылок хранилища Яндекса.
pub fn md5_hex(input: &[u8]) -> String {
    const SHIFTS: [u32; 64] = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5,
        9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10,
        15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const K: [u32; 64] = [
        0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613,
        0xfd469501, 0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193,
        0xa679438e, 0x49b40821, 0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d,
        0x02441453, 0xd8a1e681, 0xe7d3fbc8, 0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed,
        0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a, 0xfffa3942, 0x8771f681, 0x6d9d6122,
        0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70, 0x289b7ec6, 0xeaa127fa,
        0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665, 0xf4292244,
        0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
        0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb,
        0xeb86d391,
    ];

    let mut a0: u32 = 0x67452301;
    let mut b0: u32 = 0xefcdab89;
    let mut c0: u32 = 0x98badcfe;
    let mut d0: u32 = 0x10325476;

    let mut msg = input.to_vec();
    let bit_len = (input.len() as u64).wrapping_mul(8);
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_le_bytes());

    for chunk in msg.chunks_exact(64) {
        let m: [u32; 16] = std::array::from_fn(|i| {
            u32::from_le_bytes([chunk[i * 4], chunk[i * 4 + 1], chunk[i * 4 + 2], chunk[i * 4 + 3]])
        });
        let (mut a, mut b, mut c, mut d) = (a0, b0, c0, d0);
        for i in 0..64 {
            let (f, g) = match i {
                0..=15 => ((b & c) | (!b & d), i),
                16..=31 => ((d & b) | (!d & c), (5 * i + 1) % 16),
                32..=47 => (b ^ c ^ d, (3 * i + 5) % 16),
                _ => (c ^ (b | !d), (7 * i) % 16),
            };
            let tmp = d;
            d = c;
            c = b;
            b = b.wrapping_add(
                a.wrapping_add(f)
                    .wrapping_add(K[i])
                    .wrapping_add(m[g])
                    .rotate_left(SHIFTS[i]),
            );
            a = tmp;
        }
        a0 = a0.wrapping_add(a);
        b0 = b0.wrapping_add(b);
        c0 = c0.wrapping_add(c);
        d0 = d0.wrapping_add(d);
    }

    let mut out = String::with_capacity(32);
    for word in [a0, b0, c0, d0] {
        for byte in word.to_le_bytes() {
            out.push_str(&format!("{:02x}", byte));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::{md5_hex, YandexMusicClient};

    #[test]
    fn md5_known_vectors() {
        assert_eq!(md5_hex(b""), "d41d8cd98f00b204e9800998ecf8427e");
        assert_eq!(md5_hex(b"abc"), "900150983cd24fb0d6963f7d28e17f72");
        assert_eq!(
            md5_hex(b"The quick brown fox jumps over the lazy dog"),
            "9e107d9d372bb6826bd81d3542a419d6"
        );
    }

    /// Живая проверка публичного API Яндекса (запуск: cargo test -- --ignored).
    #[tokio::test]
    #[ignore = "требует доступа к сети"]
    async fn yandex_public_api_smoke() {
        let client = YandexMusicClient::new();
        let tracks = client.search("daft punk", None).await.expect("поиск");
        assert!(!tracks.is_empty(), "поиск вернул пусто");
        let first = tracks
            .iter()
            .find(|t| t.stream_url.is_some())
            .expect("нет трека с id");
        let url = client
            .stream_url(first.stream_url.as_deref().unwrap_or_default(), None)
            .await
            .expect("ссылка на аудио");
        assert!(url.starts_with("https://"), "неожиданная ссылка: {}", url);

        let res = client
            .http_client()
            .get(&url)
            .header("Range", "bytes=0-1")
            .send()
            .await
            .expect("запрос аудио");
        assert!(res.status().is_success() || res.status().as_u16() == 206);
    }
}
