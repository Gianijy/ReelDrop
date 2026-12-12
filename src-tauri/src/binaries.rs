use crate::settings::app_data_dir;
use crate::ytdlp::runner::create_command;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BinaryInfo {
    pub name: String,
    pub found: bool,
    pub path: Option<String>,
    pub version: Option<String>,
    pub source: String, // "managed" | "bundled" | "system" | "missing"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BinaryStatus {
    pub yt_dlp: BinaryInfo,
    pub ffmpeg: BinaryInfo,
    pub ffprobe: BinaryInfo,
    pub managed_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BinaryDownloadProgress {
    pub binary: String,
    pub percent: f64,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub status: String,
}

pub fn executable_name(base: &str) -> String {
    if cfg!(target_os = "windows") {
        format!("{base}.exe")
    } else {
        base.to_string()
    }
}

pub fn managed_bin_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app_data_dir(app)?.join("bin");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create managed bin dir: {e}"))?;
    Ok(dir)
}

pub fn resolve_binary_in_dirs(
    bin_name: &str,
    managed_dir: Option<&Path>,
    bundled_dirs: &[PathBuf],
    system_dirs: &[PathBuf],
) -> Option<(PathBuf, &'static str)> {
    let file_name = executable_name(bin_name);

    if let Some(dir) = managed_dir {
        let candidate = dir.join(&file_name);
        if candidate.is_file() {
            return Some((candidate, "managed"));
        }
    }

    for dir in bundled_dirs {
        let candidate = dir.join(&file_name);
        if candidate.is_file() {
            return Some((candidate, "bundled"));
        }
    }

    for dir in system_dirs {
        let candidate = dir.join(&file_name);
        if candidate.is_file() {
            return Some((candidate, "system"));
        }
    }

    None
}

fn collect_system_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Ok(path_var) = std::env::var("PATH") {
        dirs.extend(std::env::split_paths(&path_var));
    }

    #[cfg(target_os = "macos")]
    {
        dirs.push(PathBuf::from("/opt/homebrew/bin"));
        dirs.push(PathBuf::from("/usr/local/bin"));
        if let Some(home) = dirs::home_dir() {
            dirs.push(home.join(".local/bin"));
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            dirs.push(PathBuf::from(local_app_data).join("Microsoft\\WinGet\\Links"));
        }
        if let Some(home) = dirs::home_dir() {
            dirs.push(home.join("scoop\\shims"));
        }
        dirs.push(PathBuf::from("C:\\ProgramData\\chocolatey\\bin"));
    }

    dirs
}

fn collect_bundled_dirs(app: &AppHandle) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Ok(res) = app.path().resource_dir() {
        dirs.push(res.join("resources").join("bin"));
        dirs.push(res.join("bin"));
        dirs.push(res);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            dirs.push(parent.to_path_buf());
        }
    }
    dirs
}

pub fn resolve_binary_path(app: &AppHandle, bin_name: &str) -> Option<(PathBuf, &'static str)> {
    let managed = managed_bin_dir(app).ok();
    let bundled = collect_bundled_dirs(app);
    let system = collect_system_dirs();
    resolve_binary_in_dirs(bin_name, managed.as_deref(), &bundled, &system)
}

async fn read_binary_version(path: &Path, is_ytdlp: bool) -> Option<String> {
    let mut cmd = create_command(path);
    if is_ytdlp {
        cmd.arg("--version");
    } else {
        cmd.arg("-version");
    }
    let out = cmd.output().await.ok()?;
    if !out.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    stdout.lines().next().map(|s| s.trim().to_string())
}

pub async fn get_binary_status(app: &AppHandle) -> Result<BinaryStatus, String> {
    let managed = managed_bin_dir(app)?;
    let bundled = collect_bundled_dirs(app);
    let system = collect_system_dirs();

    let probe = |name: &'static str, is_ytdlp: bool| {
        let resolved = resolve_binary_in_dirs(name, Some(&managed), &bundled, &system);
        async move {
            if let Some((path, source)) = resolved {
                let version = read_binary_version(&path, is_ytdlp).await;
                BinaryInfo {
                    name: name.to_string(),
                    found: true,
                    path: Some(path.to_string_lossy().into_owned()),
                    version,
                    source: source.to_string(),
                }
            } else {
                BinaryInfo {
                    name: name.to_string(),
                    found: false,
                    path: None,
                    version: None,
                    source: "missing".to_string(),
                }
            }
        }
    };

    let (yt_dlp, ffmpeg, ffprobe) = tokio::join!(
        probe("yt-dlp", true),
        probe("ffmpeg", false),
        probe("ffprobe", false),
    );

    Ok(BinaryStatus {
        yt_dlp,
        ffmpeg,
        ffprobe,
        managed_dir: managed.to_string_lossy().into_owned(),
    })
}

