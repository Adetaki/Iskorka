use crate::library::storage;
use regex::Regex;
use reqwest::Client;
use serde_json::Value;
use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
use std::time::Duration;

fn has_non_original_markers(text: &str) -> bool {
    let re = Regex::new(
        r"(?i)\b(remix|rmx|speed\s*up|sped\s*up|slowed|reverb|nightcore|bootleg|flip|mashup|edit|tiktok|best\s*part|snippet|bass\s*boosted|hardtekk|hardstyle|phonk|instrumental|acapella|karaoke|cover|live|demo)\b",
    )
    .unwrap();
    re.is_match(text)
}

fn clean_original_text(s: &str) -> String {
    let brackets_re = Regex::new(r"[\(\[].*?[\)\]]").unwrap();
    let no_brackets = brackets_re.replace_all(s, " ");
    let noise_re =
        Regex::new(r"(?i)\b(prod\.?|official\s*audio|official\s*video|lyrics?|audio|hq)\b")
            .unwrap();
    let cleaned = noise_re.replace_all(&no_brackets, " ");
    cleaned
        .to_lowercase()
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c.is_whitespace() {
                c
            } else {
                ' '
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn is_spam_or_junk_lyrics(text: &str) -> bool {
    let lower = text.to_lowercase();
    let spam_markers = [
        "розыгрыш",
        "премок",
        "премиум",
        "t.me/",
        "telegram",
        "подпишись на тг",
        "канал в тг",
        "promo",
        "casino",
        "1xbet",
        "free robux",
        "unfortunately we are not authorized",
        "we do not have lyrics for",
    ];
    if spam_markers.iter().any(|m| lower.contains(m)) {
        return true;
    }

    let lines: Vec<&str> = lower
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !l.starts_with('['))
        .collect();
    if lines.len() >= 8 {
        let first = lines[0];
        let repeated = lines.iter().filter(|&&l| l == first).count();
        if repeated * 2 >= lines.len() {
            return true;
        }
    }

    false
}

fn build_queries(artist: &str, title: &str) -> Vec<String> {
    let clean_title = clean_original_text(title);
    let clean_artist = clean_original_text(artist);

    let mut queries = Vec::new();

    if !clean_title.is_empty() && !clean_artist.is_empty() && !clean_title.contains(&clean_artist) {
        queries.push(format!("{} {}", clean_artist, clean_title));
    }

    if !clean_title.is_empty() && !queries.contains(&clean_title) {
        queries.push(clean_title);
    }

    queries
}

fn is_original_track_match(
    wanted_artist: &str,
    wanted_title: &str,
    found_artist: &str,
    found_title: &str,
    wanted_duration: Option<f64>,
    found_duration: Option<f64>,
) -> bool {
    if has_non_original_markers(found_title) || has_non_original_markers(found_artist) {
        return false;
    }

    if let (Some(wd), Some(fd)) = (wanted_duration, found_duration) {
        if wd > 10.0 && fd > 10.0 && (wd - fd).abs() > 8.0 {
            return false;
        }
    }

    let w_title = clean_original_text(wanted_title);
    let f_title = clean_original_text(found_title);
    let w_artist = clean_original_text(wanted_artist);
    let f_artist = clean_original_text(found_artist);

    if w_title.is_empty() || f_title.is_empty() {
        return false;
    }

    let w_words: Vec<&str> = w_title
        .split_whitespace()
        .filter(|s| s.len() >= 3)
        .collect();
    let f_words: Vec<&str> = f_title
        .split_whitespace()
        .filter(|s| s.len() >= 3)
        .collect();

    let title_ok = if f_title == w_title {
        true
    } else if !w_words.is_empty() && !f_words.is_empty() {
        let common = f_words.iter().filter(|fw| w_words.contains(fw)).count();
        common == f_words.len() && common == w_words.len()
            || (common >= 2 && common * 2 >= w_words.len() && common * 2 >= f_words.len())
            || (w_words.len() == 1 && f_words.len() == 1 && w_words[0] == f_words[0])
    } else {
        f_title == w_title
    };

    if !title_ok {
        return false;
    }

    if !f_artist.is_empty() && !w_artist.is_empty() {
        let f_artist_words: Vec<&str> = f_artist
            .split_whitespace()
            .filter(|s| s.len() >= 3)
            .collect();
        let w_artist_words: Vec<&str> = w_artist
            .split_whitespace()
            .filter(|s| s.len() >= 3)
            .collect();

        let artist_matches = f_artist == w_artist
            || (!w_artist.is_empty() && f_artist.contains(&w_artist) && w_artist.len() >= 3)
            || (!f_artist.is_empty() && w_artist.contains(&f_artist) && f_artist.len() >= 3)
            || f_artist_words.iter().any(|fw| w_artist_words.contains(fw));

        let artist_in_title = f_artist_words
            .iter()
            .any(|fw| w_title.split_whitespace().any(|tw| tw == *fw));

        if !artist_matches && !artist_in_title {
            return false;
        }
    }

    true
}

fn rescale_lrc_timestamps(raw_lrc: &str, scale: f64) -> String {
    let re = Regex::new(r"^\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\](.*)$").unwrap();
    let mut out = Vec::new();

    for line in raw_lrc.lines() {
        if let Some(caps) = re.captures(line.trim()) {
            let min: f64 = caps[1].parse().unwrap_or(0.0);
            let sec: f64 = caps[2].parse().unwrap_or(0.0);
            let ms_str = caps.get(3).map(|m| m.as_str()).unwrap_or("0");
            let ms: f64 = format!("{:0<3}", ms_str).parse().unwrap_or(0.0);

            let orig_time = min * 60.0 + sec + ms / 1000.0;
            let new_time = (orig_time * scale).max(0.0);

            let new_min = (new_time / 60.0).floor() as u32;
            let new_sec = (new_time % 60.0).floor() as u32;
            let new_hundredths = ((new_time.fract()) * 100.0).round() as u32;

            out.push(format!(
                "[{:02}:{:02}.{:02}]{}",
                new_min, new_sec, new_hundredths, &caps[4]
            ));
        } else {
            out.push(line.to_string());
        }
    }

    out.join("\n")
}

fn synthesize_lrc_from_plain(plain: &str, duration_sec: Option<f64>) -> String {
    let Some(dur) = duration_sec.filter(|&d| d > 20.0) else {
        return plain.to_string();
    };

    let raw_lines: Vec<&str> = plain.lines().map(str::trim).collect();
    let non_empty_count = raw_lines.iter().filter(|l| !l.is_empty()).count();
    if non_empty_count < 3 {
        return plain.to_string();
    }

    let start_sec = (dur * 0.16).min(15.0);
    let usable_span = (dur * 0.88 - start_sec).max(12.0);
    let step = usable_span / (non_empty_count as f64);

    let mut out = Vec::with_capacity(raw_lines.len());
    let mut vocal_idx = 0usize;

    for line in raw_lines {
        if line.is_empty() {
            out.push(String::new());
            continue;
        }
        let t = (start_sec + (vocal_idx as f64) * step).min(dur.max(1.0) - 0.5);
        vocal_idx += 1;

        let mins = (t / 60.0).floor() as u32;
        let secs = (t % 60.0).floor() as u32;
        let hundredths = ((t.fract()) * 100.0).round() as u32;
        out.push(format!(
            "[{:02}:{:02}.{:02}] {}",
            mins, secs, hundredths, line
        ));
    }

    out.join("\n")
}

fn build_lyrics_client() -> Client {
    Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36")
        .timeout(Duration::from_secs(12))
        .build()
        .unwrap_or_else(|_| Client::new())
}

async fn try_fetch_lrclib(
    client: &Client,
    queries: &[String],
    wanted_artist: &str,
    wanted_title: &str,
    track_duration: Option<f64>,
) -> Option<String> {
    for q in queries {
        let url = format!("https://lrclib.net/api/search?q={}", urlencoding::encode(q));
        let Ok(resp) = client.get(&url).send().await else {
            continue;
        };
        if !resp.status().is_success() {
            continue;
        }
        let Ok(json) = resp.json::<Value>().await else {
            continue;
        };
        let Some(arr) = json.as_array() else {
            continue;
        };

        let mut synced_candidates: Vec<(f64, Option<f64>, String)> = Vec::new();
        let mut plain_candidates: Vec<(f64, String)> = Vec::new();

        for item in arr {
            let track_name = item["trackName"].as_str().unwrap_or("");
            let artist_name = item["artistName"].as_str().unwrap_or("");
            let item_dur = item["duration"].as_f64();

            if !is_original_track_match(
                wanted_artist,
                wanted_title,
                artist_name,
                track_name,
                track_duration,
                item_dur,
            ) {
                continue;
            }

            let diff = match (track_duration, item_dur) {
                (Some(td), Some(id)) if td > 5.0 && id > 5.0 => (td - id).abs(),
                _ => 999.0,
            };

            if let Some(synced) = item["syncedLyrics"].as_str() {
                let trimmed = synced.trim();
                if !trimmed.is_empty() && !is_spam_or_junk_lyrics(trimmed) {
                    synced_candidates.push((diff, item_dur, trimmed.to_string()));
                }
            }
            if let Some(plain) = item["plainLyrics"].as_str() {
                let trimmed = plain.trim();
                if !trimmed.is_empty() && !is_spam_or_junk_lyrics(trimmed) {
                    plain_candidates.push((diff, trimmed.to_string()));
                }
            }
        }

        synced_candidates
            .sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));

        if let Some((_diff, item_dur, best_synced)) = synced_candidates.into_iter().next() {
            if let (Some(td), Some(id)) = (track_duration, item_dur) {
                if td > 10.0 && id > 10.0 && (td - id).abs() > 2.5 {
                    let scale = (td / id).clamp(0.75, 1.35);
                    return Some(rescale_lrc_timestamps(&best_synced, scale));
                }
            }
            return Some(best_synced);
        }

        plain_candidates.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        if let Some((_, best_plain)) = plain_candidates.into_iter().next() {
            return Some(best_plain);
        }
    }

    None
}

