use super::AppData;
use std::fs;
use std::path::PathBuf;

pub fn get_base_dir() -> PathBuf {
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|p| p.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."));

    let data_dir = exe_dir.join("iskorka_data");
    let _ = fs::create_dir_all(&data_dir);
    data_dir
}

pub fn get_downloads_dir() -> PathBuf {
    let dir = get_base_dir().join("downloads");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn get_db_path() -> PathBuf {
    get_base_dir().join("library.json")
}

pub fn load_data() -> AppData {
    let path = get_db_path();
    if let Ok(content) = fs::read_to_string(path) {
        serde_json::from_str(&content).unwrap_or_default()
    } else {
        AppData::default()
    }
}

pub fn save_data(data: &AppData) -> Result<(), String> {
    let path = get_db_path();
    let json = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())
}
