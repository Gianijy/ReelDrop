# Spec: yt-dlp Desktop GUI — V1

## Assumptions & Observed Host Environment

- **Repository State:** `/Users/gian/Developer/Dev Projects/yt-dlp-gui` is an initialized Git repository on `main` with no commits yet.
- **Host Environment (Observed):**
  - OS: macOS `27.2.1` (`arm64` / Apple Silicon)
  - Node.js: `v22.14.0`, npm: `11.6.2`, pnpm installed
  - Xcode: `/Applications/Xcode.app/Contents/Developer`
  - Media/CLI tools: `yt-dlp 2026.10.26`, `ffmpeg 9.1`, `ffprobe`
- **Missing Prerequisite:** Rust (`rustup`/`cargo`/`rustc`) — *Resolved:* Approved to install via Homebrew (`brew install rust`) for `aarch64-apple-darwin`.
- **Confirmed Decisions:**
  1. **App Identity:** **ReelDrop** (`com.reeldrop.app`).
  2. **Binary Strategy:** Hybrid Managed Binaries (`app_data_dir/bin/`) + Bundled Sidecars in CI release artifacts + System `PATH` & well-known path fallback, so end users (including Windows friends) never need Python or a terminal.
  3. **Distribution:** Unsigned local/CI `.app`/`.dmg` and Windows `.exe`/`.msi` builds by default, with optional signing hooks in CI.

---

## Objective

Build a fast, memory-light, cross-platform desktop GUI for [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) using **Tauri v2 + React/TypeScript** that targets **macOS Apple Silicon (`aarch64-apple-darwin`)** and **Windows (`x86_64-pc-windows-msvc`)**. End users—especially non-technical Windows users—can paste any supported URL, inspect metadata, pick a preset or fine-tune advanced options, and manage concurrent downloads with zero CLI or Python setup.

### Core Capabilities (V1)

1. **Cross-Platform Desktop Shell: macOS Dock + Menu Bar & Windows System Tray**
   - **`main` Window (Dock / Taskbar):** Full desktop window with native window chrome, persistent settings/history, and sidebar navigation (*Download*, *Queue*, *History*, *Settings*).
   - **`popover` Quick Download Window:** Compact (`360×440`), frameless, always-on-top, skips taskbar, hides on blur; toggled by clicking the macOS Menu Bar monochrome template icon (`iconAsTemplate: true`) or Windows System Tray icon. Supports one-click clipboard paste, quick preset selection (*Best Video MP4*, *Audio MP3/M4A*, *Best Quality*), and immediate download without opening the main window.
   - **Tray Context Menu:** *Open Full Window*, *Quick Paste & Download*, *Pause/Resume All*, *Open Downloads Folder*, and *Quit*.
   - **Window Lifecycle:** Closing `main` (`CloseRequested`) minimizes/hides to the Menu Bar / System Tray while keeping active downloads running; clicking the macOS Dock icon (`RunEvent::Reopen`) restores `main`. Standard macOS App/Edit/Window menus ensure `Cmd+V` and `Cmd+,` work natively.

2. **Core `yt-dlp` Features & Command Abstraction (Zero-CLI UX)**
   - **URL Inspection & Metadata Preview:** Asynchronous `yt-dlp --dump-single-json --no-warnings <url>` for single videos, playlists, or channels, displaying thumbnail, title, channel/uploader, duration, available video resolutions/codecs, audio tracks, and subtitle languages.
   - **Simple Mode (Default):**
     - One-click presets: *Best Video + Audio (MP4)*, *1080p MP4*, *Audio Only (MP3 / M4A / FLAC)*, and *Best Available Raw*.
     - Output folder picker (defaulting to the OS Downloads directory).
     - Filename template selector (`%(title)s.%(ext)s`, `%(uploader)s - %(title)s.%(ext)s`, `%(playlist_index)s - %(title)s.%(ext)s`, or custom).
   - **Advanced Mode (Collapsible Drawer/Tab):**
     - Format/quality selector (`-f` parsed from `--dump-single-json` formats).
     - Subtitles (`--write-subs`, `--sub-langs`, `--embed-subs`).
     - Metadata & thumbnail embedding (`--embed-metadata`, `--embed-thumbnail`).
     - SponsorBlock integration (`--sponsorblock-remove`).
     - Chapter splitting (`--split-chapters`).
     - Browser cookie import (`--cookies-from-browser` for Chrome, Safari, Firefox, Edge).
     - Rate limiting (`-r` / `--limit-rate`).
     - Optional raw custom flags (`--postprocessor-args` / extra args).
     - Live read-only **Generated Command Preview** showing the exact `yt-dlp` invocation.
   - **Download Queue & Real-Time Progress:**
     - Configurable concurrent downloads (default `3`).
     - Structured progress parsing via `--newline --progress-template` showing percentage, download speed, ETA, and file size.
     - Status badges: *Fetching Info*, *Queued*, *Downloading*, *Merging with FFmpeg*, *Completed*, *Paused*, *Canceled*, *Error*.
     - Controls: pause/resume (`-c`), cancel, retry, and *Reveal in Finder / Explorer*.