fn decode_html_entities(input: &str) -> String {
    input
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#x27;", "'")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
        .replace("&#8217;", "’")
        .replace("&#8212;", "—")
}

fn extract_lyrics_from_html(html: &str) -> Option<String> {
    let marker = r#"data-lyrics-container="true""#;
    let header_re =
        Regex::new(r#"(?s)<div[^>]*data-exclude-from-selection="true"[^>]*>.*?</div>"#).ok()?;
    let br_re = Regex::new(r"(?i)<br\s*/?>").ok()?;
    let tag_re = Regex::new(r"(?s)<[^>]+>").ok()?;
    let multi_nl_re = Regex::new(r"\n{3,}").ok()?;
    let contrib_prefix_re = Regex::new(r"(?i)^\d+\s+Contributors?.*?Lyrics").ok()?;

    let mut parts = Vec::new();
    let mut search_from = 0;

    while let Some(pos) = html[search_from..].find(marker) {
        let abs_marker = search_from + pos;
        let Some(tag_start) = html[..abs_marker].rfind("<div") else {
            search_from = abs_marker + marker.len();
            continue;
        };
        let Some(open_end_rel) = html[tag_start..].find('>') else {
            break;
        };
        let content_start = tag_start + open_end_rel + 1;

        let mut depth = 1usize;
        let mut cursor = content_start;
        let mut content_end = None;

        while cursor < html.len() && depth > 0 {
            let next_open = html[cursor..].find("<div");
            let next_close = html[cursor..].find("</div>");

            match (next_open, next_close) {
                (Some(o), Some(c)) if o < c => {
                    depth += 1;
                    cursor += o + 4;
                }
                (_, Some(c)) => {
                    depth -= 1;
                    if depth == 0 {
                        content_end = Some(cursor + c);
                    }
                    cursor += c + 6;
                }
                _ => break,
            }
        }

        if let Some(end_idx) = content_end {
            let raw_block = &html[content_start..end_idx];
            let without_header = header_re.replace_all(raw_block, "");
            let with_nl = br_re.replace_all(&without_header, "\n");
            let stripped = tag_re.replace_all(&with_nl, "");
            let decoded = decode_html_entities(&stripped);
            let cleaned_prefix = contrib_prefix_re.replace(decoded.trim(), "");
            let normalized = multi_nl_re
                .replace_all(cleaned_prefix.trim(), "\n\n")
                .to_string();
            if !normalized.is_empty() {
                parts.push(normalized);
            }
            search_from = end_idx + 6;
        } else {
            break;
        }
    }

    if parts.is_empty() {
        return None;
    }

    let joined = parts.join("\n\n");
    if is_spam_or_junk_lyrics(&joined) {
        return None;
    }
    Some(joined)
}

async fn try_fetch_genius(
    client: &Client,
    queries: &[String],
    wanted_artist: &str,
    wanted_title: &str,
    wanted_duration: Option<f64>,
) -> Option<String> {
    for q in queries {
        let search_url = format!(
            "https://genius.com/api/search/multi?q={}",
            urlencoding::encode(q)
        );

        let Ok(resp) = client
            .get(&search_url)
            .header("Accept", "application/json, text/plain, */*")
            .header("Accept-Language", "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7")
            .header("Referer", "https://genius.com/")
            .send()
            .await
        else {
            continue;
        };

        if !resp.status().is_success() {
            continue;
        }

        let Ok(json) = resp.json::<Value>().await else {
            continue;
        };

        let mut best_url: Option<String> = None;
        if let Some(sections) = json["response"]["sections"].as_array() {
            for sec in sections {
                let sec_type = sec["type"].as_str().unwrap_or("");
                if sec_type != "song" && sec_type != "top_hit" {
                    continue;
                }
                if let Some(hits) = sec["hits"].as_array() {
                    for hit in hits {
                        if hit["type"].as_str() != Some("song") {
                            continue;
                        }
                        let found_title = hit["result"]["title"].as_str().unwrap_or("");
                        let found_artist = hit["result"]["primary_artist"]["name"]
                            .as_str()
                            .unwrap_or("");
                        if is_original_track_match(
                            wanted_artist,
                            wanted_title,
                            found_artist,
                            found_title,
                            wanted_duration,
                            None,
                        ) {
                            if let Some(u) = hit["result"]["url"].as_str() {
                                best_url = Some(u.to_string());
                                break;
                            }
                        }
                    }
                }
                if best_url.is_some() {
                    break;
                }
            }
        }

        let Some(page_url) = best_url else {
            continue;
        };

        let Ok(page_resp) = client
            .get(&page_url)
            .header(
                "Accept",
                "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            )
            .header("Accept-Language", "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7")
            .header("Referer", "https://genius.com/")
            .send()
            .await
        else {
            continue;
        };

        if !page_resp.status().is_success() {
            continue;
        }

        if let Ok(html) = page_resp.text().await {
            if let Some(lyrics) = extract_lyrics_from_html(&html) {
                return Some(lyrics);
            }
        }
    }

    None
}

fn slugify_mxm(s: &str) -> String {
    clean_original_text(s)
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .split('-')
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("-")
}

fn extract_musixmatch_lyrics(html: &str) -> Option<String> {
    let span_re =
        Regex::new(r#"(?s)<span[^>]*class="[^"]*lyrics__content__ok[^"]*"[^>]*>(.*?)</span>"#)
            .ok()?;
    let br_re = Regex::new(r"(?i)<br\s*/?>").ok()?;
    let tag_re = Regex::new(r"(?s)<[^>]+>").ok()?;
    let multi_nl_re = Regex::new(r"\n{3,}").ok()?;

    let mut chunks = Vec::new();
    for cap in span_re.captures_iter(html) {
        if let Some(m) = cap.get(1) {
            let with_nl = br_re.replace_all(m.as_str(), "\n");
            let stripped = tag_re.replace_all(&with_nl, "");
            let decoded = decode_html_entities(&stripped).trim().to_string();
            if !decoded.is_empty() {
                chunks.push(decoded);
            }
        }
    }

    if chunks.is_empty() {
        return None;
    }

    let joined = multi_nl_re
        .replace_all(&chunks.join("\n\n"), "\n\n")
        .trim()
        .to_string();
    if joined.len() < 40 || is_spam_or_junk_lyrics(&joined) {
        return None;
    }
    Some(joined)
}

async fn try_fetch_musixmatch(
    client: &Client,
    artist: &str,
    title: &str,
    duration_sec: Option<f64>,
) -> Option<String> {
    if has_non_original_markers(artist) || has_non_original_markers(title) {
        return None;
    }

    let artist_slug = slugify_mxm(artist);
    let title_slug = slugify_mxm(title);
    if artist_slug.is_empty() || title_slug.is_empty() {
        return None;
    }

    let candidate_urls = vec![
        format!(
            "https://www.musixmatch.com/lyrics/{}/{}",
            artist_slug, title_slug
        ),
        format!(
            "https://www.musixmatch.com/lyrics/{}-{}",
            artist_slug, title_slug
        ),
    ];

    for page_url in candidate_urls {
        let Ok(resp) = client
            .get(&page_url)
            .header(
                "Accept",
                "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            )
            .header("Accept-Language", "en-US,en;q=0.9,ru;q=0.8")
            .header("Referer", "https://www.musixmatch.com/")
            .send()
            .await
        else {
            continue;
        };

        if !resp.status().is_success() {
            continue;
        }

        if let Ok(html) = resp.text().await {
            if let Some(plain) = extract_musixmatch_lyrics(&html) {
                return Some(synthesize_lrc_from_plain(&plain, duration_sec));
            }
        }
    }

    None
}

fn compute_query_hash(artist: &str, title: &str, duration_sec: Option<f64>) -> u64 {
    let mut hasher = DefaultHasher::new();
    clean_original_text(artist).hash(&mut hasher);
    clean_original_text(title).hash(&mut hasher);
    duration_sec
        .filter(|&d| d > 0.0)
        .map(|d| d.round() as u64)
        .hash(&mut hasher);
    hasher.finish()
}

pub async fn fetch_genius_lyrics(
    track_id: &str,
    artist: &str,
    title: &str,
    duration_sec: Option<f64>,
) -> Result<String, String> {
    if has_non_original_markers(artist) || has_non_original_markers(title) {
        return Err("Текст для этого трека не найден".to_string());
    }

    let cache_dir = storage::get_base_dir().join("lyrics_cache");
    let _ = fs::create_dir_all(&cache_dir);
    let q_hash = compute_query_hash(artist, title, duration_sec);
    // track_id приходит из интерфейса: не позволяем выйти за пределы кэша.
    let safe_track_id = crate::security::sanitize_component(track_id);
    let cache_file = cache_dir.join(format!("{}_{:x}_v10.lrc", safe_track_id, q_hash));

    if let Ok(cached) = fs::read_to_string(&cache_file) {
        if !cached.trim().is_empty() && !is_spam_or_junk_lyrics(&cached) {
            return Ok(cached);
        }
    }

    let client = build_lyrics_client();
    let queries = build_queries(artist, title);

    if let Some(lyrics) = try_fetch_lrclib(&client, &queries, artist, title, duration_sec).await {
        let _ = fs::write(&cache_file, &lyrics);
        return Ok(lyrics);
    }

    if let Some(lyrics) = try_fetch_genius(&client, &queries, artist, title, duration_sec).await {
        let _ = fs::write(&cache_file, &lyrics);
        return Ok(lyrics);
    }

    if let Some(lyrics) = try_fetch_musixmatch(&client, artist, title, duration_sec).await {
        let _ = fs::write(&cache_file, &lyrics);
        return Ok(lyrics);
    }

    Err("Текст для этого трека не найден".to_string())
}
