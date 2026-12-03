use crate::library::storage;
use regex::Regex;
use reqwest::Client;
use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::time::Duration;
use zip::ZipArchive;

const SOUNDCLOUD_DOMAINS: &[&str] = &[
    "soundcloud.cloud",
    "api-v2.soundcloud.com",
    "api-auth.soundcloud.com",
    "graph.soundcloud.com",
    "dwt.soundcloud.com",
    "sndcdn.com",
    "a-v2.sndcdn.com",
    "cf-hls-media.sndcdn.com",
    "cf-hls-opus-media.sndcdn.com",
    "assets.web.soundcloud.cloud",
    "soundcloud.app.goo.gl",
    "d15wdfb2rw9n2y.cloudfront.net",
    "d1hcxlifzhxzha.cloudfront.net",
    "d1ws1c3tu8ejje.cloudfront.net",
    "d2gff659so2qub.cloudfront.net",
    "d36lkcxq7qra7v.cloudfront.net",
    "dezyktpp25vy8.cloudfront.net",
];

#[derive(Serialize)]
pub struct ZapretSetupResult {
    pub zapret_dir: String,
    pub list_path: Option<String>,
    pub strategies: Vec<String>,
    pub active_strategy: Option<String>,
    pub soundcloud_reachable: bool,
    pub message: String,
}

#[derive(Serialize)]
pub struct ZapretDirValidation {
    pub is_valid: bool,
    pub resolved_dir: String,
    pub has_list_general: bool,
    pub strategies_count: usize,
    pub message: String,
}

fn find_list_general(zapret_dir: &Path) -> Option<PathBuf> {
    let candidates = [
        zapret_dir.join("lists").join("list-general.txt"),
        zapret_dir.join("list-general.txt"),
    ];
    for c in candidates {
        if c.exists() && c.is_file() {
            return Some(c);
        }
    }

    if let Ok(entries) = fs::read_dir(zapret_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                let nested1 = p.join("lists").join("list-general.txt");
                if nested1.exists() && nested1.is_file() {
                    return Some(nested1);
                }
                let nested2 = p.join("list-general.txt");
                if nested2.exists() && nested2.is_file() {
                    return Some(nested2);
                }
            }
        }
    }
    None
}

fn modify_list_general_file(list_path: &Path) -> Result<usize, String> {
    let original = fs::read_to_string(list_path)
        .map_err(|e| format!("Не удалось прочитать {}: {}", list_path.display(), e))?;

    let backup_path = list_path.with_extension("txt.bak");
    if !backup_path.exists() {
        let _ = fs::write(&backup_path, &original);
    }

    let existing_lines: Vec<String> = original
        .lines()
        .map(|l| l.trim().to_lowercase())
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
        .collect();

    let mut to_add = Vec::new();
    for domain in SOUNDCLOUD_DOMAINS {
        let lower = domain.to_lowercase();
        if !existing_lines.iter().any(|line| line == &lower) {
            to_add.push(*domain);
        }
    }

    if to_add.is_empty() {
        return Ok(0);
    }

    let mut updated = original;
    if !updated.ends_with('\n') {
        updated.push('\n');
    }
    updated.push_str("\n# Iskorka SoundCloud domains\n");
    for d in &to_add {
        updated.push_str(d);
        updated.push('\n');
    }

    fs::write(list_path, updated)
        .map_err(|e| format!("Не удалось записать {}: {}", list_path.display(), e))?;

    Ok(to_add.len())
}

fn read_domains_from_list(list_path: Option<&Path>) -> Vec<String> {
    let mut domains: Vec<String> = Vec::new();

    if let Some(lp) = list_path {
        if let Ok(content) = fs::read_to_string(lp) {
            for line in content.lines() {
                let trimmed = line.trim();
                if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with('!') {
                    continue;
                }
                let host = trimmed
                    .split('/')
                    .next()
                    .unwrap_or("")
                    .split(':')
                    .next()
                    .unwrap_or("")
                    .trim()
                    .trim_start_matches("*.")
                    .to_lowercase();

                if !host.is_empty() && host.contains('.') && !domains.contains(&host) {
                    domains.push(host);
                }
            }
        }
    }

    if domains.is_empty() {
        for d in SOUNDCLOUD_DOMAINS {
            let lower = d.to_lowercase();
            if !domains.contains(&lower) {
                domains.push(lower);
            }
        }
    }

    domains
}

