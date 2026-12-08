# Implementation Plan: ReelDrop (`com.reeldrop.app`)

## Architecture Overview

- **Shell & Backend:** Tauri v2 (`src-tauri/`) with Rust `tokio` async process management, `tray-icon` (monochrome template icon on macOS, color icon on Windows), `main` Dock/Taskbar window, and `popover` Quick Download window.
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Radix UI primitives adhering to Apple HIG tokens and `/apple-design` principles.
- **Binary Management:** Hybrid resolution order: `app_data_dir/bin/` -> bundled `resources/bin/` -> system `PATH` & well-known macOS/Windows install directories. One-click update/download for `yt-dlp` and `ffmpeg`/`ffprobe`.
- **Cross-Platform Packaging:** macOS Apple Silicon (`aarch64-apple-darwin` `.app` / `.dmg`) + Windows (`x86_64-pc-windows-msvc` NSIS `.exe` / WiX `.msi`) via `.github/workflows/release.yml`.

## Vertical Slices & Build Order

1. **Slice 1 — Environment & Scaffold:** Install Rust via Homebrew, scaffold `package.json`, `tsconfig.json`, `vite.config.ts`, `src-tauri/` config, capabilities, and generate app + tray icons.
2. **Slice 2 — Core `yt-dlp` Engine (Backend):** `settings.rs`, `binaries.rs`, `ytdlp/args.rs`, `ytdlp/parser.rs`, `ytdlp/runner.rs`, `queue.rs`, `tray.rs`, `lib.rs` with Rust unit tests.
3. **Slice 3 — Apple HIG Frontend & Popover:** Semantic tokens, accessible UI primitives, Main Window (Download, Queue, History, Settings), Menu Bar Popover, and Vitest unit tests.
4. **Slice 4 — CI & Release Packaging:** `.github/workflows/release.yml` for macOS arm64 + Windows x64.
5. **Slice 5 — Verification:** `tsc`, `vitest`, `vite build`, `cargo check`, `cargo test`, `tauri build -- --target aarch64-apple-darwin`, live `yt-dlp` verification, and launching `ReelDrop.app`.
