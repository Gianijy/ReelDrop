use crate::ytdlp::parser::{parse_media_info, MediaInfo};
use std::path::Path;
use std::process::Stdio;
use tokio::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

/// Creates a tokio Command that never invokes a shell and suppresses console windows on Windows.
pub fn create_command(program: &Path) -> Command {
    let mut cmd = Command::new(program);
    cmd.kill_on_drop(true);
    cmd.env("PYTHONUNBUFFERED", "1");
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

pub async fn inspect_url(
    ytdlp_path: &Path,
    url: &str,
    cookies_from_browser: Option<&str>,
) -> Result<MediaInfo, String> {
    let mut cmd = create_command(ytdlp_path);
    cmd.args(super::args::runtime_args())
        .arg("--dump-single-json")
        .arg("--no-warnings")
        .arg("--playlist-end")
        .arg("50");

    if let Some(browser) = cookies_from_browser
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "none")
    {
        cmd.arg("--cookies-from-browser").arg(browser);
    }

    cmd.arg("--").arg(url.trim());
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    let output = cmd
        .output()
        .await
        .map_err(|e| format!("Failed to spawn yt-dlp: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            format!("yt-dlp exited with status {}", output.status)
        } else {
            stderr
        });
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    parse_media_info(&stdout, url.trim())
}
