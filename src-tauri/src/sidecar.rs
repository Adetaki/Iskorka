use crate::library::storage;
use crate::soundcloud::client::SoundCloudClient;
use crate::yandex::client::YandexMusicClient;
use crate::youtube::client::YouTubeClient;
use serde::{Deserialize, Serialize};
use std::fs;
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};
use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::{CommandChild, CommandEvent};

static NEXT_GENERATION: AtomicU64 = AtomicU64::new(1);

/// Дочерний процесс CIADPI, запущенный как sidecar из shell-плагина.
pub struct SidecarChild {
    pub child: CommandChild,
    pub generation: u64,
}

impl SidecarChild {
    fn kill(self) {
        let _ = self.child.kill();
    }
}

pub struct SidecarState(pub Mutex<Option<SidecarChild>>);

/// Последняя ошибка запуска/остановки CIADPI, чтобы показать её в интерфейсе.
static LAST_ERROR: Mutex<Option<String>> = Mutex::new(None);

fn set_last_error(err: Option<String>) {
    if let Ok(mut guard) = LAST_ERROR.lock() {
        *guard = err;
    }
}

fn last_error() -> Option<String> {
    LAST_ERROR.lock().ok().and_then(|guard| guard.clone())
}

// Хосты, к которым применяется обход. В РФ блокируется не только медиа-CDN,
// но и API/веб-домены, поэтому перечисляем все ключевые сервисы приложения.
// Формат byedpi: ":строка" + домены через пробел (см. --hosts).
const TARGET_HOSTS: &str = ":soundcloud.com www.soundcloud.com m.soundcloud.com api.soundcloud.com api-v2.soundcloud.com api-auth.soundcloud.com secure.soundcloud.com graph.soundcloud.com dwt.soundcloud.com soundcloud.cloud playback.media-streaming.soundcloud.cloud media-streaming.soundcloud.cloud assets.web.soundcloud.cloud sndcdn.com i1.sndcdn.com i2.sndcdn.com i3.sndcdn.com i4.sndcdn.com a-v2.sndcdn.com cf-media.sndcdn.com cf-hls-media.sndcdn.com cf-hls-opus-media.sndcdn.com hls-media.sndcdn.com music.youtube.com www.youtube.com youtube.com youtubei.googleapis.com i.ytimg.com lh3.googleusercontent.com yt3.googleusercontent.com googlevideo.com api.music.yandex.net music.yandex.net yandex.net";

const CONFIG_FILE: &str = "ciadpi_config.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CiadpiConfig {
    pub port: u16,
    pub preset: String,
    pub extra_args: String,
    pub auto_start: bool,
}

