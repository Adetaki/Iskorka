use super::{network, parser};
use crate::library::{Track, storage};
use futures_util::future::join_all;
use rand::seq::SliceRandom;
use regex::Regex;
use reqwest::Client;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::sync::Mutex;
use std::time::Duration;

pub struct SoundCloudClient {
    api_http: Client,
    media_http: tokio::sync::RwLock<Client>,
    proxy_url: Mutex<String>,
    client_id: Mutex<Option<String>>,
}

impl SoundCloudClient {
    pub async fn new() -> Self {
        let saved_proxy = network::load_saved_proxy();
        let api_http = network::build_http_client(Some("direct"))
            .await
            .unwrap_or_else(|_| Client::new());
        let media_http = network::build_http_client(Some(&saved_proxy))
            .await
            .unwrap_or_else(|_| Client::new());

        Self {
            api_http,
            media_http: tokio::sync::RwLock::new(media_http),
            proxy_url: Mutex::new(saved_proxy),
            client_id: Mutex::new(load_cached_client_id()),
        }
    }

    pub fn get_proxy(&self) -> String {
        self.proxy_url.lock().unwrap().clone()
    }

    pub async fn set_proxy(&self, new_proxy: String) -> Result<String, String> {
        let trimmed = new_proxy.trim().to_string();
        let new_client = network::build_http_client(Some(&trimmed)).await?;
        *self.media_http.write().await = new_client;
        *self.proxy_url.lock().unwrap() = trimmed.clone();
        network::save_proxy(&trimmed);
        Ok(trimmed)
    }

    async fn get_api_bytes(&self, url: &str) -> Result<(u16, Vec<u8>), String> {
        network::fetch_bytes(&self.api_http, url, "").await
    }

    async fn get_media_bytes(&self, url: &str) -> Result<(u16, Vec<u8>), String> {
        let client = self.media_http.read().await.clone();
        let proxy = self.get_proxy();
        network::fetch_bytes(&client, url, &proxy).await
    }

    pub async fn download_raw_bytes(&self, url: &str) -> Result<Vec<u8>, String> {
        for attempt in 0..2 {
            match self.get_media_bytes(url).await {
                Ok((status, bytes)) if status < 400 => return Ok(bytes),
                Ok((status, _)) => return Err(format!("Сервер вернул статус {}", status)),
                Err(_) if attempt == 0 => tokio::time::sleep(Duration::from_millis(250)).await,
                Err(e) => return Err(e),
            }
        }
        Err("Не удалось загрузить данные".into())
    }

    pub async fn download_chunked_bypass(&self, url: &str) -> Result<Vec<u8>, String> {
        self.download_raw_bytes(url).await
    }

    async fn validate_client_id(&self, id: &str) -> bool {
        let url = format!(
            "https://api-v2.soundcloud.com/search/tracks?q=a&client_id={}&limit=1",
            id
        );
        matches!(self.get_api_bytes(&url).await, Ok((200, _)))
    }

