mod cache_manager;
mod commands;
mod library;
mod security;
mod sidecar;
mod soundcloud;
mod yandex;
mod youtube;

use sidecar::SidecarState;
use sidecar::stop_ciadpi;
use soundcloud::client::SoundCloudClient;
use yandex::client::YandexMusicClient;
use youtube::client::YouTubeClient;
use tauri::Manager;
#[cfg(desktop)]
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(desktop)]
use tauri::{
    WindowEvent,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

#[cfg(desktop)]
static QUITTING: AtomicBool = AtomicBool::new(false);

#[cfg(desktop)]
fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg(desktop)]
fn toggle_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(true);
        if is_visible {
            let _ = window.hide();
        } else {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }
}

pub fn run() {
    let _ = tokio_rustls::rustls::crypto::ring::default_provider().install_default();
    let sc_client = tauri::async_runtime::block_on(SoundCloudClient::new());
    let yt_client = tauri::async_runtime::block_on(YouTubeClient::new());
    let ym_client = YandexMusicClient::new();

    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init());

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_updater::Builder::new().build())
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                show_main_window(app);
            }));
    }

    builder
        .manage(sc_client)
        .manage(yt_client)
        .manage(ym_client)
        .manage(SidecarState(std::sync::Mutex::new(None)))
        .setup(|app| {
            // Доступ к файлам через asset-протокол выдаётся только на каталоги,
            // которыми реально пользуется плеер, а не на весь диск.
            {
                let scope = app.asset_protocol_scope();
                let base_dir = crate::library::storage::get_base_dir();
                let _ = scope.allow_directory(&base_dir, true);
                let _ = scope.allow_directory(crate::library::storage::get_downloads_dir(), true);
                for folder in crate::library::storage::load_data().folders {
                    let _ = scope.allow_directory(std::path::Path::new(&folder), true);
                }
            }

            #[cfg(desktop)]
            {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    match sidecar::init_sidecar(handle).await {
                        Ok(msg) => eprintln!("[iskorka] {}", msg),
                        Err(e) => eprintln!("[iskorka] {}", e),
                    }
                });

                // --- Иконка в трее ---
                let show_item = MenuItem::with_id(app, "show", "Показать iskorka", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
                let tray_menu = Menu::with_items(
                    app,
                    &[&show_item, &PredefinedMenuItem::separator(app)?, &quit_item],
                )?;

                let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                    .menu(&tray_menu)
                    .show_menu_on_left_click(false)
                    .tooltip("iskorka")
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "show" => show_main_window(app),
                        "quit" => {
                            QUITTING.store(true, Ordering::SeqCst);
                            app.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            toggle_main_window(tray.app_handle());
                        }
                    });

                if let Some(icon) = app.default_window_icon().cloned() {
                    tray_builder = tray_builder.icon(icon);
                }
                tray_builder.build(app)?;

                // --- Закрытие окна (крестик) сворачивает в трей вместо выхода ---
                if let Some(window) = app.get_webview_window("main") {
                    let window_handle = window.clone();
                    window.on_window_event(move |event| {
                        if let WindowEvent::CloseRequested { api, .. } = event {
                            if !QUITTING.load(Ordering::SeqCst) {
                                api.prevent_close();
                                let _ = window_handle.hide();
                            }
                        }
                    });
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_library_state,
            commands::add_local_folder,
            commands::toggle_favorite,
            commands::record_play_seed,
            commands::create_playlist,
            commands::add_to_playlist,
            commands::sc_search,
            commands::sc_get_wave,
            commands::sc_prepare_stream,
            commands::sc_download_track,
            commands::yt_search,
            commands::yt_prepare_stream,
            commands::yt_download_track,
            commands::ym_search,
            commands::ym_prepare_stream,
            commands::ym_download_track,
            commands::get_proxy_config,
            commands::set_proxy_config,
            commands::get_track_lyrics,
            commands::sc_network_diagnostics,
            commands::sc_refresh_client_id,
            cache_manager::get_cache_size_mb,
            cache_manager::get_cache_limit_mb,
            cache_manager::set_cache_limit_mb,
            cache_manager::clear_app_cache,
            cache_manager::get_cache_breakdown,
            cache_manager::clear_stream_cache,
            cache_manager::clear_lyrics_cache,
            cache_manager::trim_stream_cache,
            sidecar::get_ciadpi_config,
            sidecar::set_ciadpi_config,
            sidecar::start_ciadpi,
            sidecar::stop_ciadpi_process,
            sidecar::ciadpi_status,
            commands::fetch_public_playlist_tracks,
            open_external_url,
            allow_asset_path,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if matches!(
                event,
                tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit
            ) {
                stop_ciadpi(app_handle);
            }
        });
}

/// Разрешает asset-протоколу читать конкретный файл, выбранный пользователем
/// (например, обложку плейлиста). Скоуп по умолчанию пуст.
#[tauri::command]
fn allow_asset_path(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let file = std::path::PathBuf::from(path);
    if !file.exists() {
        return Err("Файл не найден".into());
    }
    app.asset_protocol_scope()
        .allow_file(&file)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn open_external_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    // Строгая проверка схемы: иначе через cmd/start можно подсунуть
    // произвольную команду (например, file: или ms-msdt:).
    let parsed = url::Url::parse(url.trim()).map_err(|e| format!("Некорректная ссылка: {}", e))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Открывать можно только http(s)-ссылки".into());
    }
    let safe_url = parsed.as_str();

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        // Один аргумент без участия cmd.exe: URL не может внедрить команду.
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", safe_url])
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        use tauri_plugin_opener::OpenerExt;
        app.opener()
            .open_url(safe_url, None::<&str>)
            .map_err(|e| e.to_string())?;
    }
    let _ = app;
    Ok(())
}