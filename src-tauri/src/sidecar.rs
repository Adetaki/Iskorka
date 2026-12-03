use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::{CommandChild, CommandEvent};

pub struct SidecarState(pub Mutex<Option<CommandChild>>);

const TARGET_HOSTS: &str = ":playback.media-streaming.soundcloud.cloud sndcdn.com soundcloud.com i1.sndcdn.com i2.sndcdn.com cf-media.sndcdn.com";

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

fn is_preview_transcoding_placeholder() {} // (не трогаем, оставлено для контекста — удалите эту строку, лишнее)

fn spawn_with_args(app: &AppHandle, strategy_args: &[String]) -> Result<(), String> {
    stop_ciadpi(app);

    let mut final_args: Vec<String> = vec![
        "--ip".into(),
        "127.0.0.1".into(),
        "--port".into(),
        "1080".into(),
        "--buf-size".into(),
        "32768".into(),
        "--hosts".into(),
        TARGET_HOSTS.into(),
    ];
    final_args.extend(strategy_args.iter().cloned());

    let (mut rx, child) = app
        .shell()
        .sidecar("ciadpi")
        .map_err(|e| format!("Sidecar не найден: {}", e))?
        .args(final_args)
        .spawn()
        .map_err(|e| format!("Ошибка запуска sidecar: {}", e))?;

    #[cfg(windows)]
    win_job::attach_child(child.pid());

    let state = app.state::<SidecarState>();
    *state.0.lock().unwrap() = Some(child);

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            if let CommandEvent::Stderr(line) = event {
                eprintln!("[ciadpi] {}", String::from_utf8_lossy(&line));
            }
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

pub async fn init_sidecar(app: AppHandle) -> Result<String, String> {
    let args: Vec<String> = vec![
        "--split".into(),
        "1+s".into(),
        "--disorder".into(),
        "3+s".into(),
        "--auto=torst".into(),
        "--timeout".into(),
        "3".into(),
        "--tlsrec".into(),
        "1+s".into(),
    ];

    spawn_with_args(&app, &args)?;
    Ok("Sidecar запущен".into())
}