    pub async fn get_client_id(&self, force_refresh: bool) -> Result<String, String> {
        if !force_refresh {
            if let Some(id) = self.client_id.lock().unwrap().clone() {
                return Ok(id);
            }
        }

        let script_re = Regex::new(r#"https?://[a-zA-Z0-9\-_.]+/[a-zA-Z0-9\-_./]+\.js"#).unwrap();
        let id_re = Regex::new(r#"client_id\s*[:=]\s*["']([a-zA-Z0-9]{32})["']"#).unwrap();

        for page in ["https://soundcloud.com", "https://m.soundcloud.com"] {
            if let Ok((_, body)) = self.get_api_bytes(page).await {
                let html = String::from_utf8_lossy(&body);
                let mut all_urls: Vec<String> = script_re
                    .find_iter(&html)
                    .map(|m| m.as_str().to_string())
                    .filter(|u| u.contains("sndcdn.com") || u.contains("soundcloud.com"))
                    .collect();
                all_urls.reverse();
                let urls: Vec<String> = all_urls.into_iter().take(12).collect();

                let results: Vec<Result<(u16, Vec<u8>), String>> =
                    join_all(urls.iter().map(|u| self.get_api_bytes(u))).await;

                for item in results.into_iter().flatten() {
                    let js_bytes: Vec<u8> = item.1;
                    let js = String::from_utf8_lossy(&js_bytes);
                    for cap in id_re.captures_iter(&js) {
                        if let Some(m) = cap.get(1) {
                            let id = m.as_str().to_string();
                            if self.validate_client_id(&id).await {
                                *self.client_id.lock().unwrap() = Some(id.clone());
                                save_cached_client_id(&id);
                                return Ok(id);
                            }
                        }
                    }
                }
            }
        }

        Err("Не удалось извлечь client_id".into())
    }

    pub async fn search(&self, query: &str) -> Result<Vec<Track>, String> {
        let id = self.get_client_id(false).await?;
        let q = urlencoding::encode(query);
        let url = format!(
            "https://api-v2.soundcloud.com/search/tracks?q={}&client_id={}&limit=30",
            q, id
        );

        let (status, body) = self.get_api_bytes(&url).await?;
        if status == 401 || status == 403 {
            let fresh = self.get_client_id(true).await?;
            let retry = format!(
                "https://api-v2.soundcloud.com/search/tracks?q={}&client_id={}&limit=30",
                q, fresh
            );
            let (_, retry_body) = self.get_api_bytes(&retry).await?;
            return parser::parse_collection_bytes(&retry_body);
        }
        parser::parse_collection_bytes(&body)
    }

    pub async fn get_wave_tracks(
        &self,
        seed_track_id: Option<String>,
        fallback_query: Option<String>,
        exclude_ids: &[String],
    ) -> Result<Vec<Track>, String> {
        let id = self.get_client_id(false).await?;
        let data = storage::load_data();
        let mut raw_pool = Vec::new();

        // Собираем разнообразный набор сидов: текущий трек + случайные из избранного + случайные из истории
        let mut candidate_seeds: Vec<String> = Vec::new();
        if let Some(s) = seed_track_id {
            if s.starts_with("sc_") {
                candidate_seeds.push(s);
            }
        }

        let mut fav_seeds: Vec<String> = data
            .favorites
            .iter()
            .filter(|s| s.starts_with("sc_"))
            .cloned()
            .collect();
        let mut hist_seeds: Vec<String> = data
            .history_seeds
            .iter()
            .filter(|s| s.starts_with("sc_"))
            .cloned()
            .collect();

        {
            let mut rng = rand::thread_rng();
            fav_seeds.shuffle(&mut rng);
            hist_seeds.shuffle(&mut rng);
        }

        // Добавляем до 2 случайных лайкнутых треков
        for s in fav_seeds.into_iter().take(2) {
            if !candidate_seeds.contains(&s) {
                candidate_seeds.push(s);
            }
        }
        // Добавляем до 2 случайных треков из истории прослушиваний
        for s in hist_seeds.into_iter().take(2) {
            if !candidate_seeds.contains(&s) {
                candidate_seeds.push(s);
            }
        }

        // Запрашиваем похожие треки по всем выбранным сидам ПАРАЛЛЕЛЬНО
        let related_urls: Vec<String> = candidate_seeds
            .into_iter()
            .take(4)
            .filter_map(|seed| {
                seed.strip_prefix("sc_").map(|num_id| {
                    format!(
                        "https://api-v2.soundcloud.com/tracks/{}/related?client_id={}&limit=25",
                        num_id, id
                    )
                })
            })
            .collect();

        let related_responses = join_all(related_urls.iter().map(|u| self.get_api_bytes(u))).await;
        for resp in related_responses.into_iter().flatten() {
            if let Ok(mut rel) = parser::parse_collection_bytes(&resp.1) {
                raw_pool.append(&mut rel);
            }
        }

        // Если база сидов ещё маленькая или выдало мало треков — подмешиваем поиск по жанру/исполнителю
        if raw_pool.len() < 15 {
            if let Some(q) = fallback_query
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                if let Ok(mut searched) = self.search(q).await {
                    raw_pool.append(&mut searched);
                }
            }
        }

        if raw_pool.len() < 8 {
            let defaults = [
                "digicore",
                "hyperpop",
                "dark electronic",
                "phonk drift",
                "ambient breakcore",
                "witch house",
            ];
            let pick = {
                let mut rng = rand::thread_rng();
                defaults.choose(&mut rng).copied().unwrap_or("electronic")
            };
            if let Ok(mut extra) = self.search(pick).await {
                raw_pool.append(&mut extra);
            }
        }

        // Перемешиваем пул ДО фильтрации, чтобы треки от разных сидов шли вперемешку
        {
            let mut rng = rand::thread_rng();
            raw_pool.shuffle(&mut rng);
        }

        let exclude_set: HashSet<&String> = exclude_ids.iter().collect();
        let mut seen_ids = HashSet::new();
        let mut seen_titles = HashSet::new();
        let mut artist_counts: HashMap<String, usize> = HashMap::new();
        let mut result = Vec::new();

        for track in raw_pool {
            if exclude_set.contains(&track.id) || !seen_ids.insert(track.id.clone()) {
                continue;
            }

            // Отсеиваем перезаливы одного трека под разными ID
            let title_key = format!(
                "{}::{}",
                track.artist.trim().to_lowercase(),
                track.title.trim().to_lowercase()
            );
            if !seen_titles.insert(title_key) {
                continue;
            }

            // Не больше 2 треков одного исполнителя за одну пачку волны
            let artist_key = track.artist.trim().to_lowercase();
            let count = artist_counts.entry(artist_key).or_insert(0);
            if *count >= 2 {
                continue;
            }
            *count += 1;

            result.push(track);
            if result.len() >= 18 {
                break;
            }
        }

        Ok(result)
    }

    pub async fn resolve_stream_url(&self, transcoding_url: &str) -> Result<String, String> {
        let id = self.get_client_id(false).await?;
        let sep = if transcoding_url.contains('?') {
            '&'
        } else {
            '?'
        };
        let url = format!("{}{}client_id={}", transcoding_url, sep, id);
        let (_, body) = self.get_api_bytes(&url).await?;

        let json: Value = serde_json::from_slice(&body).map_err(|e| e.to_string())?;
        json["url"]
            .as_str()
            .map(|s| s.to_string())
            .ok_or_else(|| "Не удалось получить ссылку на поток".into())
    }
}

fn load_cached_client_id() -> Option<String> {
    let path = storage::get_base_dir().join("sc_client_id.txt");
    fs::read_to_string(path)
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| s.len() == 32)
}

fn save_cached_client_id(id: &str) {
    let path = storage::get_base_dir().join("sc_client_id.txt");
    let _ = fs::write(path, id);
}
