use super::AppData;
use std::fs;
use std::path::{Path, PathBuf};

fn probe_writable(dir: &Path) -> bool {
    let probe = dir.join(format!(".write-probe-{}", std::process::id()));
    match fs::write(&probe, b"1") {
        Ok(()) => {
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

fn resolve_base_dir() -> PathBuf {
    // Десктоп по умолчанию: рядом с исполняемым файлом (портативный режим).
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|p| p.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."));

    let portable = exe_dir.join("iskorka_data");
    if fs::create_dir_all(&portable).is_ok() && probe_writable(&portable) {
        return portable;
    }

    // Если рядом с exe писать нельзя (Program Files и т.п.) — уходим
    // в пользовательский каталог данных, а не молча теряем все записи.
    let root = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("XDG_DATA_HOME").map(PathBuf::from))
        .unwrap_or_else(std::env::temp_dir);
    let fallback = root.join("iskorka");
    let _ = fs::create_dir_all(&fallback);
    fallback
}

pub fn get_base_dir() -> PathBuf {
    let resolved = resolve_base_dir();
    let _ = fs::create_dir_all(&resolved);
    resolved
}

pub fn get_downloads_dir() -> PathBuf {
    let dir = get_base_dir().join("downloads");
    let _ = fs::create_dir_all(&dir);
    dir
}

/// Длительность аудио из байтов (MP3/M4A/FLAC/OGG/…), если формат поддерживается.
pub fn probe_duration_secs_bytes(bytes: &[u8]) -> Option<f64> {
    use lofty::prelude::*;
    let probe = lofty::probe::Probe::new(std::io::Cursor::new(bytes));
    probe
        .read()
        .ok()
        .map(|tagged| tagged.properties().duration().as_secs_f64())
}

/// То же для файла на диске.
pub fn probe_duration_secs_file(path: &Path) -> Option<f64> {
    use lofty::prelude::*;
    lofty::probe::Probe::open(path)
        .ok()
        .and_then(|probe| probe.read().ok().map(|tagged| tagged.properties().duration().as_secs_f64()))
}

/// Метаданные обещают полный трек (>75 c), а файл внезапно короткий (<45 c
/// и меньше половины ожидаемого) — почти наверняка это 30-секундное превью.
pub fn is_probable_preview(actual_secs: f64, expected_secs: Option<f64>) -> bool {
    let Some(expected) = expected_secs else {
        return false;
    };
    expected > 75.0 && actual_secs > 1.0 && actual_secs < 45.0 && actual_secs < expected * 0.5
}

fn get_db_path() -> PathBuf {
    get_base_dir().join("library.json")
}

/// Запись через временный файл + rename: сбой питания или падение посреди
/// записи не оставит полупустой library.json.
pub fn atomic_write(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension(format!("tmp-{}", std::process::id()));
    fs::write(&tmp, bytes)?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    }

    fs::rename(&tmp, path).inspect_err(|_| {
        let _ = fs::remove_file(&tmp);
    })
}

pub fn load_data() -> AppData {
    let path = get_db_path();
    let Ok(content) = fs::read_to_string(&path) else {
        return AppData::default();
    };
    match serde_json::from_str(&content) {
        Ok(data) => data,
        Err(_) => {
            // Не затираем повреждённую базу при следующем сохранении:
            // откладываем копию, чтобы данные можно было восстановить вручную.
            let backup = path.with_extension(format!("corrupt-{}", timestamp()));
            let _ = fs::rename(&path, &backup);
            AppData::default()
        }
    }
}

fn timestamp() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn save_data(data: &AppData) -> Result<(), String> {
    let path = get_db_path();
    let json = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
    atomic_write(&path, json.as_bytes()).map_err(|e| e.to_string())
}
