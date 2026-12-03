use super::Track;
use lofty::prelude::*;
use lofty::probe::Probe;
use std::path::Path;
use walkdir::WalkDir;

const AUDIO_EXTS: &[&str] = &["mp3", "flac", "wav", "ogg", "m4a", "opus"];

pub fn scan_folders(folders: &[String]) -> Vec<Track> {
    let mut tracks = Vec::new();

    for folder in folders {
        for entry in WalkDir::new(folder).into_iter().filter_map(|e| e.ok()) {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }

            let is_audio = path
                .extension()
                .and_then(|ext| ext.to_str())
                .map(|ext| AUDIO_EXTS.contains(&ext.to_lowercase().as_str()))
                .unwrap_or(false);

            if is_audio {
                if let Some(track) = parse_audio_file(path, "local") {
                    tracks.push(track);
                }
            }
        }
    }

    tracks
}

pub fn parse_audio_file(path: &Path, source: &str) -> Option<Track> {
    let path_str = path.to_string_lossy().to_string();
    let fallback_title = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Без названия")
        .to_string();

    let (title, artist, album, genre, duration) = match Probe::open(path).and_then(|p| p.read()) {
        Ok(tagged_file) => {
            let duration = tagged_file.properties().duration().as_secs();
            if let Some(tag) = tagged_file
                .primary_tag()
                .or_else(|| tagged_file.first_tag())
            {
                let t = tag
                    .title()
                    .map(|s| s.to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or(fallback_title);
                let a = tag
                    .artist()
                    .map(|s| s.to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "Неизвестный исполнитель".into());
                let al = tag
                    .album()
                    .map(|s| s.to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "Локальный альбом".into());
                let g = tag.genre().map(|s| s.to_string()).filter(|s| !s.is_empty());
                (t, a, al, g, duration)
            } else {
                (
                    fallback_title,
                    "Неизвестный исполнитель".into(),
                    "Локальный альбом".into(),
                    None,
                    duration,
                )
            }
        }
        Err(_) => (
            fallback_title,
            "Неизвестный исполнитель".into(),
            "Локальный альбом".into(),
            None,
            0,
        ),
    };

    Some(Track {
        id: format!("local_{}", path_str),
        title,
        artist,
        album,
        duration,
        source: source.to_string(),
        file_path: Some(path_str),
        stream_url: None,
        artwork_url: None,
        genre,
    })
}