impl Default for CiadpiConfig {
    fn default() -> Self {
        Self {
            port: 1080,
            preset: "default".into(),
            extra_args: String::new(),
            auto_start: true,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct CiadpiStatus {
    pub running: bool,
    pub port: u16,
    pub preset: String,
    pub extra_args: String,
    pub auto_start: bool,
    pub proxy_url: String,
    pub last_error: Option<String>,
}

pub fn config_path() -> std::path::PathBuf {
    storage::get_base_dir().join(CONFIG_FILE)
}

pub fn load_config() -> CiadpiConfig {
    let Ok(raw) = fs::read_to_string(config_path()) else {
        return CiadpiConfig::default();
    };
    let mut config: CiadpiConfig = serde_json::from_str(&raw).unwrap_or_default();
    if config.port == 0 {
        config.port = 1080;
    }
    if config.preset.trim().is_empty() {
        config.preset = "default".into();
    }
    config
}

pub fn save_config(config: &CiadpiConfig) -> Result<(), String> {
    let path = config_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let json = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| format!("Не удалось сохранить настройки CIADPI: {}", e))
}

pub fn proxy_url_for_port(port: u16) -> String {
    format!("socks5h://127.0.0.1:{}", port)
}

/// Применяет адрес прокси к уже созданным HTTP-клиентам в памяти,
/// иначе после запуска CIADPI клиент продолжит ходить напрямую
/// (важно при первом запуске, когда файла с прокси ещё нет).
async fn apply_proxy_to_clients(app: &AppHandle, proxy: &str) {
    if let Some(sc) = app.try_state::<SoundCloudClient>() {
        if let Err(e) = sc.set_proxy(proxy.to_string()).await {
            eprintln!("[ciadpi] Не удалось применить прокси к SoundCloud: {}", e);
        }
    }
    if let Some(yt) = app.try_state::<YouTubeClient>() {
        if let Err(e) = yt.set_proxy(proxy.to_string()).await {
            eprintln!("[ciadpi] Не удалось применить прокси к YouTube: {}", e);
        }
    }
    if let Some(ym) = app.try_state::<YandexMusicClient>() {
        if let Err(e) = ym.set_proxy(proxy.to_string()) {
            eprintln!("[ciadpi] Не удалось применить прокси к Яндекс Музыке: {}", e);
        }
    }
}

/// Файл-маркер: прокси в proxy_config.txt записан и управляется CIADPI.
/// Ручной прокси из настроек этот маркер удаляет, чтобы CIADPI его не перезаписывал.
fn proxy_marker_path() -> std::path::PathBuf {
    crate::library::storage::get_base_dir().join("proxy_managed_by_ciadpi.txt")
}

pub(crate) fn mark_proxy_managed() {
    let _ = std::fs::write(proxy_marker_path(), b"1");
}

pub fn mark_proxy_manual() {
    let _ = std::fs::remove_file(proxy_marker_path());
}

/// CIADPI поднимает локальный SOCKS5. Любой локальный socks-адрес с большой
/// вероятностью является его старой/протухшей записью (например, порт после смены).
fn proxy_is_local_socks(proxy: &str) -> bool {
    let p = proxy.trim().to_ascii_lowercase();
    (p.starts_with("socks5://") || p.starts_with("socks5h://"))
        && (p.contains("127.0.0.1:") || p.contains("localhost:"))
}

/// Направляет трафик SoundCloud/YouTube в локальный CIADPI.
/// В отличие от старой версии, не оставляет протухший прокси: если прокси пуст,
/// помечен нашим маркером или выглядит как локальный SOCKS CIADPI — приводим его
/// к текущему порту. Явно заданный пользователем (например, HTTP) прокси сохраняем.
async fn ensure_own_proxy(app: &AppHandle, port: u16) {
    let managed_url = proxy_url_for_port(port);
    let current_proxy = crate::soundcloud::network::load_saved_proxy();
    let managed_marker = proxy_marker_path().exists();

    if current_proxy.trim().is_empty() || managed_marker || proxy_is_local_socks(&current_proxy) {
        if current_proxy != managed_url {
            crate::soundcloud::network::save_proxy(&managed_url);
        }
        mark_proxy_managed();
        apply_proxy_to_clients(app, &managed_url).await;
    } else {
        // Пользователь вручную задал внешний/HTTP прокси — не перезаписываем.
        apply_proxy_to_clients(app, &current_proxy).await;
    }
}

/// Убирает прокси CIADPI, чтобы после остановки обхода SoundCloud/YouTube шли напрямую.
async fn clear_own_proxy(app: &AppHandle, port: u16) {
    let current_proxy = crate::soundcloud::network::load_saved_proxy();
    if current_proxy.trim().is_empty() {
        mark_proxy_manual();
        return;
    }
    let managed_marker = proxy_marker_path().exists();
    let matches_port = current_proxy == proxy_url_for_port(port)
        || current_proxy.contains(&format!("127.0.0.1:{}", port));
    if managed_marker || matches_port {
        crate::soundcloud::network::save_proxy("");
        mark_proxy_manual();
        apply_proxy_to_clients(app, "").await;
    }
}

fn preset_args(preset: &str) -> Vec<String> {
    // Стратегии подобраны по рекомендациям byedpi для Windows: split+disorder,
    // а тяжёлые модификации (tlsrec/oob) включаются только по триггеру --auto.
    // --fake на Windows нестабилен, поэтому в пресетах его нет.
    let args: &[&str] = match preset {
        "soft" => &[
            "--split", "2+s", "--disorder", "2+s", "--auto=torst", "--timeout", "5",
        ],
        "aggressive" => &[
            "--split", "1+s", "--disorder", "1+s", "--oob", "1+s", "--auto=torst", "--timeout", "3",
            "--tlsrec", "1+s",
        ],
        "custom" => &[],
        // "default" и любое неизвестное значение
        _ => &[
            "--split", "1+s", "--disorder", "3+s", "--auto=torst", "--timeout", "4", "--tlsrec",
            "1+s",
        ],
    };
    args.iter().map(|s| s.to_string()).collect()
}

fn split_extra_args(raw: &str) -> Vec<String> {
    raw.split_whitespace()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect()
}

#[cfg(windows)]
mod win_job {
    use std::ffi::c_void;
    use std::sync::OnceLock;
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation,
        SetInformationJobObject,
    };
    use windows_sys::Win32::System::Threading::{
        OpenProcess, PROCESS_SET_QUOTA, PROCESS_TERMINATE,
    };

    // Храним адрес хэндла как usize (сам *mut c_void не Sync/Send),
    // а обратно в указатель превращаем перед каждым использованием.
    static JOB_HANDLE: OnceLock<usize> = OnceLock::new();

    pub fn attach_child(pid: u32) {
        unsafe {
            let job_addr = *JOB_HANDLE.get_or_init(|| {
                let h: *mut c_void = CreateJobObjectW(std::ptr::null(), std::ptr::null());
                if h.is_null() {
                    eprintln!("[ciadpi] Не удалось создать Job Object");
                    return 0;
                }

                let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
                info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;

                let ok = SetInformationJobObject(
                    h,
                    JobObjectExtendedLimitInformation,
                    &info as *const _ as *const _,
                    std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
                );
                if ok == 0 {
                    eprintln!("[ciadpi] Не удалось настроить Job Object");
                }

                h as usize
            });

            if job_addr == 0 {
                return;
            }
            let job = job_addr as *mut c_void;

            let proc_handle: *mut c_void =
                OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, 0, pid);
            if proc_handle.is_null() {
                eprintln!("[ciadpi] Не удалось открыть хэндл процесса {}", pid);
                return;
            }

            if AssignProcessToJobObject(job, proc_handle) == 0 {
                eprintln!("[ciadpi] Не удалось присоединить процесс к Job Object");
            }

            CloseHandle(proc_handle);
        }
    }
}

