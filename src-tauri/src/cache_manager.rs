use crate::library::storage;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const DEFAULT_CACHE_LIMIT_MB: u64 = 1024;

fn cache_limit_file() -> PathBuf {
    storage::get_base_dir().join("cache_limit_mb.txt")
}

fn read_saved_cache_limit_mb() -> u64 {
    let path = cache_limit_file();
    let Ok(content) = fs::read_to_string(path) else {
        return DEFAULT_CACHE_LIMIT_MB;
    };
    content
        .trim()
        .parse::<u64>()
        .unwrap_or(DEFAULT_CACHE_LIMIT_MB)
}

fn write_saved_cache_limit_mb(limit_mb: u64) {
    let path = cache_limit_file();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::write(path, limit_mb.to_string());
}

fn cache_dirs() -> Vec<PathBuf> {
    let base = storage::get_base_dir();
    vec![
        base.join("lyrics_cache"),
        base.join("stream_cache"),
        base.join("cache"),
    ]
}

fn collect_files(dir: &Path, out: &mut Vec<(PathBuf, u64, SystemTime)>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_files(&path, out);
        } else if path.is_file() {
            let meta = entry.metadata().ok();
            let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let modified = meta
                .and_then(|m| m.modified().ok())
                .unwrap_or(SystemTime::UNIX_EPOCH);
            out.push((path, size, modified));
        }
    }
}

fn total_cache_bytes() -> u64 {
    let mut files = Vec::new();
    for dir in cache_dirs() {
        collect_files(&dir, &mut files);
    }
    files.iter().map(|(_, sz, _)| *sz).sum()
}

fn bytes_to_mb(bytes: u64) -> f64 {
    (bytes as f64) / (1024.0 * 1024.0)
}

#[tauri::command]
pub fn get_cache_size_mb() -> f64 {
    bytes_to_mb(total_cache_bytes())
}

#[tauri::command]
pub fn get_cache_limit_mb() -> u64 {
    read_saved_cache_limit_mb()
}

#[tauri::command]
pub fn set_cache_limit_mb(limit_mb: u64) -> f64 {
    write_saved_cache_limit_mb(limit_mb);

    if limit_mb > 0 {
        let limit_bytes = limit_mb.saturating_mul(1024 * 1024);
        let mut files = Vec::new();
        for dir in cache_dirs() {
            collect_files(&dir, &mut files);
        }
        let mut current: u64 = files.iter().map(|(_, sz, _)| *sz).sum();
        if current > limit_bytes {
            // Сортируем от самых старых к новым и удаляем, пока не впишемся в лимит
            files.sort_by_key(|(_, _, modified)| *modified);
            for (path, size, _) in files {
                if current <= limit_bytes {
                    break;
                }
                if fs::remove_file(&path).is_ok() {
                    current = current.saturating_sub(size);
                }
            }
        }
    }
    bytes_to_mb(total_cache_bytes())
}

#[tauri::command]
pub fn clear_app_cache() -> Result<(), String> {
    for dir in cache_dirs() {
        if dir.exists() {
            fs::remove_dir_all(&dir)
                .map_err(|e| format!("Ошибка очистки {}: {}", dir.display(), e))?;
        }
        let _ = fs::create_dir_all(&dir);
    }
    Ok(())
}

#[derive(Debug, Serialize)]
pub struct CacheBreakdown {
    pub stream_cache_mb: f64,
    pub lyrics_cache_mb: f64,
    pub other_cache_mb: f64,
    pub downloads_mb: f64,
    pub total_mb: f64,
    pub stream_cache_files: usize,
}

fn dir_stats(dir: &Path) -> (u64, usize) {
    let mut files = Vec::new();
    collect_files(dir, &mut files);
    let bytes = files.iter().map(|(_, sz, _)| *sz).sum();
    (bytes, files.len())
}

#[tauri::command]
pub fn get_cache_breakdown() -> CacheBreakdown {
    let base = storage::get_base_dir();
    let (stream_bytes, stream_files) = dir_stats(&base.join("stream_cache"));
    let (lyrics_bytes, _) = dir_stats(&base.join("lyrics_cache"));
    let (other_bytes, _) = dir_stats(&base.join("cache"));
    let (downloads_bytes, _) = dir_stats(&storage::get_downloads_dir());

    let total_bytes = stream_bytes + lyrics_bytes + other_bytes;

    CacheBreakdown {
        stream_cache_mb: bytes_to_mb(stream_bytes),
        lyrics_cache_mb: bytes_to_mb(lyrics_bytes),
        other_cache_mb: bytes_to_mb(other_bytes),
        downloads_mb: bytes_to_mb(downloads_bytes),
        total_mb: bytes_to_mb(total_bytes),
        stream_cache_files: stream_files,
    }
}

#[tauri::command]
pub fn clear_stream_cache() -> Result<(), String> {
    let dir = storage::get_base_dir().join("stream_cache");
    if dir.exists() {
        fs::remove_dir_all(&dir)
            .map_err(|e| format!("Ошибка очистки кэша потоков: {}", e))?;
    }
    let _ = fs::create_dir_all(&dir);
    Ok(())
}

#[tauri::command]
pub fn clear_lyrics_cache() -> Result<(), String> {
    let dir = storage::get_base_dir().join("lyrics_cache");
    if dir.exists() {
        fs::remove_dir_all(&dir)
            .map_err(|e| format!("Ошибка очистки кэша текстов: {}", e))?;
    }
    let _ = fs::create_dir_all(&dir);
    Ok(())
}

/// Удаляет из кэша потоков самые старые файлы, пока размер не станет меньше limit_mb.
#[tauri::command]
pub fn trim_stream_cache(limit_mb: u64) -> f64 {
    let dir = storage::get_base_dir().join("stream_cache");
    let mut files = Vec::new();
    collect_files(&dir, &mut files);
    let mut current: u64 = files.iter().map(|(_, sz, _)| *sz).sum();
    let limit_bytes = limit_mb.saturating_mul(1024 * 1024);
    if limit_bytes == 0 || current <= limit_bytes {
        return bytes_to_mb(current);
    }
    files.sort_by_key(|(_, _, modified)| *modified);
    for (path, size, _) in files {
        if current <= limit_bytes {
            break;
        }
        if fs::remove_file(&path).is_ok() {
            current = current.saturating_sub(size);
        }
    }
    bytes_to_mb(current)
}