async fn download_file_with_progress(
    app: &AppHandle,
    binary_label: &str,
    url: &str,
    dest: &Path,
) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .user_agent("ReelDrop/0.1.0")
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {e}"))?;

    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Download request failed for {binary_label}: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Failed to download {binary_label}: HTTP {}",
            resp.status()
        ));
    }

    let total_bytes = resp.content_length();
    let tmp = dest.with_extension("download.tmp");
    let mut file =
        fs::File::create(&tmp).map_err(|e| format!("Failed to create temp file: {e}"))?;

    let mut stream = resp.bytes_stream();
    let mut downloaded: u64 = 0;

    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| format!("Stream read failed: {e}"))?;
        file.write_all(&chunk)
            .map_err(|e| format!("Failed to write chunk: {e}"))?;
        downloaded += chunk.len() as u64;
        let percent = total_bytes
            .map(|t| if t > 0 { (downloaded as f64 / t as f64) * 100.0 } else { 0.0 })
            .unwrap_or(0.0);

        let _ = app.emit(
            "binary-download-progress",
            BinaryDownloadProgress {
                binary: binary_label.to_string(),
                percent,
                downloaded_bytes: downloaded,
                total_bytes,
                status: "downloading".to_string(),
            },
        );
    }

    file.flush()
        .map_err(|e| format!("Failed to flush file: {e}"))?;
    drop(file);

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&tmp, fs::Permissions::from_mode(0o755))
            .map_err(|e| format!("Failed to set executable permissions: {e}"))?;
    }

    fs::rename(&tmp, dest).map_err(|e| format!("Failed to finalize binary: {e}"))?;
    Ok(())
}

pub async fn download_or_update_ytdlp(app: &AppHandle) -> Result<BinaryStatus, String> {
    let bin_dir = managed_bin_dir(app)?;
    let target = bin_dir.join(executable_name("yt-dlp"));

    let url = if cfg!(target_os = "macos") {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos"
    } else if cfg!(target_os = "windows") {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
    } else {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
    };

    download_file_with_progress(app, "yt-dlp", url, &target).await?;

    let _ = app.emit(
        "binary-download-progress",
        BinaryDownloadProgress {
            binary: "yt-dlp".to_string(),
            percent: 100.0,
            downloaded_bytes: 0,
            total_bytes: None,
            status: "completed".to_string(),
        },
    );

    get_binary_status(app).await
}