/// Порт должен быть свободен: иначе CIADPI молча не запустится,
/// а приложение будет считать, что обход работает.
fn ensure_port_available(port: u16) -> Result<(), String> {
    let mut last_error = None;
    // Небольшой запас на то, чтобы прошлый процесс CIADPI успел освободить порт.
    for _ in 0..10 {
        match TcpListener::bind(("127.0.0.1", port)) {
            Ok(listener) => {
                drop(listener);
                return Ok(());
            }
            Err(e) => {
                last_error = Some(e);
                std::thread::sleep(Duration::from_millis(80));
            }
        }
    }
    Err(format!(
        "Порт {} уже занят ({}). Закрой программу, которая его использует, или выбери другой порт в настройках CIADPI.",
        port,
        last_error
            .map(|e| e.to_string())
            .unwrap_or_else(|| "неизвестная ошибка".into())
    ))
}

/// Ждём, пока CIADPI начнёт принимать подключения на локальном порту.
fn wait_for_port(port: u16, timeout: Duration) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let deadline = Instant::now() + timeout;
    loop {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(150)).is_ok() {
            return true;
        }
        if Instant::now() >= deadline {
            return false;
        }
        std::thread::sleep(Duration::from_millis(80));
    }
}

fn spawn_with_config(app: &AppHandle, config: &CiadpiConfig) -> Result<(), String> {
    stop_ciadpi(app);
    ensure_port_available(config.port)?;

    let mut final_args: Vec<String> = vec![
        "--ip".into(),
        "127.0.0.1".into(),
        "--port".into(),
        config.port.to_string(),
        "--buf-size".into(),
        "32768".into(),
        "--hosts".into(),
        TARGET_HOSTS.into(),
    ];
    final_args.extend(preset_args(&config.preset));
    final_args.extend(split_extra_args(&config.extra_args));

    let generation = NEXT_GENERATION.fetch_add(1, Ordering::SeqCst);
    let (mut rx, child) = app
        .shell()
        .sidecar("ciadpi")
        .map_err(|e| format!("Sidecar не найден: {}", e))?
        .args(final_args)
        .spawn()
        .map_err(|e| format!("Ошибка запуска sidecar: {}", e))?;

    #[cfg(windows)]
    win_job::attach_child(child.pid());

    if !wait_for_port(config.port, Duration::from_millis(2000)) {
        let _ = child.kill();
        return Err(format!("CIADPI не начал слушать порт {}", config.port));
    }

    let state = app.state::<SidecarState>();
    *state.0.lock().unwrap() = Some(SidecarChild { child, generation });

    let app_handle = app.clone();
    let port = config.port;
    tauri::async_runtime::spawn(async move {
        let mut exit_reason: Option<String> = None;
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stderr(line) => {
                    eprintln!("[ciadpi] {}", String::from_utf8_lossy(&line));
                }
                CommandEvent::Terminated(payload) => {
                    exit_reason = Some(format!(
                        "процесс завершился (код {})",
                        payload
                            .code
                            .map(|c| c.to_string())
                            .unwrap_or_else(|| "—".into())
                    ));
                    break;
                }
                CommandEvent::Error(err) => {
                    exit_reason = Some(err);
                    break;
                }
                _ => {}
            }
        }

        // Если это всё ещё текущий процесс (не остановлен намеренно и не заменён
        // новым), значит CIADPI упал сам: честно помечаем статус и убираем
        // мёртвый прокси, чтобы приложение не ходило в никуда.
        let was_current = {
            let state = app_handle.state::<SidecarState>();
            let mut guard = state.0.lock().unwrap();
            if guard
                .as_ref()
                .map(|c| c.generation == generation)
                .unwrap_or(false)
            {
                let _ = guard.take();
                true
            } else {
                false
            }
        };
        if was_current {
            if let Some(reason) = exit_reason {
                set_last_error(Some(format!("CIADPI остановился: {}", reason)));
            }
            clear_own_proxy(&app_handle, port).await;
        }
    });

    Ok(())
}