fn collect_strategy_bats(dir: &Path) -> Vec<PathBuf> {
    let mut bats = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return bats;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                if ext.eq_ignore_ascii_case("bat") {
                    let name = path
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("")
                        .to_lowercase();
                    if name.starts_with("general") || name.contains("alt") || name.contains("fake")
                    {
                        bats.push(path);
                    }
                }
            }
        } else if path.is_dir() {
            let folder_name = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_lowercase();
            if !folder_name.starts_with('.') && folder_name != "lists" && folder_name != "bin" {
                bats.extend(collect_strategy_bats(&path));
            }
        }
    }

    bats.sort_by(|a, b| {
        let an = a.file_name().and_then(|n| n.to_str()).unwrap_or("");
        let bn = b.file_name().and_then(|n| n.to_str()).unwrap_or("");
        an.cmp(bn)
    });
    bats
}

fn stop_existing_winws() {
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("taskkill")
            .args(["/F", "/IM", "winws.exe"])
            .output();
    }
}

fn launch_strategy_bat(bat_path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        stop_existing_winws();

        let escaped = bat_path.to_string_lossy().replace('\'', "''");
        let work_dir = bat_path
            .parent()
            .map(|p| p.to_string_lossy().replace('\'', "''"))
            .unwrap_or_default();

        let ps_cmd = format!(
            "Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', '\"{}\"' -WorkingDirectory '{}' -Verb RunAs",
            escaped, work_dir
        );

        let status = std::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-Command",
                &ps_cmd,
            ])
            .status()
            .map_err(|e| format!("Не удалось запустить PowerShell для стратегии: {}", e))?;

        if !status.success() {
            return Err(format!(
                "Запуск стратегии {} отменён или завершился с ошибкой",
                bat_path.display()
            ));
        }
        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = bat_path;
        Err("Автозапуск .bat стратегий Zapret поддерживается только на Windows".to_string())
    }
}

async fn check_list_domains_reachable(client: &Client, domains: &[String]) -> Option<String> {
    let mut ordered: Vec<&String> = Vec::new();
    for d in domains {
        if d.contains("soundcloud") || d.contains("sndcdn") {
            ordered.push(d);
        }
    }
    for d in domains {
        if !ordered.contains(&d) {
            ordered.push(d);
        }
    }

    for domain in ordered.into_iter().take(25) {
        let urls = [
            format!("https://{}/", domain),
            format!("http://{}/", domain),
        ];
        for url in urls {
            if let Ok(resp) = client.get(&url).send().await {
                let code = resp.status().as_u16();
                if (200..500).contains(&code) {
                    return Some(domain.clone());
                }
            }
        }
    }

    None
}

