# ReelDrop

Download videos, playlists, or audio on **Windows x64** and **Apple Silicon Macs**. Paste a link, choose a format, and follow the download in the queue. ReelDrop uses [yt-dlp](https://github.com/yt-dlp/yt-dlp) to fetch media and [FFmpeg](https://ffmpeg.org/) to merge video, audio, and subtitles.

**[Find an installer on GitHub Releases](https://github.com/Gianijy/ReelDrop/releases)** · [Windows setup](#install-on-windows) · [Mac setup](#install-on-macos) · [First download](#your-first-download) · [Troubleshooting](#troubleshooting) · [Build from source](#build-from-source)

## Install on Windows

For a Windows 10 or 11 PC with an Intel or AMD 64-bit processor, choose the **x64 setup file**. To check your PC, open **Settings → System → About → System type**.

1. Open [ReelDrop Releases](https://github.com/Gianijy/ReelDrop/releases) and expand **Assets** under the newest published release.
2. Download **one** of the following files. The version number in the filename will vary.

   | File ending | When to choose it |
   | --- | --- |
   | **`_x64-setup.exe`** | Recommended for a personal PC. Installs for your Windows account. |
   | `.msi` | Use this if your organization requires a Windows Installer package. |
   | `.dmg` | For Apple Silicon Macs only. |

3. Open **File Explorer → Downloads**, double-click the installer, and follow the setup prompts. If Windows shows a security warning, check the download source and publisher before proceeding. On a managed PC, ask your administrator.
4. Open **Start**, search for **ReelDrop**, and launch it. Follow the [first-run check](#first-run-check).

> **No installer listed?** GitHub’s **Code → Download ZIP** and **Source code** archives contain project files. If Releases is empty or the Windows asset is missing, ask the maintainer for the installer or [build it on Windows](#build-from-source). A push to the main branch alone does not publish an installer.

## Install on macOS

1. In [Releases](https://github.com/Gianijy/ReelDrop/releases), download the **`_aarch64.dmg`** asset for an Apple Silicon Mac.
2. Open the disk image and drag **ReelDrop** into **Applications**.
3. Eject the disk image and launch **ReelDrop** from Applications. If macOS blocks it, verify the source before following [Apple’s guidance for opening apps](https://support.apple.com/en-us/102445).

## First-run check

Open **Settings → Dependencies & Updates** and click **Re-scan**. Release builds are configured to include yt-dlp, FFmpeg, and FFprobe. The installer route needs no Python, Node.js, or Rust setup.

- **Engine Ready** means ReelDrop found yt-dlp and FFmpeg. You can start downloading.
- If a tool is missing, use its install button, wait for the download to finish, then click **Re-scan**. The app can also use existing system installations.
- Set **Default Download Folder → Browse…** to a folder you can write to, such as **Downloads**. You can change the destination for an individual download later.

## Your first download

1. Copy a link to a single video you have permission to download. A playlist or channel link may queue many videos.
2. In **Download**, click **Paste** to load the link and inspect it. If you typed the URL or pasted into the text box, click **Inspect**.
3. Check the title and choose **Best Video + Audio** for a first try. See [presets](#choose-a-preset) for alternatives.
4. Check **Save To Folder**. Click **Choose…** to change it. Windows opens its folder dialog. On Mac, double-click a folder to enter it, then click **Select Folder**.
5. Click **Start Download**. In **Queue**, wait for **Completed**. Merging audio and video can take a moment after the transfer reaches 100%.
6. Click **Reveal** in **History** to locate the file in File Explorer or Finder. Double-click the file to play it.

### Choose a preset

| Preset | Good for |
| --- | --- |
| **Best Video + Audio** | Everyday playback. Prefers an MP4 with H.264 video and AAC audio when available. |
| **1080p MP4** | HD playback when you prefer a smaller file. The preset prioritizes streams up to 1080p. |
| **Audio Only** | Music or spoken audio. Choose MP3, M4A, or FLAC. |
| **Best Raw Quality** | Highest available quality. Some players need additional codecs for AV1 or VP9. |

### Add subtitles

Open **Advanced Options & Command Preview** before starting the download.

- Enable **Embed Subtitles** for a selectable track inside a supported video file. Enable **Download Subtitles** to keep a separate caption file as well.
- Leave **Subtitle languages** blank to pick one track, preferring English. ReelDrop requests both published and automatic captions. Enter `en,ja` for English and Japanese if available.
- After downloading, choose a subtitle track in your player. In QuickTime Player, use **View → Subtitles**. If the queue says **No matching subtitles**, the source did not offer a matching track for at least one item.

The same panel lets you choose a specific stream, limit the download rate, embed metadata or a thumbnail, split chapters, and remove selected SponsorBlock segments. Leave **Extra CLI Flags** blank unless you understand the options. Only use flags you trust.

### Manage downloads

- **Queue** lets you pause, resume, cancel, or retry. **History → Download again** brings the link back to the Download tab. Check your current settings before starting again.
- **Settings** controls the default folder, filename template, preset, theme, and number of simultaneous downloads. Try **Uploader - Title** if different channels publish videos with the same title.
- **Quick Download** opens when you click the ReelDrop icon near the Windows clock or in the Mac menu bar. On Windows, check the hidden icons arrow. Paste a link, choose a preset, and click **Download Now**.
- If **Keep running in Menu Bar / System Tray when closed** is enabled, closing the window leaves ReelDrop running. Right-click the icon for **Open Full Window**, **Pause / Resume All**, **Open Downloads Folder**, or **Quit ReelDrop**.

| Shortcut | Windows | macOS |
| --- | --- | --- |
| Paste and inspect outside a text field | `Ctrl+V` | `Cmd+V` |
| Download, Queue, History, Settings | `Ctrl+1` through `Ctrl+4` | `Cmd+1` through `Cmd+4` |
| Settings | `Ctrl+,` | `Cmd+,` |

## Troubleshooting

### Windows opens a blank window or reports a missing WebView2 runtime

Close ReelDrop from the tray. Install the **Evergreen Bootstrapper** from [Microsoft’s WebView2 Runtime page](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) and reopen ReelDrop.

### YouTube asks me to sign in

Open the video in your browser and complete any verification. In **Queue**, select that browser on the failed item and click **Retry with cookies**. This lets yt-dlp read cookies from that browser for one attempt. The ordinary retry icon uses the job’s original settings.

For a new download, **Advanced Options → Browser Cookies** applies to inspection and download. Switch it back to **None** afterward. Never send anyone your cookies or paste them into a bug report. A site can still deny access.

### Downloads stop with HTTP 403 or formats are missing

1. In **Settings → Dependencies & Updates**, click **Update yt-dlp**. Inspect the link again.
2. For YouTube, check the [yt-dlp JavaScript runtime guide](https://github.com/yt-dlp/yt-dlp/wiki/EJS). If needed, [install Deno](https://docs.deno.com/runtime/getting_started/installation/) and fully quit and reopen ReelDrop. On Windows, yt-dlp looks for Deno on the system path. On macOS, ReelDrop also checks Homebrew’s usual locations.
3. If the site reports **HTTP 429**, wait before retrying. Leave subtitle languages blank to avoid requesting every regional variant.

### Audio, video, or subtitles are missing

Check that FFmpeg is available in Settings. Try **Best Video + Audio** and a fresh filename so an existing download is preserved. Turning on captions in a player requires a subtitle track in the file or a compatible external caption file. Some videos have no captions.

### The Mac folder picker is slow

Choose a Favorite while the original folder loads or enter an absolute path. **System Picker…** opens the native macOS panel. Cancel returns to the in-app browser.

## Build from source

These steps are for contributors and anyone who wants to build an installer locally. Use the operating system you are building for.

Install [Git](https://git-scm.com/), [Node.js 22](https://nodejs.org/) with npm, and [stable Rust](https://rustup.rs/). See [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for platform setup.

- **Windows x64** — Install [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with **Desktop development with C++**, MSVC and the Windows SDK. Install WebView2 and use the `x86_64-pc-windows-msvc` Rust toolchain. Open a new PowerShell window after setup.
- **Apple Silicon** — Run `xcode-select --install` for the Xcode Command Line Tools and use the `aarch64-apple-darwin` Rust toolchain.

Run these commands in PowerShell on Windows or Terminal on macOS.

```sh
git clone https://github.com/Gianijy/ReelDrop.git
cd ReelDrop
npm ci
npm run tauri dev
```

The development command starts Vite and the desktop app. Use **Settings** to install missing media tools. Press `Ctrl+C` in the terminal to stop development before packaging.

### Verify the build

```sh
npm test
npm run build
cargo check --locked --manifest-path src-tauri/Cargo.toml
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

### Build an installer

On Windows, run the following in PowerShell from the project root.

```powershell
npm run tauri build -- --target x86_64-pc-windows-msvc --bundles nsis
Get-ChildItem .\src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\*.exe
```

For an MSI package, use `--bundles msi` and look in the sibling `msi` folder. See [Tauri’s Windows installer guide](https://v2.tauri.app/distribute/windows-installer/).

On Apple Silicon, run the following in Terminal.

```sh
npm run tauri build -- --target aarch64-apple-darwin --bundles app,dmg
```

Look in `src-tauri/target/aarch64-apple-darwin/release/bundle/`. Local builds include only the tools present in `src-tauri/resources/bin/`. The [release workflow](.github/workflows/release.yml) populates this folder for packaged releases. It runs checks on pushes to main and pull requests. Version tags matching `v*` and manual runs also build draft releases for Windows x64 and Apple Silicon. A maintainer must publish the draft before installers appear on the public Releases page.

## How ReelDrop works

| Component | Responsibility |
| --- | --- |
| [React interface](src/components/) | Download form, queue, history, settings, and tray popover |
| [Tauri bridge](src/lib/tauri.ts) | Typed commands and events between the frontend and Rust |
| [Rust queue](src-tauri/src/queue.rs) | Concurrent jobs, retry options, cancellation, progress, and history |
| [yt-dlp integration](src-tauri/src/ytdlp/) | Builds argument lists, starts yt-dlp directly, and parses progress and metadata |
| [Tool manager](src-tauri/src/binaries.rs) | Finds managed, bundled, then system tools. Mac downloads use [Martin Riedl’s builds](https://ffmpeg.martin-riedl.de/) and [pinned checksums](src-tauri/ffmpeg-macos.sha256). |
| [Local storage](src-tauri/src/settings.rs) | Stores settings, history and managed tools under `%APPDATA%\com.reeldrop.app\` on Windows or `~/Library/Application Support/com.reeldrop.app/` on macOS |
