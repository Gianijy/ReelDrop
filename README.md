# ReelDrop

A fast, lightweight, cross-platform desktop GUI for [`yt-dlp`](https://github.com/yt-dlp/yt-dlp), built for **macOS (Apple Silicon)** and **Windows**.

ReelDrop lets you download videos, playlists, and audio without touching a terminal, memorizing CLI flags, or installing Python.

---

## Table of Contents

- [Purpose & Features](#purpose--features)
- [How to Install (For End Users)](#how-to-install-for-end-users)
- [How to Use](#how-to-use)
- [How to Clone & Build from Source](#how-to-clone--build-from-source)
- [Underlying Architecture](#underlying-architecture)
- [Troubleshooting](#troubleshooting)

---

## Purpose & Features

[`yt-dlp`](https://github.com/yt-dlp/yt-dlp) is the gold-standard media downloader, but setting up Python, `ffmpeg`, format-selection strings, and container/codec flags is painful—especially when sharing a tool with non-technical friends. **ReelDrop** wraps `yt-dlp` and `ffmpeg` in a native **Tauri v2** desktop app (~17 MB on macOS, no bundled Chromium browser) with sensible defaults out of the box.

### Highlights

- **Zero-CLI Download Workflow:** Paste any video, playlist, or channel URL, preview thumbnails, title, duration, and available tracks (`--dump-single-json`), pick a preset, and download.
- **QuickTime & Cross-Platform Safe Defaults:**
  - **Best Video + Audio (`QuickTime MP4`):** Prioritizes H.264 (`avc1`) video + AAC (`mp4a`) audio merged into `.mp4` so downloads play natively in macOS QuickTime Player, Finder preview, iOS, and Windows.
  - **1080p MP4:** Balanced H.264 HD preset.
  - **Audio Only:** Extracts high-quality `MP3`, `M4A`, or `FLAC`.
  - **Best Raw Quality:** Downloads highest available streams (`bv*+ba/b`, including VP9/AV1 in MKV/WebM).
- **Menu Bar (macOS) & System Tray (Windows) Quick Popover:**
  - Click the tray/menu bar icon to open a compact **Quick Download** popover with one-click clipboard paste, preset selection, live active jobs, and quick folder access.
  - Closing the main window keeps active downloads running in the tray (configurable in **Settings**).
- **Real-Time Multi-Download Queue & History:**
  - Configurable concurrent downloads (default: `3`).
  - Live progress percentage, speed, ETA, file size, and status (`Fetching Info`, `Queued`, `Downloading`, `Merging`, `Completed`, `Paused`, `Canceled`, `Error`).
  - Pause/resume (`--continue`), cancel, retry, and **Reveal in Finder / Explorer**.
- **Advanced Options Drawer & Live Command Preview:**
  - Exact stream format picker (`-f`), subtitles (`--write-subs`, `--embed-subs`, `--sub-langs`), metadata & thumbnail embedding, SponsorBlock removal, chapter splitting, browser cookies (`--cookies-from-browser` for Chrome, Safari, Firefox, Edge, Brave), rate limiting, filename templates, and custom CLI flags.
  - Live read-only **Generated Command Preview** so you can inspect or copy the exact `yt-dlp` command at any time.
- **Built-In Binary Manager (`yt-dlp` + `ffmpeg`):**
  - Automatically detects existing system installs or downloads/updates managed `yt-dlp` and `ffmpeg`/`ffprobe` binaries directly from **Settings → Dependencies & Updates**.

---

## How to Install (For End Users)

If you just want to use **ReelDrop** without building anything:

1. Open the repository's **Releases** page on GitHub (`https://github.com/Gianijy/ReelDrop/releases`).
2. Download the installer for your computer:
   - **macOS (Apple Silicon — M1/M2/M3/M4+):** Download `ReelDrop_<version>_aarch64.dmg`.
   - **Windows (64-bit):** Download `ReelDrop_<version>_x64-setup.exe` (recommended) or `ReelDrop_<version>_x64_en-US.msi`.

### macOS Installation

1. Open the `.dmg` file and drag **ReelDrop** into your **Applications** folder.
2. Launch **ReelDrop** from Applications or Spotlight.
   > **Note (Unsigned App Warning):** If macOS says *"ReelDrop cannot be opened because the developer cannot be verified"*, right-click (or Control-click) **ReelDrop.app** in Applications → click **Open** → click **Open** again (or go to **System Settings → Privacy & Security** and click **Open Anyway**).
3. If `yt-dlp` or `ffmpeg` shows as missing in **Settings → Dependencies & Updates**, click the download/install button inside Settings—no terminal required. (Release builds from CI bundle `yt-dlp`, `ffmpeg`, and `ffprobe` automatically.)

### Windows Installation

1. Double-click `ReelDrop_<version>_x64-setup.exe`.
   > **Note (Windows SmartScreen):** If SmartScreen shows *"Windows protected your PC"*, click **More info** → **Run anyway**.
2. The installer runs for your current Windows user (no administrator password required) and adds **ReelDrop** to the Start Menu and System Tray.
3. Open **Settings → Dependencies & Updates** if you ever want to update `yt-dlp` to the latest release in one click.

---

## How to Use

### 1. Download via the Main Window

1. Copy any supported link (YouTube, Vimeo, Twitch, TikTok, etc.).
2. Click **Paste** (or press `Cmd+V` on macOS / `Ctrl+V` on Windows) — ReelDrop inserts the link and inspects available formats automatically.
3. Choose a **Quick Preset** (*Best Video + Audio*, *1080p MP4*, *Audio Only*, or *Best Raw Quality*).
4. Pick where to save under **Save To Folder → Choose...** and optionally pick a **Filename Template**.
5. *(Optional)* Expand **Advanced Options & Command Preview** for subtitles, SponsorBlock, browser cookies, or specific video/audio stream selection.
6. Click **Start Download** and monitor progress in the **Queue** tab.
7. Completed downloads appear in **History**, where you can reveal the file in Finder/Explorer or re-download.

### 2. Quick Download from the Menu Bar / System Tray

1. Click the **ReelDrop** icon in your macOS Menu Bar (top-right) or Windows System Tray (bottom-right).
2. Click the paste icon to grab a link from your clipboard, pick a preset (**Best MP4**, **Audio MP3**, or **Best Quality**), and click **Download Now**.
3. Right-click the tray icon for quick actions:
   - **Open Full Window**
   - **Quick Paste & Download**
   - **Pause / Resume All**
   - **Open Downloads Folder**
   - **Quit ReelDrop**

### Keyboard Shortcuts

| Action | macOS | Windows |
| --- | --- | --- |
| Paste & inspect URL | `Cmd + V` | `Ctrl + V` |
| Open Settings | `Cmd + ,` | `Ctrl + ,` |
| Dismiss tray popover / dialog | `Esc` | `Esc` |

---

## How to Clone & Build from Source

### Prerequisites

#### Common
- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) **22+** (includes `npm`)
- [Rust toolchain](https://rustup.rs/) (`cargo` & `rustc`, stable)

#### macOS (Apple Silicon)
- Xcode Command Line Tools (`xcode-select --install`)
- Rust via Homebrew or `rustup`:
  ```bash
  brew install rust
  # or: curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  ```
- *(Optional for local dev)* Install `yt-dlp` and `ffmpeg` via Homebrew, or let ReelDrop download them inside **Settings → Dependencies & Updates**:
  ```bash
  brew install yt-dlp ffmpeg
  ```

#### Windows (x64)
- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the **Desktop development with C++** workload (MSVC + Windows SDK)
- [WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (pre-installed on Windows 10/11)
- Rust via [`rustup-init.exe`](https://rustup.rs/) (`x86_64-pc-windows-msvc`)

### 1. Clone the Repository

```bash
git clone https://github.com/Gianijy/ReelDrop.git
cd ReelDrop
```

### 2. Install Frontend Dependencies

```bash
npm install
```

### 3. Run in Development Mode

Starts both the Vite dev server (`http://localhost:1420`) and the native Tauri desktop shell:

```bash
npm run tauri dev
```

### 4. Run Tests & Type Checks

```bash
# TypeScript typecheck, Vitest unit tests, and Vite production build
npx tsc --noEmit && npm test && npm run build

# Rust compiler check and backend unit tests
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
```

### 5. Build a Production Installer

```bash
# macOS Apple Silicon (.app and .dmg)
npm run tauri build -- --target aarch64-apple-darwin

# Windows x64 (NSIS .exe and WiX .msi)
npm run tauri build -- --target x86_64-pc-windows-msvc
```

Built installers are output under `src-tauri/target/<target>/release/bundle/`.

> **CI / Automated Releases:** Pushing a `v*` tag (or running the **CI & Cross-Platform Release** workflow manually in GitHub Actions via `.github/workflows/release.yml`) automatically downloads the latest `yt-dlp` and `ffmpeg`/`ffprobe` into `src-tauri/resources/bin/` and produces draft GitHub Release bundles for both `aarch64-apple-darwin` and `x86_64-pc-windows-msvc`.

---

## Underlying Architecture

ReelDrop uses a **Tauri v2** split architecture: a lightweight React UI rendered in the OS native WebView (`WKWebView` on macOS, `WebView2` on Windows) communicating over typed Tauri IPC commands and events with an asynchronous Rust backend (`Tokio`).

```text
┌────────────────────────────────────────────────────────────────────────┐
│ Frontend (React 19 + TypeScript + Tailwind CSS v4 + Radix UI)         │
│                                                                        │
│  MainApp.tsx (Dock/Taskbar Window)     PopoverApp.tsx (Tray Popover)   │
│    ├── Download (UrlInput, Preview, SimpleControls, AdvancedDrawer)    │
│    ├── Queue & History views                                           │
│    ├── Settings & Dependency Updater                                   │
│    └── FolderPickerDialog (instant macOS folder browser)               │
│                          │                                             │
│                          ▼  src/lib/tauri.ts (invoke / listen)         │
├────────────────────────────────────────────────────────────────────────┤
│ Backend (Rust + Tauri v2 + Tokio) — src-tauri/src/                     │
│                                                                        │
│  lib.rs          Tauri IPC commands, window lifecycle, macOS app menu  │
│  tray.rs         Tray icon, popover positioning, tray context menu     │
│  queue.rs        Concurrent Tokio download worker, cancel/pause, state │
│  binaries.rs     Hybrid binary resolver + GitHub/Evermeet downloader   │
│  settings.rs     JSON persistence for settings.json & history.json     │
│  ytdlp/                                                                │
│    ├── args.rs   Builds safe CLI arg arrays & QuickTime-safe presets   │
│    ├── parser.rs Parses --dump-single-json & structured progress lines │
│    └── runner.rs Spawns yt-dlp directly (no shell, CREATE_NO_WINDOW)   │
└────────────────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

1. **No Shell Execution:** `ytdlp/runner.rs` executes `yt-dlp` directly via `tokio::process::Command` with explicit argument vectors (never `sh -c` or `cmd /C`), sets `PYTHONUNBUFFERED=1`, and applies `CREATE_NO_WINDOW` (`0x08000000`) on Windows so console windows never flash.
2. **Real-Time Progress Streaming:** Downloads run with `--newline --no-quiet --progress --progress-delta 0.2` and custom `--progress-template` tags (`REELDROP_PROG|...`, `REELDROP_PP|...`, `REELDROP_FINAL|...`). Rust streams `stdout` and `stderr` asynchronously line-by-line and emits throttled `queue-updated` events to both the main window and tray popover.
3. **Hybrid Binary Resolution (`binaries.rs`):** Binaries (`yt-dlp`, `ffmpeg`, `ffprobe`) are resolved in priority order:
   1. **Managed:** App-data `bin/` directory (downloaded/updated inside ReelDrop)
   2. **Bundled:** Packaged Tauri resource binaries (`resources/bin/`, populated by release CI)
   3. **System:** `PATH` and well-known macOS (`/opt/homebrew/bin`, `/usr/local/bin`, `~/.local/bin`) or Windows (`WinGet`, `Scoop`, `Chocolatey`) locations
4. **Fast Folder Selection on macOS (`FolderPickerDialog.tsx`):** On macOS systems with iCloud Drive FileProvider stalls, the native `NSOpenPanel` XPC service (`openAndSavePanelService`) can take 30–40 seconds to open. ReelDrop avoids this by rendering an instant in-app Apple-styled folder picker on macOS backed by `tokio::task::spawn_blocking` (`list_directory` / `create_folder`), with an optional **System Picker…** fallback, while Windows uses the native OS folder dialog (`pick_directory`).
5. **Local Data & Persistence (`settings.rs`):** Settings (`settings.json`), download history (`history.json`), and managed binaries (`bin/`) are stored in the platform's standard app-data directory:
   - **macOS:** `~/Library/Application Support/com.reeldrop.app/`
   - **Windows:** `%APPDATA%\com.reeldrop.app\`

---

## Troubleshooting

- **Downloads fail with `yt-dlp binary not found` or audio/video fail to merge:**
  Open **Settings → Dependencies & Updates**, click **Re-scan**, or click **Install yt-dlp** / **Update yt-dlp** and **Install ffmpeg** / **Reinstall ffmpeg**.
- **Downloaded MP4 has no video in macOS QuickTime Player:**
  Use the **Best Video + Audio** or **1080p MP4** presets (these specifically select H.264 + AAC inside MP4 for QuickTime/AVFoundation compatibility, whereas **Best Raw Quality** may pick VP9/AV1).
- **Site requires login or age verification:**
  Open **Advanced Options → Browser Cookies (`--cookies-from-browser`)** and select a browser you are signed into.

---

## License & Upstream Attribution

ReelDrop is built as a desktop frontend around [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) and [`FFmpeg`](https://ffmpeg.org/).
