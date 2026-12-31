use super::{network, parser};
use crate::library::{Track, storage};
use futures_util::future::join_all;
use rand::seq::SliceRandom;
use regex::Regex;
use reqwest::Client;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tokio::sync::Mutex as AsyncMutex;

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub struct SoundCloudClient {
    // Оба клиента заменяются на лету: прокси может включиться уже после старта.
    api_http: tokio::sync::RwLock<Client>,
    media_http: tokio::sync::RwLock<Client>,
    proxy_url: Mutex<String>,
    client_id: Mutex<Option<String>>,
    last_refresh: Mutex<Option<Instant>>,
    refresh_lock: AsyncMutex<()>,
}

impl SoundCloudClient {
    pub async fn new() -> Self {
        let saved_proxy = network::load_saved_proxy();
        // API тоже идёт через локальный обход: при блокировке SoundCloud
        // client_id невозможно получить напрямую.
        let api_http = match network::build_http_client(Some(&saved_proxy)).await {
            Ok(client) => client,
            Err(_) => network::build_http_client(Some("direct"))
                .await
                .unwrap_or_else(|_| Client::new()),
        };
        let media_http = match network::build_http_client(Some(&saved_proxy)).await {
            Ok(client) => client,
            Err(_) => network::build_http_client(Some("direct"))
                .await
                .unwrap_or_else(|_| Client::new()),
        };

        Self {
            api_http: tokio::sync::RwLock::new(api_http),
            media_http: tokio::sync::RwLock::new(media_http),
            proxy_url: Mutex::new(saved_proxy),
            client_id: Mutex::new(load_cached_client_id()),
            last_refresh: Mutex::new(None),
            refresh_lock: AsyncMutex::new(()),
        }
    }

    pub fn get_proxy(&self) -> String {
        lock(&self.proxy_url).clone()
    }

    pub async fn set_proxy(&self, new_proxy: String) -> Result<String, String> {
        let trimmed = crate::security::validate_proxy_url(&new_proxy)?;
        let new_client = network::build_http_client(Some(&trimmed)).await?;
        *self.api_http.write().await = new_client.clone();
        *self.media_http.write().await = new_client;
        *lock(&self.proxy_url) = trimmed.clone();
        network::save_proxy(&trimmed);
        Ok(trimmed)
    }

    pub async fn media_client(&self) -> Client {
        self.media_http.read().await.clone()
    }