fn extract_zip_bytes(zip_bytes: &[u8], target_dir: &Path) -> Result<(), String> {
    if target_dir.exists() {
        let _ = fs::remove_dir_all(target_dir);
    }
    fs::create_dir_all(target_dir).map_err(|e| e.to_string())?;

    let reader = Cursor::new(zip_bytes);
    let mut archive = ZipArchive::new(reader).map_err(|e| format!("Ошибка ZIP: {}", e))?;

    for i in 0..archive.len() {
        let mut file = archive.by_index(i).map_err(|e| e.to_string())?;
        let out_path = match file.enclosed_name() {
            Some(p) => target_dir.join(p),
            None => continue,
        };

        if file.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| e.to_string())?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut out_file = fs::File::create(&out_path).map_err(|e| e.to_string())?;
            let mut buf = Vec::new();
            file.read_to_end(&mut buf).map_err(|e| e.to_string())?;
            std::io::Write::write_all(&mut out_file, &buf).map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

#[tauri::command]
pub fn validate_zapret_dir(path: String) -> Result<ZapretDirValidation, String> {
    let root = PathBuf::from(path.trim());
    if !root.exists() || !root.is_dir() {
        return Ok(ZapretDirValidation {
            is_valid: false,
            resolved_dir: path,
            has_list_general: false,
            strategies_count: 0,
            message: "Выбранный путь не существует или не является папкой".to_string(),
        });
    }

    let mut candidate_dirs = vec![root.clone()];
    if let Ok(entries) = fs::read_dir(&root) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                candidate_dirs.push(p);
            }
        }
    }

    let mut best_dir = root.clone();
    let mut best_has_list = false;
    let mut best_bats_count = 0usize;

    for dir in candidate_dirs {
        let has_list = find_list_general(&dir).is_some();
        let bats_count = collect_strategy_bats(&dir).len();
        if (has_list || bats_count > 0)
            && (bats_count > best_bats_count || (!best_has_list && has_list))
        {
            best_dir = dir;
            best_has_list = has_list;
            best_bats_count = bats_count;
        }
    }

    let is_valid = best_has_list || best_bats_count > 0;
    let message = if is_valid {
        format!(
            "Найден Zapret ({}, стратегий: {})",
            if best_has_list {
                "list-general.txt найден"
            } else {
                "list-general.txt не найден"
            },
            best_bats_count
        )
    } else {
        "В выбранной папке не найден Zapret (нет list-general.txt и .bat стратегий). Выбери другую папку или нажми «Нет» для скачивания.".to_string()
    };

    Ok(ZapretDirValidation {
        is_valid,
        resolved_dir: best_dir.to_string_lossy().to_string(),
        has_list_general: best_has_list,
        strategies_count: best_bats_count,
        message,
    })
}

