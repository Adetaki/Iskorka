use crate::library::Track;
use serde_json::Value;

/// Треки с такой политикой доступа отдают в API только куцый
/// 30-секундный превью-поток вместо полного трека — SoundCloud
/// режет доступ без авторизации/подписки (Go+, гео-ограничения и т.п.).
fn is_restricted_policy(item: &Value) -> bool {
    matches!(item["policy"].as_str(), Some("SNIP") | Some("BLOCK"))
}

fn is_preview_transcoding(t: &Value) -> bool {
    let url = t["url"].as_str().unwrap_or("").to_lowercase();
    let preset = t["preset"].as_str().unwrap_or("").to_lowercase();
    url.contains("preview")
        || url.contains("snipped")
        || preset.contains("preview")
        || preset.contains("snipped")
}

fn pick_best_stream_url(transcodings: Option<&Vec<Value>>) -> Option<String> {
    let list = transcodings?;
    if list.is_empty() {
        return None;
    }

    let full_streams: Vec<&Value> = list.iter().filter(|t| !is_preview_transcoding(t)).collect();

    if !full_streams.is_empty() {
        if let Some(mp3_full) = full_streams
            .iter()
            .find(|t| t["format"]["mime_type"].as_str() == Some("audio/mpeg"))
        {
            if let Some(u) = mp3_full["url"].as_str() {
                return Some(u.to_string());
            }
        }

        if let Some(any_full) = full_streams.first() {
            if let Some(u) = any_full["url"].as_str() {
                return Some(u.to_string());
            }
        }
    }

    list.iter()
        .find(|t| t["format"]["mime_type"].as_str() == Some("audio/mpeg"))
        .or_else(|| list.first())
        .and_then(|t| t["url"].as_str())
        .map(|s| s.to_string())
}

/// Настоящая длина трека: full_duration — то, что видит пользователь
/// как метаданные трека; duration может быть укорочен до длины
/// превью, если доступен только снипет.
fn extract_duration_secs(item: &Value) -> u64 {
    item["full_duration"]
        .as_u64()
        .filter(|&d| d > 0)
        .or_else(|| item["duration"].as_u64())
        .unwrap_or(0)
        / 1000
}

fn parse_track_item(item: &Value) -> Option<Track> {
    let id = item["id"].as_u64().unwrap_or(0);
    if id == 0 {
        return None;
    }

    // Полноценно скачать/проиграть такие треки всё равно нельзя —
    // отсеиваем их здесь, а не на этапе скачивания, чтобы не вводить
    // пользователя в заблуждение несовпадением длительности и обрывом трека.
    if is_restricted_policy(item) {
        return None;
    }

    let stream_url = pick_best_stream_url(item["media"]["transcodings"].as_array());
    if stream_url.is_none() {
        return None;
    }

    let title = item["title"].as_str().unwrap_or("Без названия").to_string();
    let artist = item["user"]["username"]
        .as_str()
        .unwrap_or("SoundCloud Artist")
        .to_string();
    let duration = extract_duration_secs(item);
    let genre = item["genre"]
        .as_str()
        .map(|s| s.to_string())
        .filter(|s| !s.is_empty());

    let artwork_url = item["artwork_url"]
        .as_str()
        .or_else(|| item["user"]["avatar_url"].as_str())
        .map(|u| u.replace("-large", "-t500x500"));

    Some(Track {
        id: format!("sc_{}", id),
        title,
        artist,
        album: "SoundCloud".into(),
        duration,
        source: "soundcloud".into(),
        file_path: None,
        stream_url,
        artwork_url,
        genre,
    })
}

pub fn parse_collection_bytes(body: &[u8]) -> Result<Vec<Track>, String> {
    let json: Value = serde_json::from_slice(body).map_err(|e| e.to_string())?;

    let tracks = json["collection"]
        .as_array()
        .map(|collection| collection.iter().filter_map(parse_track_item).collect())
        .unwrap_or_default();

    Ok(tracks)
}