fn extract_binary_from_zip(zip_path: &Path, target_names: &[&str], out_dir: &Path) -> Result<(), String> {
    let file = fs::File::open(zip_path).map_err(|e| format!("Failed to open archive: {e}"))?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|e| format!("Failed to read zip archive: {e}"))?;

    let mut missing = target_names.to_vec();
    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| format!("Failed to read zip entry: {e}"))?;
        if entry.is_dir() {
            continue;
        }
        let Some(name) = Path::new(entry.name())
            .file_name()
            .and_then(|n| n.to_str())
            .map(|s| s.to_string())
        else {
            continue;
        };
        if let Some(index) = missing.iter().position(|target| *target == name) {
            missing.swap_remove(index);
            let dest = out_dir.join(&name);
            let tmp = dest.with_extension("extract.tmp");
            let mut out =
                fs::File::create(&tmp).map_err(|e| format!("Failed to create {name}: {e}"))?;
            std::io::copy(&mut entry, &mut out)
                .map_err(|e| format!("Failed to extract {name}: {e}"))?;
            drop(out);

            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                fs::set_permissions(&tmp, fs::Permissions::from_mode(0o755))
                    .map_err(|e| format!("Failed to chmod {name}: {e}"))?;
            }
            fs::rename(&tmp, &dest).map_err(|e| format!("Failed to install {name}: {e}"))?;
        }
    }

    if !missing.is_empty() {
        return Err(format!("Archive missing {}", missing.join(", ")));
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn verify_archive(path: &Path, expected: &str) -> Result<(), String> {
    use sha2::{Digest, Sha256};
    let mut file = fs::File::open(path).map_err(|e| e.to_string())?;
    let mut hash = Sha256::new();
    use std::io::Read;
    let mut buf = [0u8; 32768];
    loop {
        let len = file.read(&mut buf).map_err(|e| e.to_string())?;
        if len == 0 {
            break;
        }
        hash.update(&buf[..len]);
    }
    let actual: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if actual != expected {
        return Err("FFmpeg archive checksum mismatch. Installation stopped.".into());
    }
    Ok(())
}

#[cfg(target_os = "macos")]
async fn install_macos_tools(app: &AppHandle, bin_dir: &Path) -> Result<(), String> {
    let arch = if cfg!(target_arch = "aarch64") { "arm64" } else { "amd64" };
    let stage = tempfile::tempdir_in(bin_dir).map_err(|e| e.to_string())?;
    let tools = ["ffmpeg", "ffprobe"];
    for name in tools {
        let filename = format!("{name}.zip");
        let (digest, archive) = include_str!("../ffmpeg-macos.sha256")
            .lines()
            .filter_map(|line| line.split_once("  "))
            .find(|(_, path)| path.starts_with(arch) && path.ends_with(&filename))
            .ok_or_else(|| format!("No {name} build for {arch}"))?;
        let url = format!("https://ffmpeg.martin-riedl.de/download/macos/{archive}");
        let zip = stage.path().join(filename);
        download_file_with_progress(app, name, &url, &zip).await?;
        let dir = stage.path().to_owned();
        tokio::task::spawn_blocking(move || {
            verify_archive(&zip, digest)?;
            extract_binary_from_zip(&zip, &[name], &dir)
        }).await.map_err(|e| e.to_string())??;
        if read_binary_version(&stage.path().join(name), false).await.is_none() {
            return Err(format!("Downloaded {name} failed its version check"));
        }
    }

    // Keep existing tools in place until both replacements have passed validation.
    for name in tools {
        fs::rename(stage.path().join(name), bin_dir.join(name))
            .map_err(|e| format!("Failed to install {name}: {e}"))?;
    }
    Ok(())
}

pub async fn download_ffmpeg(app: &AppHandle) -> Result<BinaryStatus, String> {
    let bin_dir = managed_bin_dir(app)?;

    #[cfg(target_os = "macos")]
    install_macos_tools(app, &bin_dir).await?;

    #[cfg(target_os = "windows")]
    {
        let win_zip = bin_dir.join("ffmpeg-win64.zip");
        download_file_with_progress(
            app,
            "ffmpeg",
            "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip",
            &win_zip,
        )
        .await?;
        extract_binary_from_zip(&win_zip, &["ffmpeg.exe", "ffprobe.exe"], &bin_dir)?;
        let _ = fs::remove_file(&win_zip);
    }

    let _ = app.emit(
        "binary-download-progress",
        BinaryDownloadProgress {
            binary: "ffmpeg".to_string(),
            percent: 100.0,
            downloaded_bytes: 0,
            total_bytes: None,
            status: "completed".to_string(),
        },
    );

    get_binary_status(app).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("reeldrop_test_{label}_{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn rejects_modified_archive() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("test.zip");
        let expected = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        fs::write(&file, b"abc").unwrap();
        verify_archive(&file, expected).unwrap();
        fs::write(&file, b"abcd").unwrap();
        assert!(verify_archive(&file, expected).is_err());
    }

    #[test]
    fn missing_archive_member_is_an_install_error() {
        let dir = make_temp_dir("empty_archive");
        let zip = dir.join("empty.zip");
        zip::ZipWriter::new(fs::File::create(&zip).unwrap()).finish().unwrap();
        assert!(extract_binary_from_zip(&zip, &["ffprobe"], &dir).is_err());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn resolves_managed_before_bundled_and_system() {
        let managed = make_temp_dir("managed");
        let bundled = make_temp_dir("bundled");
        let system = make_temp_dir("system");

        let exe = executable_name("yt-dlp");
        fs::write(managed.join(&exe), b"m").unwrap();
        fs::write(bundled.join(&exe), b"b").unwrap();
        fs::write(system.join(&exe), b"s").unwrap();

        let (path, source) =
            resolve_binary_in_dirs("yt-dlp", Some(&managed), &[bundled.clone()], &[system.clone()])
                .unwrap();
        assert_eq!(source, "managed");
        assert_eq!(path, managed.join(&exe));

        fs::remove_file(managed.join(&exe)).unwrap();
        let (path2, source2) =
            resolve_binary_in_dirs("yt-dlp", Some(&managed), &[bundled.clone()], &[system.clone()])
                .unwrap();
        assert_eq!(source2, "bundled");
        assert_eq!(path2, bundled.join(&exe));

        fs::remove_file(bundled.join(&exe)).unwrap();
        let (path3, source3) =
            resolve_binary_in_dirs("yt-dlp", Some(&managed), &[bundled.clone()], &[system.clone()])
                .unwrap();
        assert_eq!(source3, "system");
        assert_eq!(path3, system.join(&exe));

        let _ = fs::remove_dir_all(managed);
        let _ = fs::remove_dir_all(bundled);
        let _ = fs::remove_dir_all(system);
    }
}