#[tauri::command]
pub async fn download_and_extract_zapret() -> Result<String, String> {
    let client = Client::builder()
        .user_agent("iskorka-app/0.2")
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?;

    let release_api =
        "https://api.github.com/repos/Flowseal/zapret-discord-youtube/releases/latest";
    let resp = client
        .get(release_api)
        .send()
        .await
        .map_err(|e| format!("Ошибка запроса релиза Zapret: {}", e))?;

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("Ошибка разбора ответа GitHub: {}", e))?;

    let mut download_url = json["zipball_url"].as_str().map(|s| s.to_string());
    if let Some(assets) = json["assets"].as_array() {
        for asset in assets {
            if let Some(name) = asset["name"].as_str() {
                if name.to_lowercase().ends_with(".zip") {
                    if let Some(url) = asset["browser_download_url"].as_str() {
                        download_url = Some(url.to_string());
                        break;
                    }
                }
            }
        }
    }

    let zip_url = download_url.ok_or_else(|| "Не найдена ссылка на архив Zapret".to_string())?;
    let bytes = client
        .get(&zip_url)
        .send()
        .await
        .map_err(|e| format!("Ошибка скачивания архива Zapret: {}", e))?
        .bytes()
        .await
        .map_err(|e| format!("Ошибка чтения архива Zapret: {}", e))?;

    let target_dir = storage::get_base_dir().join("zapret");
    extract_zip_bytes(&bytes, &target_dir)?;

    Ok(target_dir.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn setup_zapret_for_soundcloud(
    zapret_dir: String,
    modify_list: bool,
    force_cycle: Option<bool>,
) -> Result<ZapretSetupResult, String> {
    let root = PathBuf::from(&zapret_dir);
    if !root.exists() {
        return Err(format!("Папка Zapret не найдена: {}", zapret_dir));
    }

    let list_file = find_list_general(&root);
    let mut added_count = 0usize;
    if modify_list {
        if let Some(ref lp) = list_file {
            added_count = modify_list_general_file(lp)?;
        }
    }

    let domains = read_domains_from_list(list_file.as_deref());
    let bats = collect_strategy_bats(&root);
    let strategy_names: Vec<String> = bats
        .iter()
        .filter_map(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|s| s.to_string())
        })
        .collect();

    if bats.is_empty() {
        return Ok(ZapretSetupResult {
            zapret_dir,
            list_path: list_file.map(|p| p.to_string_lossy().to_string()),
            strategies: strategy_names,
            active_strategy: None,
            soundcloud_reachable: false,
            message: "В папке Zapret не найдено .bat стратегий (general*, *alt*, *fake*)."
                .to_string(),
        });
    }

    let client = Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())?;

    let force = force_cycle.unwrap_or(false);
    if !force {
        if let Some(reachable_domain) = check_list_domains_reachable(&client, &domains).await {
            let list_note = if modify_list {
                format!(" (добавлено доменов: {})", added_count)
            } else {
                String::new()
            };
            return Ok(ZapretSetupResult {
                zapret_dir,
                list_path: list_file.map(|p| p.to_string_lossy().to_string()),
                strategies: strategy_names,
                active_strategy: None,
                soundcloud_reachable: true,
                message: format!(
                    "Домены из list-general.txt уже доступны ({}){}",
                    reachable_domain, list_note
                ),
            });
        }
    }

    let clean_re = Regex::new(r"\s+").unwrap();
    let mut chosen_strategy: Option<(String, String)> = None;

    for bat in &bats {
        let strat_label = bat
            .file_name()
            .and_then(|n| n.to_str())
            .map(|s| clean_re.replace_all(s, " ").to_string())
            .unwrap_or_else(|| bat.display().to_string());

        if launch_strategy_bat(bat).is_ok() {
            tokio::time::sleep(Duration::from_secs(3)).await;
            if let Some(reachable_domain) = check_list_domains_reachable(&client, &domains).await {
                chosen_strategy = Some((strat_label, reachable_domain));
                break;
            }
        }
    }

    if let Some((strat, reachable_domain)) = chosen_strategy {
        let list_note = if modify_list {
            format!(" • добавлено доменов: {}", added_count)
        } else {
            String::new()
        };
        Ok(ZapretSetupResult {
            zapret_dir,
            list_path: list_file.map(|p| p.to_string_lossy().to_string()),
            strategies: strategy_names,
            active_strategy: Some(strat.clone()),
            soundcloud_reachable: true,
            message: format!(
                "Запущена стратегия «{}», доступен {}{}",
                strat, reachable_domain, list_note
            ),
        })
    } else {
        Ok(ZapretSetupResult {
            zapret_dir,
            list_path: list_file.map(|p| p.to_string_lossy().to_string()),
            strategies: strategy_names,
            active_strategy: None,
            soundcloud_reachable: false,
            message:
                "Перебраны доступные .bat стратегии, но домены из list-general.txt пока не отвечают."
                    .to_string(),
        })
    }
}
#[tauri::command]
pub async fn start_saved_zapret_strategy(
    zapret_dir: String,
    strategy_name: String,
) -> Result<ZapretSetupResult, String> {
    let root = PathBuf::from(&zapret_dir);
    if !root.exists() {
        return Err(format!("Папка Zapret не найдена: {}", zapret_dir));
    }

    let bats = collect_strategy_bats(&root);
    let target_name = strategy_name.trim().to_lowercase();
    let target_bat = bats
        .iter()
        .find(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.to_lowercase() == target_name)
                .unwrap_or(false)
        })
        .cloned()
        .or_else(|| bats.first().cloned());

    let Some(bat_path) = target_bat else {
        return Err("В папке Zapret не найдены .bat стратегии".to_string());
    };

    let strat_label = bat_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(&strategy_name)
        .to_string();

    launch_strategy_bat(&bat_path)?;
    tokio::time::sleep(Duration::from_secs(3)).await;

    let list_file = find_list_general(&root);
    let domains = read_domains_from_list(list_file.as_deref());
    let client = Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
        .timeout(Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())?;

    let reachable = check_list_domains_reachable(&client, &domains).await;

    Ok(ZapretSetupResult {
        zapret_dir,
        list_path: list_file.map(|p| p.to_string_lossy().to_string()),
        strategies: bats
            .iter()
            .filter_map(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .map(|s| s.to_string())
            })
            .collect(),
        active_strategy: Some(strat_label.clone()),
        soundcloud_reachable: reachable.is_some(),
        message: if let Some(domain) = reachable {
            format!("Стратегия «{}» запущена (доступен {})", strat_label, domain)
        } else {
            format!(
                "Стратегия «{}» запущена, но домены пока не отвечают — попробуй переподбор",
                strat_label
            )
        },
    })
}
