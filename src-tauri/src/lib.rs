mod binaries;
mod queue;
mod settings;
mod tray;
mod ytdlp;

use binaries::{
    download_ffmpeg as dl_ffmpeg_impl, download_or_update_ytdlp as update_ytdlp_impl,
    get_binary_status as binary_status_impl, resolve_binary_path, BinaryStatus,
};
use queue::{DownloadJob, QueueManager};
use serde::Serialize;
use settings::{
    load_history, load_settings, save_history, save_settings, AppSettings, HistoryEntry,
};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, RunEvent, WindowEvent};
use tauri_plugin_opener::OpenerExt;
use ytdlp::args::{build_download_args, format_command_preview, DownloadRequest};
use ytdlp::parser::MediaInfo;
use ytdlp::runner::inspect_url as inspect_url_impl;

#[tauri::command]
async fn inspect_url(
    app: AppHandle,
    url: String,
    cookies_from_browser: Option<String>,
) -> Result<MediaInfo, String> {
    let (ytdlp_path, _) = resolve_binary_path(&app, "yt-dlp").ok_or_else(|| {
        "yt-dlp binary not found. Open Settings -> Dependencies to install it.".to_string()
    })?;
    inspect_url_impl(&ytdlp_path, &url, cookies_from_browser.as_deref()).await
}

#[tauri::command]
async fn preview_command(app: AppHandle, request: DownloadRequest) -> Result<String, String> {
    let ffmpeg_dir = resolve_binary_path(&app, "ffmpeg")
        .and_then(|(p, _)| p.parent().map(|d| d.to_path_buf()));
    let args = build_download_args(&request, ffmpeg_dir.as_deref());
    Ok(format_command_preview("yt-dlp", &args))
}

#[tauri::command]
async fn enqueue_download(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
    request: DownloadRequest,
) -> Result<DownloadJob, String> {
    if request.url.trim().is_empty() {
        return Err("URL cannot be empty".to_string());
    }
    Ok(queue.enqueue(&app, request).await)
}

#[tauri::command]
async fn get_queue(queue: tauri::State<'_, QueueManager>) -> Result<Vec<DownloadJob>, String> {
    Ok(queue.list_jobs().await)
}

#[tauri::command]
async fn cancel_download(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    queue.cancel_job(&app, &id).await
}

#[tauri::command]
async fn pause_download(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    queue.pause_job(&app, &id).await
}

#[tauri::command]
async fn resume_download(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    queue.resume_job(&app, &id).await
}

#[tauri::command]
async fn retry_download(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    queue.retry_job(&app, &id).await
}

#[tauri::command]
async fn remove_download(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
    id: String,
) -> Result<(), String> {
    queue.remove_job(&app, &id).await
}

#[tauri::command]
async fn clear_finished_downloads(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
) -> Result<(), String> {
    queue.clear_finished(&app).await
}

#[tauri::command]
async fn pause_all_downloads(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
) -> Result<(), String> {
    queue.pause_all(&app).await
}

#[tauri::command]
async fn resume_all_downloads(
    app: AppHandle,
    queue: tauri::State<'_, QueueManager>,
) -> Result<(), String> {
    queue.resume_all(&app).await
}

#[tauri::command]
async fn get_paused_all(queue: tauri::State<'_, QueueManager>) -> Result<bool, String> {
    Ok(queue.is_paused_all())
}

#[tauri::command]
async fn get_history(app: AppHandle) -> Result<Vec<HistoryEntry>, String> {
    Ok(load_history(&app))
}

#[tauri::command]
async fn clear_history(app: AppHandle) -> Result<Vec<HistoryEntry>, String> {
    let empty: Vec<HistoryEntry> = Vec::new();
    save_history(&app, &empty)?;
    let _ = app.emit("history-updated", &empty);
    Ok(empty)
}

#[tauri::command]
async fn remove_history_item(app: AppHandle, id: String) -> Result<Vec<HistoryEntry>, String> {
    let mut history = load_history(&app);
    history.retain(|item| item.id != id);
    save_history(&app, &history)?;
    let _ = app.emit("history-updated", &history);
    Ok(history)
}

#[tauri::command]
async fn get_settings(app: AppHandle) -> Result<AppSettings, String> {
    Ok(load_settings(&app))
}

