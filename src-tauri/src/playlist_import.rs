use crate::soundcloud::client::SoundCloudClient;
use regex::Regex;
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Debug, Serialize, Deserialize)]
pub struct ImportedTrackItem {
    pub artist: String,
    pub title: String,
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

#[tauri::command]
pub async fn fetch_public_playlist_tracks(
    url: String,
    sc: State<'_, SoundCloudClient>,
) -> Result<Vec<ImportedTrackItem>, String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("Укажи корректную ссылку (https://...)".to_string());
    }

    let mut builder = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
        .timeout(std::time::Duration::from_secs(15));

    let proxy_url = sc.get_proxy();
    if !proxy_url.trim().is_empty() {
        if let Ok(proxy) = reqwest::Proxy::all(proxy_url.trim()) {
            builder = builder.proxy(proxy);
        }
    }

    let client = builder
        .build()
        .map_err(|e| format!("Ошибка HTTP-клиента: {}", e))?;

    let resp = client
        .get(trimmed)
        .send()
        .await
        .map_err(|e| format!("Не удалось открыть ссылку: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Страница вернула статус {}", resp.status()));
    }

    let html = resp
        .text()
        .await
        .map_err(|e| format!("Ошибка чтения ответа: {}", e))?;

    let items = parse_tracks_from_html(&html);
    if items.is_empty() {
        return Err(
            "Не удалось вытащить треки по ссылке (страница может требовать вход, капчу или рендериться только в браузере). Вставь список треков текстом или файлом."
                .to_string(),
        );
    }

    Ok(items)
}