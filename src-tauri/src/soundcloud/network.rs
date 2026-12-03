use crate::library::storage;
use reqwest::{Client, Response};
use std::fs;
use std::time::Duration;

const MAX_ATTEMPTS: usize = 3;

pub async fn build_http_client(proxy_url: Option<&str>) -> Result<Client, String> {
    let mut builder = Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36")
        .http1_only()
        .no_gzip()
        .no_brotli()
        .no_deflate()
        .pool_max_idle_per_host(0)
        .connect_timeout(Duration::from_secs(6))
        .timeout(Duration::from_secs(60));

    let effective_proxy = proxy_url
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && s != "direct")
        .or_else(|| {
            std::env::var("HTTPS_PROXY")
                .or_else(|_| std::env::var("ALL_PROXY"))
                .ok()
        });

    if let Some(p_url) = effective_proxy {
        let proxy = reqwest::Proxy::all(&p_url)
            .map_err(|e| format!("Неверный формат адреса прокси ({}): {}", p_url, e))?;
        builder = builder.proxy(proxy);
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
            Ok(resp) => match read_body(resp).await {
                Ok((status, buffer)) => return Ok((status, buffer)),
                Err(e) => last_error = e,
            },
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
            tokio::time::sleep(Duration::from_millis(350)).await;
        }
    }

    Err(last_error)
}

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
    let _ = fs::write(path, proxy);
}
