use serde_json::Value;
use std::collections::HashSet;

#[derive(Debug, Clone)]
pub struct ParsedYtTrack {
    pub video_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration: u64,
    pub thumbnail: Option<String>,
}

/// "4:45" -> 285, "1:02:03" -> 3723
pub fn parse_duration_str(raw: &str) -> Option<u64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || !trimmed.contains(':') {
        return None;
    }
    let parts: Vec<&str> = trimmed.split(':').collect();
    if parts.is_empty() || parts.len() > 3 {
        return None;
    }
    let mut total: u64 = 0;
    for part in parts {
        let n: u64 = part.trim().parse().ok()?;
        total = total.saturating_mul(60).saturating_add(n);
    }
    if total == 0 {
        None
    } else {
        Some(total)
    }
}

/// Ищет все объекты `musicResponsiveListItemRenderer` в произвольном дереве JSON.
fn collect_renderers<'a>(value: &'a Value, out: &mut Vec<&'a Value>) {
    match value {
        Value::Object(map) => {
            if let Some(renderer) = map.get("musicResponsiveListItemRenderer") {
                out.push(renderer);
            }
            for child in map.values() {
                collect_renderers(child, out);
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_renderers(child, out);
            }
        }
        _ => {}
    }
}

fn column_runs(renderer: &Value, index: usize) -> Option<&Vec<Value>> {
    renderer
        .get("flexColumns")?
        .get(index)?
        .get("musicResponsiveListItemFlexColumnRenderer")?
        .get("text")?
        .get("runs")?
        .as_array()
}

fn runs_text(runs: &[Value]) -> String {
    let mut text = String::new();
    for run in runs {
        if let Some(part) = run.get("text").and_then(Value::as_str) {
            text.push_str(part);
        }
    }
    text.trim().to_string()
}

fn find_watch_video_id_in_value(value: &Value) -> Option<String> {
    match value {
        Value::Object(map) => {
            if let Some(id) = map
                .get("watchEndpoint")
                .and_then(|w| w.get("videoId"))
                .and_then(Value::as_str)
            {
                if !id.is_empty() {
                    return Some(id.to_string());
                }
            }
            for child in map.values() {
                if let Some(found) = find_watch_video_id_in_value(child) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(items) => {
            for child in items {
                if let Some(found) = find_watch_video_id_in_value(child) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn extract_video_id(renderer: &Value) -> Option<String> {
    if let Some(id) = renderer
        .get("playlistItemData")
        .and_then(|p| p.get("videoId"))
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
    {
        return Some(id.to_string());
    }
    if let Some(runs) = column_runs(renderer, 0) {
        for run in runs {
            if let Some(id) = find_watch_video_id_in_value(run) {
                return Some(id);
            }
        }
    }
    if let Some(cols) = renderer.get("flexColumns").and_then(Value::as_array) {
        for col in cols {
            if let Some(id) = find_watch_video_id_in_value(col) {
                return Some(id);
            }
        }
    }
    None
}

fn upgrade_thumbnail_url(url: &str) -> String {
    if url.contains("googleusercontent.com") {
        if let Some(pos) = url.rfind('=') {
            let suffix = &url[pos + 1..];
            if suffix.starts_with('w') && suffix.contains("-h") {
                return format!("{}=w544-h544-l90-rj", &url[..pos]);
            }
        }
    }
    url.to_string()
}

fn extract_thumbnail(renderer: &Value) -> Option<String> {
    let thumb_renderer = renderer.get("thumbnail")?.get("musicThumbnailRenderer")?;
    let mut candidates: Vec<(u64, String)> = Vec::new();

    let mut push_array = |value: Option<&Value>| {
        if let Some(items) = value.and_then(Value::as_array) {
            for item in items {
                if let Some(url) = item.get("url").and_then(Value::as_str) {
                    if !url.is_empty() {
                        let width = item.get("width").and_then(Value::as_u64).unwrap_or(0);
                        candidates.push((width, url.to_string()));
                    }
                }
            }
        }
    };

    push_array(
        thumb_renderer
            .get("thumbnail")
            .and_then(|t| t.get("thumbnails")),
    );
    push_array(
        thumb_renderer
            .get("thumbnail")
            .and_then(|t| t.get("croppedSquareThumbnailRenderer"))
            .and_then(|c| c.get("thumbnail"))
            .and_then(|t| t.get("thumbnails")),
    );

    if candidates.is_empty() {
        return None;
    }

    // Берём самый крупный вариант до 600px, иначе — просто самый крупный.
    let best_under = candidates
        .iter()
        .filter(|(w, _)| *w > 0 && *w <= 600)
        .max_by_key(|(w, _)| *w);
    let chosen = best_under
        .or_else(|| candidates.iter().max_by_key(|(w, _)| *w))
        .map(|(_, url)| url.clone())?;
    Some(upgrade_thumbnail_url(&chosen))
}

fn parse_renderer(renderer: &Value) -> Option<ParsedYtTrack> {
    let video_id = extract_video_id(renderer)?;

    let title = column_runs(renderer, 0)
        .map(|runs| runs_text(runs))
        .unwrap_or_default();
    if title.is_empty() {
        return None;
    }

    let mut parts: Vec<String> = Vec::new();
    if let Some(runs) = column_runs(renderer, 1) {
        for run in runs {
            if let Some(text) = run.get("text").and_then(Value::as_str) {
                for piece in text.split('•') {
                    let trimmed = piece.trim();
                    if !trimmed.is_empty() {
                        parts.push(trimmed.to_string());
                    }
                }
            }
        }
    }

    // Последний фрагмент, похожий на длительность.
    let mut duration: Option<u64> = None;
    let mut duration_idx: Option<usize> = None;
    for (idx, part) in parts.iter().enumerate().rev() {
        if let Some(d) = parse_duration_str(part) {
            duration = Some(d);
            duration_idx = Some(idx);
            break;
        }
    }
    let duration = duration?;
    if !(5..=14400).contains(&duration) {
        return None;
    }
    if let Some(idx) = duration_idx {
        parts.remove(idx);
    }

    let artist = parts
        .first()
        .cloned()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "YouTube Music".to_string());
    let album = parts.get(1).cloned().unwrap_or_default();

    let thumbnail = extract_thumbnail(renderer).or_else(|| {
        Some(format!(
            "https://i.ytimg.com/vi/{}/mqdefault.jpg",
            video_id
        ))
    });

    Some(ParsedYtTrack {
        video_id,
        title,
        artist,
        album,
        duration,
        thumbnail,
    })
}

pub fn parse_search_response(json: &Value, limit: usize) -> Vec<ParsedYtTrack> {
    let mut renderers: Vec<&Value> = Vec::new();
    collect_renderers(json, &mut renderers);

    let mut seen: HashSet<String> = HashSet::new();
    let mut tracks: Vec<ParsedYtTrack> = Vec::new();
    for renderer in renderers {
        let Some(track) = parse_renderer(renderer) else {
            continue;
        };
        if !seen.insert(track.video_id.clone()) {
            continue;
        }
        tracks.push(track);
        if tracks.len() >= limit {
            break;
        }
    }
    tracks
}
