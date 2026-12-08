use crate::queue::QueueManager;
use crate::settings::load_settings;
use crate::ytdlp::args::{AudioFormat, DownloadPreset, DownloadRequest};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, Rect, WebviewWindow};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_opener::OpenerExt;

static LAST_POPOVER_SHOW_MS: AtomicU64 = AtomicU64::new(0);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn was_popover_shown_recently() -> bool {
    let last = LAST_POPOVER_SHOW_MS.load(Ordering::SeqCst);
    now_ms().saturating_sub(last) < 250
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

pub fn hide_popover_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("popover") {
        let _ = win.hide();
    }
}

fn position_popover_near_tray(popover: &WebviewWindow, rect: Rect) {
    let Ok(win_size) = popover.outer_size() else {
        return;
    };
    let scale = popover.scale_factor().unwrap_or(1.0);
    let (tray_x, tray_y) = match rect.position {
        tauri::Position::Physical(p) => (p.x, p.y),
        tauri::Position::Logical(p) => ((p.x * scale) as i32, (p.y * scale) as i32),
    };
    let (tray_w, tray_h) = match rect.size {
        tauri::Size::Physical(s) => (s.width as i32, s.height as i32),
        tauri::Size::Logical(s) => ((s.width * scale) as i32, (s.height * scale) as i32),
    };

    let pop_w = win_size.width as i32;
    let pop_h = win_size.height as i32;

    let mut target_x = tray_x + (tray_w / 2) - (pop_w / 2);
    let mut target_y = if cfg!(target_os = "macos") {
        tray_y + tray_h + 6
    } else {
        tray_y - pop_h - 6
    };

    if let Ok(Some(monitor)) = popover.current_monitor() {
        let mon_pos = monitor.position();
        let mon_size = monitor.size();
        let margin = (8.0 * scale) as i32;
        let min_x = mon_pos.x + margin;
        let max_x = mon_pos.x + mon_size.width as i32 - pop_w - margin;
        let min_y = mon_pos.y + margin;
        let max_y = mon_pos.y + mon_size.height as i32 - pop_h - margin;

        target_x = target_x.clamp(min_x, max_x.max(min_x));
        target_y = target_y.clamp(min_y, max_y.max(min_y));
    }

    let _ = popover.set_position(PhysicalPosition::new(target_x, target_y));
}

pub fn toggle_popover(app: &AppHandle, tray_rect: Option<Rect>) {
    let Some(popover) = app.get_webview_window("popover") else {
        return;
    };
    let visible = popover.is_visible().unwrap_or(false);
    if visible {
        let _ = popover.hide();
    } else {
        if let Some(rect) = tray_rect {
            position_popover_near_tray(&popover, rect);
        }
        LAST_POPOVER_SHOW_MS.store(now_ms(), Ordering::SeqCst);
        let _ = popover.show();
        let _ = popover.set_focus();
        let _ = popover.emit("popover-opened", ());
    }
}

pub fn setup_tray(app: &AppHandle, is_quitting: std::sync::Arc<AtomicBool>) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open_main", "Open Full Window", true, None::<&str>)?;
    let quick_paste_item = MenuItem::with_id(
        app,
        "quick_paste",
        "Quick Paste & Download",
        true,
        None::<&str>,
    )?;
    let pause_resume_item = MenuItem::with_id(
        app,
        "pause_resume_all",
        "Pause / Resume All",
        true,
        None::<&str>,
    )?;
    let open_downloads_item = MenuItem::with_id(
        app,
        "open_downloads",
        "Open Downloads Folder",
        true,
        None::<&str>,
    )?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit ReelDrop", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &open_item,
            &quick_paste_item,
            &pause_resume_item,
            &open_downloads_item,
            &sep,
            &quit_item,
        ],
    )?;

    #[cfg(target_os = "macos")]
    let builder = TrayIconBuilder::with_id("main-tray")
        .icon_templated(Image::from_bytes(include_bytes!("../icons/tray-template.png"))?)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("ReelDrop — Quick Download");

    #[cfg(not(target_os = "macos"))]
    let builder = TrayIconBuilder::with_id("main-tray")
        .icon(Image::from_bytes(include_bytes!("../icons/tray-color.png"))?)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("ReelDrop — Quick Download");

    builder
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "open_main" => show_main_window(app),
            "quick_paste" => {
                let app_handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    let clip = app_handle
                        .clipboard()
                        .read_text()
                        .unwrap_or_default()
                        .trim()
                        .to_string();
                    if clip.starts_with("http://") || clip.starts_with("https://") {
                        let settings = load_settings(&app_handle);
                        let preset = match settings.default_preset.as_str() {
                            "mp4_1080p" => DownloadPreset::Mp41080p,
                            "audio_only" => DownloadPreset::AudioOnly,
                            "best_raw" => DownloadPreset::BestRaw,
                            _ => DownloadPreset::BestMp4,
                        };
                        let audio_format = match settings.default_audio_format.as_str() {
                            "m4a" => AudioFormat::M4a,
                            "flac" => AudioFormat::Flac,
                            _ => AudioFormat::Mp3,
                        };
                        let req = DownloadRequest {
                            url: clip,
                            title: None,
                            uploader: None,
                            thumbnail: None,
                            preset,
                            audio_format,
                            output_dir: settings.download_dir,
                            filename_template: settings.default_filename_template,
                            custom_format_id: None,
                            write_subs: false,
                            embed_subs: false,
                            sub_langs: None,
                            embed_metadata: false,
                            embed_thumbnail: false,
                            sponsorblock_remove: vec![],
                            split_chapters: false,
                            cookies_from_browser: None,
                            limit_rate: None,
                            extra_args: None,
                        };
                        let queue = app_handle.state::<QueueManager>();
                        queue.enqueue(&app_handle, req).await;
                    } else {
                        toggle_popover(&app_handle, None);
                    }
                });
            }
            "pause_resume_all" => {
                let app_handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    let queue = app_handle.state::<QueueManager>();
                    if queue.is_paused_all() {
                        let _ = queue.resume_all(&app_handle).await;
                    } else {
                        let _ = queue.pause_all(&app_handle).await;
                    }
                });
            }
            "open_downloads" => {
                let settings = load_settings(app);
                let _ = app.opener().open_path(settings.download_dir, None::<&str>);
            }
            "quit" => {
                is_quitting.store(true, Ordering::SeqCst);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                rect,
                ..
            } = event
            {
                toggle_popover(tray.app_handle(), Some(rect));
            }
        })
        .build(app)?;

    Ok(())
}