pub fn stop_ciadpi(app: &AppHandle) {
    if let Some(state) = app.try_state::<SidecarState>() {
        if let Some(child) = state.0.lock().unwrap().take() {
            let _ = child.kill();
        }
    }
}

pub fn is_running(app: &AppHandle) -> bool {
    app.try_state::<SidecarState>()
        .map(|state| state.0.lock().map(|guard| guard.is_some()).unwrap_or(false))
        .unwrap_or(false)
}

/// Проверяет, что через локальный SOCKS-прокси реально открывается SoundCloud.
/// Любой HTTP-ответ (даже 401) означает, что TLS-соединение состоялось.
async fn check_proxy_reachable(port: u16) -> bool {
    let proxy = proxy_url_for_port(port);
    let Ok(client) = crate::soundcloud::network::build_http_client(Some(&proxy)).await else {
        return false;
    };
    client
        .get("https://api-v2.soundcloud.com/")
        .timeout(Duration::from_secs(4))
        .send()
        .await
        .is_ok()
}

#[allow(dead_code)]
pub async fn init_sidecar(app: AppHandle) -> Result<String, String> {
    let config = load_config();
    if !config.auto_start {
        // Прокси мог остаться с прошлого запуска: без CIADPI он ведёт в никуда.
        clear_own_proxy(&app, config.port).await;
        return Ok("CIADPI отключён в настройках".into());
    }

    // Если выбранная стратегия не открывает SoundCloud, пробуем остальные
    // пресеты и сохраняем рабочий: «из коробки» без ручной настройки.
    let mut presets_to_try = vec![config.preset.clone()];
    if config.preset != "custom" {
        for preset in ["default", "aggressive", "soft"] {
            if !presets_to_try.iter().any(|p| p == preset) {
                presets_to_try.push(preset.to_string());
            }
        }
    }

    let mut last_error = String::new();
    let total = presets_to_try.len();
    for (index, preset) in presets_to_try.iter().enumerate() {
        let mut candidate = config.clone();
        candidate.preset = preset.clone();

        if let Err(e) = spawn_with_config(&app, &candidate) {
            last_error = e;
            continue;
        }

        if check_proxy_reachable(candidate.port).await {
            if *preset != config.preset {
                let _ = save_config(&candidate);
            }
            set_last_error(None);
            ensure_own_proxy(&app, candidate.port).await;
            return Ok(format!(
                "CIADPI запущен на порту {} (стратегия: {})",
                candidate.port, preset
            ));
        }

        last_error = format!("стратегия «{}» не открыла SoundCloud", preset);

        // Последняя попытка: оставляем процесс работать, даже если проверка
        // не прошла (DPI может резать только часть запросов).
        if index + 1 == total {
            ensure_own_proxy(&app, candidate.port).await;
            set_last_error(Some(last_error.clone()));
            return Ok(format!(
                "CIADPI запущен, но SoundCloud пока недоступен ({})",
                preset
            ));
        }
    }

    clear_own_proxy(&app, config.port).await;
    set_last_error(Some(last_error.clone()));
    Err(if last_error.is_empty() {
        "CIADPI не удалось запустить".into()
    } else {
        last_error
    })
}