#[tauri::command]
async fn update_settings(app: AppHandle, settings: AppSettings) -> Result<AppSettings, String> {
    save_settings(&app, &settings)?;
    let _ = app.emit("settings-updated", &settings);
    Ok(settings)
}

#[tauri::command]
async fn get_binary_status(app: AppHandle) -> Result<BinaryStatus, String> {
    binary_status_impl(&app).await
}

#[tauri::command]
async fn update_ytdlp(app: AppHandle) -> Result<BinaryStatus, String> {
    update_ytdlp_impl(&app).await
}

#[tauri::command]
async fn download_ffmpeg(app: AppHandle) -> Result<BinaryStatus, String> {
    dl_ffmpeg_impl(&app).await
}

#[tauri::command]
fn open_main_window(app: AppHandle) {
    tray::show_main_window(&app);
    tray::hide_popover_window(&app);
}

#[tauri::command]
fn hide_popover(app: AppHandle) {
    tray::hide_popover_window(&app);
}

#[tauri::command]
fn reveal_file(app: AppHandle, path: String) -> Result<(), String> {
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|e| format!("Failed to reveal file: {e}"))
}

#[tauri::command]
fn open_downloads_folder(app: AppHandle) -> Result<(), String> {
    let settings = load_settings(&app);
    app.opener()
        .open_path(settings.download_dir, None::<&str>)
        .map_err(|e| format!("Failed to open downloads folder: {e}"))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FolderEntry {
    name: String,
    path: String,
    is_hidden: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FolderShortcut {
    label: String,
    path: String,
    kind: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DirectoryListing {
    current_path: String,
    parent_path: Option<String>,
    entries: Vec<FolderEntry>,
    shortcuts: Vec<FolderShortcut>,
}

fn resolve_existing_directory(path: Option<&str>) -> PathBuf {
    let fallback = dirs::download_dir()
        .or_else(dirs::home_dir)
        .unwrap_or_else(|| PathBuf::from("/"));

    let candidate = match path.map(str::trim).filter(|s| !s.is_empty()) {
        Some(p) => PathBuf::from(p),
        None => return fallback,
    };

    let mut current = candidate.as_path();
    loop {
        if current.is_dir() {
            return std::fs::canonicalize(current).unwrap_or_else(|_| current.to_path_buf());
        }
        match current.parent() {
            Some(parent) => current = parent,
            None => return fallback,
        }
    }
}

fn collect_folder_shortcuts() -> Vec<FolderShortcut> {
    let candidates: Vec<(&str, &str, Option<PathBuf>)> = vec![
        ("Home", "home", dirs::home_dir()),
        ("Desktop", "desktop", dirs::desktop_dir()),
        ("Downloads", "downloads", dirs::download_dir()),
        ("Documents", "documents", dirs::document_dir()),
        (
            if cfg!(target_os = "macos") {
                "Movies"
            } else {
                "Videos"
            },
            "movies",
            dirs::video_dir(),
        ),
        ("Music", "music", dirs::audio_dir()),
    ];

    candidates
        .into_iter()
        .filter_map(|(label, kind, maybe_path)| {
            let p = maybe_path?;
            if p.is_dir() {
                Some(FolderShortcut {
                    label: label.to_string(),
                    path: p.to_string_lossy().to_string(),
                    kind: kind.to_string(),
                })
            } else {
                None
            }
        })
        .collect()
}

fn list_directory_sync(
    path: Option<String>,
    include_hidden: bool,
) -> Result<DirectoryListing, String> {
    let resolved = resolve_existing_directory(path.as_deref());
    let read_dir = std::fs::read_dir(&resolved)
        .map_err(|e| format!("Failed to read directory {}: {e}", resolved.display()))?;

    let mut entries = Vec::new();
    for item in read_dir.flatten() {
        let entry_path = item.path();
        if !entry_path.is_dir() {
            continue;
        }
        let name = item.file_name().to_string_lossy().to_string();
        let is_hidden = name.starts_with('.');
        if !include_hidden && is_hidden {
            continue;
        }
        entries.push(FolderEntry {
            name,
            path: entry_path.to_string_lossy().to_string(),
            is_hidden,
        });
    }

    entries.sort_by(|a, b| {
        a.name
            .to_lowercase()
            .cmp(&b.name.to_lowercase())
            .then_with(|| a.name.cmp(&b.name))
    });

    Ok(DirectoryListing {
        current_path: resolved.to_string_lossy().to_string(),
        parent_path: resolved.parent().map(|p| p.to_string_lossy().to_string()),
        entries,
        shortcuts: collect_folder_shortcuts(),
    })
}

fn create_folder_sync(parent_path: String, name: String) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed == "."
        || trimmed == ".."
        || trimmed.contains('/')
        || trimmed.contains('\\')
    {
        return Err("Invalid folder name".to_string());
    }

    let parent = PathBuf::from(parent_path.trim());
    if !parent.is_dir() {
        return Err(format!("Parent directory does not exist: {parent_path}"));
    }

    let new_dir = parent.join(trimmed);
    std::fs::create_dir(&new_dir).map_err(|e| format!("Failed to create folder: {e}"))?;
    Ok(new_dir.to_string_lossy().to_string())
}

#[tauri::command]
async fn list_directory(
    path: Option<String>,
    include_hidden: Option<bool>,
) -> Result<DirectoryListing, String> {
    let show_hidden = include_hidden.unwrap_or(false);
    tokio::task::spawn_blocking(move || list_directory_sync(path, show_hidden))
        .await
        .map_err(|e| format!("Directory listing task failed: {e}"))?
}

#[tauri::command]
async fn create_folder(parent_path: String, name: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || create_folder_sync(parent_path, name))
        .await
        .map_err(|e| format!("Create folder task failed: {e}"))?
}

#[tauri::command]
async fn pick_directory(
    app: AppHandle,
    default_path: Option<String>,
) -> Result<Option<String>, String> {
    // Validate directory existence off the main thread so slow/stale mounts never stall UI.
    let valid_dir = tokio::task::spawn_blocking(move || {
        default_path
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty() && std::path::PathBuf::from(s).is_dir())
    })
    .await
    .ok()
    .flatten();

    let (tx, rx) = tokio::sync::oneshot::channel::<Option<String>>();

    #[cfg(target_os = "macos")]
    {
        let _ = (app, tx, rx);
        let script = r#"
on run argv
    set targetPath to item 1 of argv
    activate
    if targetPath is not "" then
        set chosen to choose folder with prompt "Choose Download Folder" default location (POSIX file targetPath)
    else
        set chosen to choose folder with prompt "Choose Download Folder"
    end if
    return POSIX path of chosen
end run
"#;
        let output = tokio::process::Command::new("/usr/bin/osascript")
            .arg("-e")
            .arg(script)
            .arg(valid_dir.unwrap_or_default())
            .output()
            .await
            .map_err(|e| format!("Failed to launch folder picker: {e}"))?;

        if output.status.success() {
            let raw = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let cleaned = if raw.len() > 1 {
                raw.trim_end_matches('/').to_string()
            } else {
                raw
            };
            return Ok(if cleaned.is_empty() {
                None
            } else {
                Some(cleaned)
            });
        }

        let stderr = String::from_utf8_lossy(&output.stderr);
        if stderr.contains("-128") || stderr.contains("User canceled") {
            return Ok(None);
        }
        return Err(format!("Folder picker error: {}", stderr.trim()));
    }

    #[cfg(not(target_os = "macos"))]
    {
        use tauri_plugin_dialog::DialogExt;

        let mut builder = app
            .dialog()
            .file()
            .set_title("Choose Download Folder")
            .set_can_create_directories(true);
        if let Some(dir) = valid_dir {
            builder = builder.set_directory(dir);
        }
        builder.pick_folder(move |folder| {
            let path = folder
                .and_then(|f| f.into_path().ok())
                .map(|p| p.to_string_lossy().into_owned());
            let _ = tx.send(path);
        });
        Ok(rx.await.unwrap_or(None))
    }
}

