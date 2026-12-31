use crate::library::storage;
use reqwest::{Client, Response};
use serde::Serialize;
use std::fs;
use std::time::{Duration, Instant};

const MAX_ATTEMPTS: usize = 4;

pub async fn build_http_client(proxy_url: Option<&str>) -> Result<Client, String> {
    let mut builder = Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36")
        .http1_only()
        .no_gzip()
        .no_brotli()
        .no_deflate()
        .pool_max_idle_per_host(8)
        .pool_idle_timeout(Duration::from_secs(30))
        .tcp_keepalive(Duration::from_secs(30))
        .tcp_nodelay(true)
        .connect_timeout(Duration::from_secs(5))
        .timeout(Duration::from_secs(45));

    let effective_proxy = proxy_url
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && s != "direct")
        .or_else(|| {
            std::env::var("HTTPS_PROXY")
                .or_else(|_| std::env::var("ALL_PROXY"))
                .ok()
        });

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

async fn read_body(resp: Response) -> Result<(u16, Vec<u8>), String> {
    let status = resp.status().as_u16();
    let expected_len = resp.content_length();
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Ошибка чтения тела ответа (HTTP {}): {}", status, e))?;

    if let Some(expected) = expected_len {
        if bytes.len() as u64 != expected {
            return Err(format!(
                "Неполный ответ (HTTP {}): получено {} из {} байт",
                status,
                bytes.len(),
                expected
            ));
        }
    }

    Ok((status, bytes.to_vec()))
}

/// Задержка перед повтором с экспоненциальным ростом и небольшим джиттером.
fn retry_delay(attempt: usize) -> Duration {
    use std::collections::hash_map::RandomState;
    use std::hash::{BuildHasher, Hasher};

    let base_ms = 250u64.saturating_mul(1u64 << attempt.min(3));
    let mut hasher = RandomState::new().build_hasher();
    let now_nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    hasher.write_u64(now_nanos);
    let jitter = hasher.finish() % 150;
    Duration::from_millis(base_ms.min(2500) + jitter)
}

pub async fn fetch_bytes(
    client: &Client,
    url: &str,
    active_proxy: &str,
) -> Result<(u16, Vec<u8>), String> {
    let mut last_error = String::new();

    for attempt in 0..MAX_ATTEMPTS {
        let req = client
            .get(url)
            .header("Accept", "*/*")
            .header("Accept-Encoding", "identity")
            .header("Referer", "https://soundcloud.com/")
            .header("Origin", "https://soundcloud.com");

        match req.send().await {
            Ok(resp) => {
                match read_body(resp).await {
                    Ok((status, buffer)) => {
                        // 5xx отдаём на повтор, если попытки ещё остались
                        if status >= 500 && attempt + 1 < MAX_ATTEMPTS {
                            last_error = format!("Сервер вернул HTTP {}", status);
                        } else {
                            return Ok((status, buffer));
                        }
                    }
                    Err(e) => last_error = e,
                }
            }
            Err(e) => {
                if e.is_connect() {
                    return Err(format!(
                        "Прокси ({}) не отвечает: {}",
                        if active_proxy.is_empty() {
                            "direct"
                        } else {
                            active_proxy
                        },
                        e
                    ));
                }
                last_error = format!("Ошибка сети: {}", e);
            }
        }

        if attempt + 1 < MAX_ATTEMPTS {
            tokio::time::sleep(retry_delay(attempt)).await;
        }
    }

    Err(last_error)
}

#[derive(Debug, Clone, Serialize)]
pub struct EndpointDiagnostic {
    pub name: String,
    pub url: String,
    pub ok: bool,
    pub status: Option<u16>,
    pub latency_ms: Option<u64>,
    pub error: Option<String>,
}

/// Проверяет ключевые хосты SoundCloud через текущий клиент (с учётом прокси).
pub async fn diagnose_endpoints(client: &Client) -> Vec<EndpointDiagnostic> {
    let endpoints: [(&str, &str); 6] = [
        ("SoundCloud API", "https://api-v2.soundcloud.com/"),
        ("SoundCloud Web", "https://soundcloud.com/"),
        ("CDN (sndcdn)", "https://i1.sndcdn.com/"),
        (
            "Playback (media-streaming)",
            "https://playback.media-streaming.soundcloud.cloud/",
        ),
        ("YouTube Music", "https://music.youtube.com/"),
        ("YouTube CDN", "https://i.ytimg.com/"),
    ];

    let mut results = Vec::new();
    for (name, url) in endpoints {
        let started = Instant::now();
        match client
            .get(url)
            .header("Accept", "*/*")
            .timeout(Duration::from_secs(6))
            .send()
            .await
        {
            Ok(resp) => {
                let status = resp.status().as_u16();
                results.push(EndpointDiagnostic {
                    name: name.to_string(),
                    url: url.to_string(),
                    ok: status < 500,
                    status: Some(status),
                    latency_ms: Some(started.elapsed().as_millis() as u64),
                    error: None,
                });
            }
            Err(e) => {
                results.push(EndpointDiagnostic {
                    name: name.to_string(),
                    url: url.to_string(),
                    ok: false,
                    status: None,
                    latency_ms: Some(started.elapsed().as_millis() as u64),
                    error: Some(e.to_string()),
                });
            }
        }
    }
    results
}

#[allow(dead_code)]
pub async fn is_playback_reachable(client: &Client) -> bool {
    let url = "https://playback.media-streaming.soundcloud.cloud/";
    client
        .get(url)
        .timeout(Duration::from_secs(3))
        .send()
        .await
        .is_ok()
}

pub fn load_saved_proxy() -> String {
    let path = storage::get_base_dir().join("proxy_config.txt");
    fs::read_to_string(path)
        .ok()
        .map(|s| s.trim().to_string())
        .unwrap_or_default()
}

pub fn save_proxy(proxy: &str) {
    let path = storage::get_base_dir().join("proxy_config.txt");
    let _ = storage::atomic_write(&path, proxy.trim().as_bytes());
}