    async fn get_api_bytes(&self, url: &str) -> Result<(u16, Vec<u8>), String> {
        let client = self.api_http.read().await.clone();
        let proxy = self.get_proxy();
        network::fetch_bytes(&client, url, &proxy).await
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

    fn cached_client_id(&self) -> Option<String> {
        lock(&self.client_id).clone()
    }

    fn store_client_id(&self, id: &str) {
        *lock(&self.client_id) = Some(id.to_string());
        *lock(&self.last_refresh) = Some(Instant::now());
        save_cached_client_id(id);
    }

    /// client_id добывается локально с сайта SoundCloud, проверяется запросом
    /// к API и кэшируется на диск. Ничего не зашито в бинарник.
    pub async fn get_client_id(&self, force_refresh: bool) -> Result<String, String> {
        if !force_refresh {
            if let Some(id) = self.cached_client_id() {
                return Ok(id);
            }
        }

        // Сериализуем обновление: параллельные запросы не должны ходить
        // на SoundCloud десятками одновременных попыток.
        let _guard = self.refresh_lock.lock().await;

        if !force_refresh {
            if let Some(id) = self.cached_client_id() {
                return Ok(id);
            }
        } else if let Some(id) = self.cached_client_id() {
            // Другая задача могла только что обновить id, пока мы ждали лок.
            let refreshed_recently = (*lock(&self.last_refresh))
                .map(|at| at.elapsed() < Duration::from_secs(5))
                .unwrap_or(false);
            if refreshed_recently {
                return Ok(id);
            }
        }

        let id = self.discover_client_id().await?;
        self.store_client_id(&id);
        Ok(id)
    }

    async fn discover_client_id(&self) -> Result<String, String> {
        let script_re = Regex::new(r#"https?://[a-zA-Z0-9\-_.]+/[a-zA-Z0-9\-_./]+\.js(?:\?[^"'\s]*)?"#)
            .expect("статический regex");
        let id_res = [
            Regex::new(r#"client_id\s*[:=]\s*["']([a-zA-Z0-9]{32})["']"#)
                .expect("статический regex"),
            Regex::new(r#"client_id=([a-zA-Z0-9]{32})"#).expect("статический regex"),
        ];

        for page in ["https://soundcloud.com", "https://m.soundcloud.com"] {
            let Ok((status, body)) = self.get_api_bytes(page).await else {
                continue;
            };
            if status >= 400 {
                continue;
            }
            let html = String::from_utf8_lossy(&body);

            let mut candidates: Vec<String> = Vec::new();
            let mut push_candidate = |c: &str| {
                if c.len() == 32 && !candidates.iter().any(|x| x == c) {
                    candidates.push(c.to_string());
                }
            };

            // 1. Inline-скрипты страницы.
            for re in &id_res {
                for cap in re.captures_iter(&html) {
                    if let Some(m) = cap.get(1) {
                        push_candidate(m.as_str());
                    }
                }
            }

            // 2. Внешние бандлы: свежие обычно в конце страницы.
            let mut seen_urls = HashSet::new();
            let mut urls: Vec<String> = script_re
                .find_iter(&html)
                .map(|m| m.as_str().to_string())
                .filter(|u| u.contains("sndcdn.com") || u.contains("soundcloud.com"))
                .filter(|u| seen_urls.insert(u.clone()))
                .collect();
            urls.reverse();
            urls.truncate(16);

            let results: Vec<Result<(u16, Vec<u8>), String>> =
                join_all(urls.iter().map(|u| self.get_api_bytes(u))).await;
            for (_, js_bytes) in results.into_iter().flatten() {
                let js = String::from_utf8_lossy(&js_bytes);
                for re in &id_res {
                    for cap in re.captures_iter(&js) {
                        if let Some(m) = cap.get(1) {
                            push_candidate(m.as_str());
                        }
                    }
                }
            }

            for candidate in candidates {
                if self.validate_client_id(&candidate).await {
                    return Ok(candidate);
                }
            }
        }

        Err("Не удалось извлечь client_id c SoundCloud. Проверь соединение или включи CIADPI.".into())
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
            let (retry_status, retry_body) = self.get_api_bytes(&retry).await?;
            if retry_status >= 400 {
                return Err(format!("SoundCloud API вернул HTTP {}", retry_status));
            }
            return parser::parse_collection_bytes(&retry_body);
        }
        if status >= 400 {
            return Err(format!("SoundCloud API вернул HTTP {}", status));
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
        let (status, mut body) = self.get_api_bytes(&url).await?;

        // client_id мог протухнуть — обновляем и повторяем запрос один раз
        if status == 401 || status == 403 {
            let fresh = self.get_client_id(true).await?;
            let retry_url = format!("{}{}client_id={}", transcoding_url, sep, fresh);
            let (retry_status, retry_body) = self.get_api_bytes(&retry_url).await?;
            if retry_status >= 400 {
                return Err(format!("Не удалось получить поток: HTTP {}", retry_status));
            }
            body = retry_body;
        } else if status >= 400 {
            return Err(format!("Не удалось получить поток: HTTP {}", status));
        }

        let json: Value = serde_json::from_slice(&body).map_err(|e| e.to_string())?;
        json["url"]
            .as_str()
            .map(|s| s.to_string())
            .ok_or_else(|| "Не удалось получить ссылку на поток".into())
    }
}

fn load_cached_client_id() -> Option<String> {
    let path = storage::get_base_dir().join("sc_client_id.txt");
    let raw = fs::read_to_string(path).ok()?;
    let id = raw.trim();
    if id.len() == 32 && id.chars().all(|c| c.is_ascii_alphanumeric()) {
        Some(id.to_string())
    } else {
        None
    }
}

fn save_cached_client_id(id: &str) {
    let path = storage::get_base_dir().join("sc_client_id.txt");
    let _ = storage::atomic_write(&path, id.trim().as_bytes());
}