3. **Zero-Friction Binary & Dependency Management (`yt-dlp` + `ffmpeg`)**
   - **Resolution Order:**
     1. Managed app-data binary folder (`app_data_dir/bin/`)
     2. Bundled Tauri sidecar/resource (when packaged)
     3. System `PATH` and well-known macOS/Windows install locations
   - Passes explicit `--ffmpeg-location` to `yt-dlp` whenever resolved outside default `PATH` so stream merging works out of the box.
   - **Settings -> Dependencies:** Displays `yt-dlp` and `ffmpeg`/`ffprobe` installation status, resolved paths, and versions; supports one-click `yt-dlp` updates (`yt-dlp -U` or latest GitHub release binary fetch) and one-click download of missing binaries.

4. **Apple-Caliber Craft & Cross-Platform UI Polish**
   - Grounded in Apple HIG ([The Menu Bar](https://developer.apple.com/design/human-interface-guidelines/the-menu-bar), [Popovers](https://developer.apple.com/design/human-interface-guidelines/popovers), and HIG Color/Typography/Layout/Materials tokens):
     - Adaptive semantic color tokens (`systemBlue` `#0088FF`/`#0091FF`, `systemGreen` `#34C759`/`#30D158`, `systemRed` `#FF383C`/`#FF4245`, `systemOrange` `#FF8D28`/`#FF9230`, and Apple's neutral gray ramp) supporting Light, Dark, and System themes.
     - macOS typography hierarchy (`13px` body, size-specific tracking, tight display leading) and `tabular-nums` on all percentages, speeds, ETAs, and file sizes.
     - Translucent sidebar/popover materials (`backdrop-filter`) with `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast: more` fallbacks.
   - Keyboard shortcuts: `Cmd/Ctrl+V` to auto-focus/inspect URL, `Cmd/Ctrl+,` for Settings, `Escape` to dismiss popovers/modals.
   - WCAG 2.1 AA accessible Radix/shadcn primitives with meaningful empty, loading, and error states.

5. **Packaging & Cross-Platform CI**
   - `src-tauri/tauri.conf.json` configured for macOS `aarch64-apple-darwin` (`.app`, `.dmg`) and Windows `x86_64-pc-windows-msvc` (NSIS `.exe`, WiX `.msi`).
   - `.github/workflows/release.yml` building both `macos-latest` and `windows-latest` targets cleanly.

---

## Tech Stack

- **Desktop Shell & Backend:** Tauri v2 (`tauri` 2.x with `tray-icon`, `image-png`), Rust (`tokio`, `serde`, `serde_json`, `reqwest`, `uuid`, `dirs`), Tauri plugins (`tauri-plugin-dialog`, `tauri-plugin-opener`, `tauri-plugin-clipboard-manager`, `tauri-plugin-store` or JSON persistence in `app_data_dir`).
- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind CSS v4, Radix UI / shadcn primitives, `lucide-react`.
- **Testing:** `cargo test` (Rust backend), Vitest + Testing Library (frontend).

---

## Commands

```bash
# Install frontend dependencies
npm install

# Run Vite frontend dev server only
npm run dev

# Run full Tauri desktop app in development mode
npm run tauri dev

# TypeScript type-check
npx tsc --noEmit

# Frontend production build
npm run build

# Frontend unit tests
npm test

# Rust compilation check & unit tests
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml

# Build macOS Apple Silicon .app and .dmg
npm run tauri build -- --target aarch64-apple-darwin
```

---

## Project Structure

```text
SPEC.md                         → Living V1 specification
tasks/                          → Implementation plan and task checklist (created after spec approval)
package.json                    → Frontend scripts and dependencies
vite.config.ts                  → Vite + Vitest configuration
src/
  components/
    ui/                         → Accessible Radix/shadcn primitives
    download/                   → URL inspector, Simple presets, Advanced drawer, Command preview
    queue/                      → Active queue, progress rows, history items
    popover/                    → Compact Menu Bar / System Tray Quick Download UI
    settings/                   → Preferences & Dependencies/Updates panel
  hooks/                        → Tauri event/command hooks & keyboard shortcuts
  lib/                          → Format sorting, command preview builder, theme/tokens helpers
  types/                        → Shared TypeScript contracts matching Rust IPC structs
  styles/                       → Semantic HIG tokens, typography, reduced-motion/transparency rules
src-tauri/
  Cargo.toml                    → Rust dependencies and Tauri v2 features
  tauri.conf.json               → Window configs (main + popover), bundle targets (.app/.dmg, .exe/.msi)
  capabilities/                 → Tauri v2 permission capabilities
  icons/                        → App icons + monochrome macOS template tray icon
  src/
    main.rs                     → Entrypoint
    lib.rs                      → Tauri builder, RunEvent::Reopen, CloseRequested, IPC commands
    tray.rs                     → Menu Bar / System Tray setup, popover positioning, context menu
    ytdlp/
      args.rs                   → Pure argument builder (presets + advanced flags + --ffmpeg-location)
      parser.rs                 → --progress-template & FFmpeg merger stdout/stderr parser
      runner.rs                 → Async tokio::process::Command runner (no shell, CREATE_NO_WINDOW on Windows)
    queue.rs                    → Concurrent download queue manager (pause/resume/cancel/retry)
    binaries.rs                 → Binary resolution, version detection, one-click download/update
    settings.rs                 → Persistent settings & history in app_data_dir
.github/
  workflows/
    release.yml                 → Cross-platform macOS (arm64) + Windows (x64) release workflow
```

---

## Code Style

### Rust Backend (Direct Process Spawning, No Shell, Pure Arg Builder)

```rust
pub fn build_download_args(req: &DownloadRequest, ffmpeg_dir: Option<&Path>) -> Vec<String> {
    let mut args = vec![
        "--newline".to_string(),
        "--no-warnings".to_string(),
        "--progress-template".to_string(),
        PROGRESS_TEMPLATE.to_string(),
        "-P".to_string(),
        req.output_dir.to_string_lossy().into_owned(),
        "-o".to_string(),
        req.filename_template.clone(),
    ];

    if let Some(dir) = ffmpeg_dir {
        args.push("--ffmpeg-location".to_string());
        args.push(dir.to_string_lossy().into_owned());
    }

    // Preset and advanced flags appended as discrete array elements (never shell-joined).
    args.push(req.url.clone());
    args
}
```

### React / TypeScript Frontend (Semantic Tokens, `tabular-nums`, Focused Components)

```tsx
export function DownloadMetrics({
  percent,
  speed,
  eta,
}: {
  percent: number;
  speed: string;
  eta: string;
}) {
  return (
    <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
      <span className="font-medium text-[var(--text-primary)]">{percent.toFixed(1)}%</span>
      <span>{speed}</span>
      <span>ETA {eta}</span>
    </div>
  );
}
```

- **Conventions:**
  - Never invoke `sh -c` or `cmd /c`; always pass argument vectors directly to `tokio::process::Command`.
  - Never hardcode OS-specific paths (`/Users/...` or `C:\...`); resolve via Tauri `path()` / `dirs`.
  - Keep React components focused and under ~200 lines; use semantic CSS variables rather than raw hex values inside components.

---

## Testing Strategy

- **Rust Unit Tests (`cargo test`):**
  - `ytdlp::args`: verify every preset, advanced option (subtitles, metadata, SponsorBlock, chapters, cookies, rate limit), and `--ffmpeg-location` produces expected argument vectors.
  - `ytdlp::parser`: verify `--progress-template` lines, FFmpeg merger status lines, destination path extraction, and error extraction.
  - `binaries` & `queue`: verify binary resolution priority order and queue state transitions (queued -> downloading -> merging -> completed / paused / canceled / error).
- **Frontend Unit Tests (`npm test`):**
  - Format filtering/sorting from `--dump-single-json` payloads, preset mapping, command preview rendering, and accessible states (empty/loading/error).
- **End-to-End Verification (macOS Apple Silicon):**
  - Launch built/dev macOS app, verify Dock launch & `RunEvent::Reopen` after closing `main`, verify Menu Bar icon toggles `popover`, paste a valid `yt-dlp` URL to confirm metadata preview + live download progress + completion + *Reveal in Finder*, and verify `.app`/`.dmg` bundle creation.

---

## Boundaries

- **Always:**
  - Spawn `yt-dlp` and `ffmpeg` directly with discrete argument arrays (never through a shell).
  - Apply `CREATE_NO_WINDOW` (`0x08000000`) on Windows child processes so no console windows flash.
  - Run `npx tsc --noEmit`, `npm run build`, `cargo check`, `cargo test`, and `npm run tauri build -- --target aarch64-apple-darwin` before claiming completion.
- **Ask first:**
  - Installing system toolchains (`rustup` / Rust).
  - Committing large binary executables into Git.
  - Changing app bundle identifiers or adding code-signing certificates.
  - Publishing or pushing release tags.
- **Never:**
  - Require end users to run terminal commands or configure Python for basic downloads.
  - Hardcode macOS-only paths or shell-specific syntax in backend code.
  - Commit user cookies, credentials, or secrets.
  - Skip verification checks or report unverified passes.

---

## Success Criteria

- [ ] `npx tsc --noEmit` and `npm run build` exit `0` with zero errors.
- [ ] `cargo check` and `cargo test` in `src-tauri/` exit `0` with all tests passing.
- [ ] `npm run tauri build -- --target aarch64-apple-darwin` produces `.app` and `.dmg` bundles.
- [ ] macOS Dock icon launches the `main` window and re-opens it after closing (`CloseRequested` hides to tray, `RunEvent::Reopen` restores).
- [ ] macOS Menu Bar template icon toggles the Quick Download `popover` with working clipboard paste, preset selection, and tray context menu actions.
- [ ] Pasting a valid URL fetches metadata via `--dump-single-json`, displays formats/details, and completes a real download with live progress updates and *Reveal in Finder*.
- [ ] `src-tauri/tauri.conf.json` and `.github/workflows/release.yml` cleanly define Windows `x86_64-pc-windows-msvc` (`.exe`/`.msi`) and macOS `aarch64-apple-darwin` (`.app`/`.dmg`) build targets.

---

## Out of Scope (Deferred to V2)

- **Browser Extension / Native Messaging Host:** Deferred to keep V1 self-contained without browser store packaging.
- **Scheduled Channel Subscriptions / RSS Auto-Download:** Deferred to focus V1 on interactive URL/playlist downloads and queue management.
- **Built-in Media Player / Video Trimmer:** Users open completed downloads directly in their OS player via *Reveal in Finder / Explorer*.
- **Paid Apple Developer Notarization & Windows Authenticode Signing:** CI workflow supports optional signing secrets, but V1 ships unsigned local/CI artifacts by default.

---

## Resolved Decisions

1. **Toolchain Installation:** Approved — install Rust via Homebrew (`brew install rust`).
2. **Binary Bundling Strategy:** Approved — Hybrid Managed Binaries (`app_data_dir/bin/`) + CI sidecars + System `PATH` fallback.
3. **App Name & Bundle ID:** Approved — **ReelDrop** (`com.reeldrop.app`).