fn build_status(app: &AppHandle) -> CiadpiStatus {
    let config = load_config();
    CiadpiStatus {
        running: is_running(app),
        port: config.port,
        preset: config.preset,
        extra_args: config.extra_args,
        auto_start: config.auto_start,
        proxy_url: proxy_url_for_port(config.port),
        last_error: last_error(),
    }
}

#[tauri::command]
pub fn get_ciadpi_config(app: AppHandle) -> CiadpiStatus {
    build_status(&app)
}

#[tauri::command]
pub async fn set_ciadpi_config(
    app: AppHandle,
    port: u16,
    preset: String,
    extra_args: String,
    auto_start: bool,
) -> Result<CiadpiStatus, String> {
    let config = CiadpiConfig {
        port: if port == 0 { 1080 } else { port },
        preset,
        extra_args,
        auto_start,
    };
    save_config(&config)?;

    let was_running = is_running(&app);
    if was_running && !config.auto_start {
        stop_ciadpi(&app);
        clear_own_proxy(&app, config.port).await;
        set_last_error(None);
    } else if was_running || config.auto_start {
        if let Err(e) = spawn_with_config(&app, &config) {
            set_last_error(Some(e.clone()));
            return Err(e);
        }
        set_last_error(None);
        ensure_own_proxy(&app, config.port).await;
    }

    Ok(build_status(&app))
}

#[tauri::command]
pub async fn start_ciadpi(app: AppHandle) -> Result<CiadpiStatus, String> {
    let config = load_config();
    if let Err(e) = spawn_with_config(&app, &config) {
        clear_own_proxy(&app, config.port).await;
        set_last_error(Some(e.clone()));
        return Err(e);
    }
    set_last_error(None);
    ensure_own_proxy(&app, config.port).await;
    Ok(build_status(&app))
}

#[tauri::command]
pub async fn stop_ciadpi_process(app: AppHandle) -> CiadpiStatus {
    let config = load_config();
    stop_ciadpi(&app);
    clear_own_proxy(&app, config.port).await;
    build_status(&app)
}

#[tauri::command]
pub fn ciadpi_status(app: AppHandle) -> CiadpiStatus {
    build_status(&app)
}
