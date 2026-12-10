use std::{
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, RunEvent, WindowEvent,
};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut, ShortcutEvent, ShortcutState};

#[cfg(target_os = "macos")]
use tauri::ActivationPolicy;

#[cfg(target_os = "macos")]
use tauri_nspanel::{
    tauri_panel, CollectionBehavior, ManagerExt, PanelLevel, StyleMask, WebviewWindowExt,
};

#[cfg(target_os = "macos")]
tauri_panel! {
    panel!(ZundamonPanel {
        config: {
            can_become_key_window: true,
            is_floating_panel: true
        }
    })
}

struct WhisperBackendState(Mutex<Option<Child>>);

fn is_child_running(child: &mut Child) -> bool {
    matches!(child.try_wait(), Ok(None))
}

fn resolve_backend_dir(dev: bool) -> Result<PathBuf, String> {
    if !dev {
        return Err(
            "Whisper is an external prerequisite in release builds. Run `make whisper` before using voice input.".to_string(),
        );
    }

    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let repository_root = manifest_dir
        .parent()
        .ok_or_else(|| "Repository root could not be resolved.".to_string())?;
    let canonical_root = repository_root
        .canonicalize()
        .map_err(|error| format!("Repository root could not be resolved: {error}"))?;
    let backend_dir = repository_root.join("backend");
    let canonical_backend = backend_dir
        .canonicalize()
        .map_err(|error| format!("Development Whisper backend was not found: {error}"))?;

    if !canonical_backend.starts_with(&canonical_root) {
        return Err("Development Whisper backend must stay inside the repository.".to_string());
    }
    if !canonical_backend.join("main.py").is_file() {
        return Err("Development Whisper backend main.py was not found.".to_string());
    }

    Ok(canonical_backend)
}

fn resolve_uvicorn_path(backend_dir: &Path) -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        backend_dir
            .join(".venv")
            .join("Scripts")
            .join("uvicorn.exe")
    }
    #[cfg(not(target_os = "windows"))]
    {
        backend_dir.join(".venv").join("bin").join("uvicorn")
    }
}

fn whisper_backend_args(_dev: bool) -> Vec<&'static str> {
    vec!["main:app", "--host", "127.0.0.1", "--port", "5100"]
}

fn stop_whisper_backend(state: &WhisperBackendState) {
    let Ok(mut child_slot) = state.0.lock() else {
        return;
    };
    let Some(mut child) = child_slot.take() else {
        return;
    };

    stop_child(&mut child);
}

fn stop_child(child: &mut Child) {
    if is_child_running(child) {
        let _ = child.kill();
    }
    let _ = child.wait();
}

#[tauri::command]
fn start_whisper_backend(state: tauri::State<'_, WhisperBackendState>) -> Result<String, String> {
    let backend_dir = resolve_backend_dir(cfg!(debug_assertions))?;
    let mut child_slot = state
        .0
        .lock()
        .map_err(|_| "Whisper backend state lock failed.".to_string())?;

    if let Some(child) = child_slot.as_mut() {
        if is_child_running(child) {
            return Ok("Whisper backend is already running.".to_string());
        }
    }

    let uvicorn = resolve_uvicorn_path(&backend_dir);
    if !uvicorn.exists() {
        return Err(
            "backend/.venv/bin/uvicorn was not found. Run `make setup-whisper` first.".to_string(),
        );
    }

    let child = Command::new(uvicorn)
        .args(whisper_backend_args(cfg!(debug_assertions)))
        .current_dir(backend_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|error| format!("Failed to start Whisper backend: {error}"))?;

    *child_slot = Some(child);
    Ok("Whisper backend start requested.".to_string())
}

#[cfg(target_os = "macos")]
fn convert_to_panel(window: &tauri::WebviewWindow) {
    if let Ok(panel) = window.to_panel::<ZundamonPanel>() {
        panel.set_level(PanelLevel::Floating.value());
        panel.set_style_mask(StyleMask::empty().nonactivating_panel().into());
        panel.set_collection_behavior(
            CollectionBehavior::new()
                .full_screen_auxiliary()
                .can_join_all_spaces()
                .into(),
        );
    }
}