#[cfg(target_os = "macos")]
fn setup_macos_menu(app: &AppHandle) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};

    let settings_item =
        MenuItem::with_id(app, "app_settings", "Settings…", true, Some("CmdOrCtrl+,"))?;
    let app_menu = Submenu::with_items(
        app,
        "ReelDrop",
        true,
        &[
            &PredefinedMenuItem::about(app, Some("About ReelDrop"), None)?,
            &PredefinedMenuItem::separator(app)?,
            &settings_item,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;

    let edit_menu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;

    let window_menu = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )?;

    let menu = Menu::with_items(app, &[&app_menu, &edit_menu, &window_menu])?;
    app.set_menu(menu)?;

    app.on_menu_event(|app, event| {
        if event.id.as_ref() == "app_settings" {
            tray::show_main_window(app);
            let _ = app.emit("open-settings", ());
        }
    });

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let is_quitting = Arc::new(AtomicBool::new(false));
    let is_quitting_setup = Arc::clone(&is_quitting);
    let is_quitting_run = Arc::clone(&is_quitting);

    let queue_manager = QueueManager::new();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(queue_manager)
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            setup_macos_menu(app.handle())?;

            tray::setup_tray(app.handle(), is_quitting_setup)?;

            let qm = app.state::<QueueManager>();
            qm.start_worker(app.handle().clone());

            Ok(())
        })
        .on_window_event(move |window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                let label = window.label();
                if label == "popover" {
                    api.prevent_close();
                    let _ = window.hide();
                } else if label == "main" && !is_quitting.load(Ordering::SeqCst) {
                    let settings = load_settings(window.app_handle());
                    if settings.close_to_tray {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            }
            WindowEvent::Focused(false) => {
                if window.label() == "popover" && !tray::was_popover_shown_recently() {
                    let _ = window.hide();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            inspect_url,
            preview_command,
            enqueue_download,
            get_queue,
            cancel_download,
            pause_download,
            resume_download,
            retry_download,
            remove_download,
            clear_finished_downloads,
            pause_all_downloads,
            resume_all_downloads,
            get_paused_all,
            get_history,
            clear_history,
            remove_history_item,
            get_settings,
            update_settings,
            get_binary_status,
            update_ytdlp,
            download_ffmpeg,
            open_main_window,
            hide_popover,
            reveal_file,
            open_downloads_folder,
            list_directory,
            create_folder,
            pick_directory,
        ])
        .build(tauri::generate_context!())
        .expect("error while building ReelDrop")
        .run(move |app_handle, event| {
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen {
                has_visible_windows,
                ..
            } = event
            {
                if !has_visible_windows {
                    tray::show_main_window(app_handle);
                } else {
                    tray::show_main_window(app_handle);
                }
            }
            let _ = (&app_handle, &is_quitting_run, &event);
        });
}

#[cfg(test)]
mod dir_tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("reeldrop_{label}_{nanos}"));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn list_directory_filters_files_and_hidden_and_sorts() {
        let root = make_temp_dir("list");
        std::fs::create_dir_all(root.join("zebra")).unwrap();
        std::fs::create_dir_all(root.join("Alpha")).unwrap();
        std::fs::create_dir_all(root.join(".hidden_dir")).unwrap();
        std::fs::write(root.join("video.mp4"), b"test").unwrap();

        let visible = list_directory_sync(Some(root.to_string_lossy().to_string()), false).unwrap();
        let names: Vec<&str> = visible.entries.iter().map(|e| e.name.as_str()).collect();
        assert_eq!(names, vec!["Alpha", "zebra"]);

        let with_hidden =
            list_directory_sync(Some(root.to_string_lossy().to_string()), true).unwrap();
        let hidden_names: Vec<&str> = with_hidden.entries.iter().map(|e| e.name.as_str()).collect();
        assert_eq!(hidden_names, vec![".hidden_dir", "Alpha", "zebra"]);

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn create_folder_creates_child_and_rejects_invalid_names() {
        let root = make_temp_dir("create");
        let created = create_folder_sync(root.to_string_lossy().to_string(), "Clips".to_string())
            .expect("should create valid folder");
        assert!(PathBuf::from(&created).is_dir());

        assert!(create_folder_sync(root.to_string_lossy().to_string(), "".to_string()).is_err());
        assert!(
            create_folder_sync(root.to_string_lossy().to_string(), "bad/name".to_string()).is_err()
        );
        assert!(create_folder_sync(root.to_string_lossy().to_string(), "..".to_string()).is_err());

        let _ = std::fs::remove_dir_all(&root);
    }
}