/// メインウィンドウを表示する。macOS では NSPanel 経由で表示。
fn show_main_window(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    {
        if let Ok(panel) = app.get_webview_panel("main") {
            panel.show();
            return;
        }
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// メインウィンドウを隠す。macOS では NSPanel 経由で隠す。
fn hide_main_window(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    {
        if let Ok(panel) = app.get_webview_panel("main") {
            panel.hide();
            return;
        }
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

/// メインウィンドウの表示/非表示をトグルする。
fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if window.is_visible().unwrap_or(false) {
            hide_main_window(app);
        } else {
            show_main_window(app);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let shortcut_toggle = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyZ);
    let shortcut_mic = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyM);
    let shortcut_realtime = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyR);

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .plugin(tauri_plugin_notification::init());

    #[cfg(target_os = "macos")]
    let builder = builder.plugin(tauri_nspanel::init());

    let app = builder
        .manage(WhisperBackendState(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![start_whisper_backend])
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event: ShortcutEvent| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }

                    if shortcut == &shortcut_toggle {
                        toggle_main_window(app);
                    } else if shortcut == &shortcut_mic {
                        let _ = app.emit_to("main", "global-shortcut", "mic");
                    } else if shortcut == &shortcut_realtime {
                        let _ = app.emit_to("main", "global-shortcut", "realtime");
                    }
                })
                .with_shortcuts([shortcut_toggle, shortcut_mic, shortcut_realtime])
                .unwrap()
                .build(),
        )
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(ActivationPolicy::Accessory);

            let show_item = MenuItemBuilder::with_id("show", "表示").build(app)?;
            let hide_item = MenuItemBuilder::with_id("hide", "隠す").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "終了").build(app)?;

            let menu = MenuBuilder::new(app)
                .item(&show_item)
                .item(&hide_item)
                .separator()
                .item(&quit_item)
                .build()?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .show_menu_on_left_click(true)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => show_main_window(app),
                    "hide" => hide_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            if let Some(window) = app.get_webview_window("main") {
                #[cfg(target_os = "macos")]
                convert_to_panel(&window);

                let win = window.clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = win.hide();
                    }
                });
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app, event| {
        if matches!(event, RunEvent::Exit) {
            stop_whisper_backend(&app.state::<WhisperBackendState>());
        }
    });
}

#[cfg(test)]
mod tests {
    use super::{resolve_backend_dir, stop_child, whisper_backend_args};

    #[test]
    fn release_backend_args_do_not_enable_reload() {
        let args = whisper_backend_args(false);

        assert_eq!(
            args,
            vec!["main:app", "--host", "127.0.0.1", "--port", "5100"]
        );
        assert!(!args.iter().any(|arg| *arg == "--reload"));
    }

    #[test]
    fn release_backend_requires_external_service() {
        let error =
            resolve_backend_dir(false).expect_err("release must not search for a bundled backend");

        assert!(error.contains("external prerequisite in release builds"));
    }

    #[test]
    fn development_backend_is_canonical_repository_path() {
        let backend =
            resolve_backend_dir(true).expect("repository backend should exist in development");

        assert!(backend.join("main.py").is_file());
    }

    #[test]
    fn stop_child_kills_and_reaps_backend_process() {
        #[cfg(unix)]
        let mut child = std::process::Command::new("sh")
            .args(["-c", "sleep 30"])
            .spawn()
            .expect("test child should start");
        #[cfg(windows)]
        let mut child = std::process::Command::new("cmd")
            .args(["/C", "ping", "127.0.0.1", "-n", "31"])
            .spawn()
            .expect("test child should start");

        stop_child(&mut child);

        assert!(child
            .try_wait()
            .expect("test child status should be readable")
            .is_some());
    }
}
