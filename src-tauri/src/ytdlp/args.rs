use serde::{Deserialize, Serialize};
use std::path::Path;

pub const PROGRESS_TEMPLATE: &str = "download:REELDROP_PROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress._total_bytes_str)s|%(progress._total_bytes_estimate_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.filename)s";
pub const POSTPROCESS_TEMPLATE: &str =
    "postprocess:REELDROP_PP|%(progress.postprocessor)s|%(progress.status)s";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DownloadPreset {
    BestMp4,
    Mp41080p,
    AudioOnly,
    BestRaw,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AudioFormat {
    Mp3,
    M4a,
    Flac,
}

impl AudioFormat {
    pub fn as_flag_value(&self) -> &'static str {
        match self {
            AudioFormat::Mp3 => "mp3",
            AudioFormat::M4a => "m4a",
            AudioFormat::Flac => "flac",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadRequest {
    pub url: String,
    pub title: Option<String>,
    pub uploader: Option<String>,
    pub thumbnail: Option<String>,
    pub preset: DownloadPreset,
    pub audio_format: AudioFormat,
    pub output_dir: String,
    pub filename_template: String,
    pub custom_format_id: Option<String>,
    pub write_subs: bool,
    pub embed_subs: bool,
    pub sub_langs: Option<String>,
    pub embed_metadata: bool,
    pub embed_thumbnail: bool,
    pub sponsorblock_remove: Vec<String>,
    pub split_chapters: bool,
    pub cookies_from_browser: Option<String>,
    pub limit_rate: Option<String>,
    pub extra_args: Option<String>,
}

/// Tokenizes extra CLI arguments respecting single/double quotes and backslash escapes without invoking a shell.
pub fn split_extra_args(input: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut current = String::new();
    let mut in_single = false;
    let mut in_double = false;
    let mut escape = false;
    let mut has_token = false;

    for ch in input.chars() {
        if escape {
            current.push(ch);
            escape = false;
            has_token = true;
            continue;
        }
        match ch {
            '\\' if !in_single => {
                escape = true;
                has_token = true;
            }
            '\'' if !in_double => {
                in_single = !in_single;
                has_token = true;
            }
            '"' if !in_single => {
                in_double = !in_double;
                has_token = true;
            }
            c if c.is_whitespace() && !in_single && !in_double => {
                if has_token {
                    args.push(std::mem::take(&mut current));
                    has_token = false;
                }
            }
            c => {
                current.push(c);
                has_token = true;
            }
        }
    }

    if has_token {
        args.push(current);
    }

    args
}

// Finder-launched apps often lack Homebrew in PATH. Give yt-dlp the
// runtime directly, without changing PATH for other child processes.
pub fn runtime_args() -> Vec<String> {
    #[cfg(target_os = "macos")]
    for path in ["/opt/homebrew/bin/deno", "/usr/local/bin/deno"] {
        if Path::new(path).is_file() {
            return vec!["--js-runtimes".into(), format!("deno:{path}")];
        }
    }
    Vec::new()
}

pub fn build_download_args(req: &DownloadRequest, ffmpeg_dir: Option<&Path>) -> Vec<String> {
    let mut args = vec![
        "--newline".to_string(),
        "--no-warnings".to_string(),
        "--no-quiet".to_string(),
        "--progress".to_string(),
        "--progress-delta".to_string(),
        "0.2".to_string(),
        "--continue".to_string(),
        "--no-simulate".to_string(),
        "--progress-template".to_string(),
        PROGRESS_TEMPLATE.to_string(),
        "--progress-template".to_string(),
        POSTPROCESS_TEMPLATE.to_string(),
        "--print".to_string(),
        "after_move:REELDROP_FINAL|%(filepath)s".to_string(),
    ];

    args.extend(runtime_args());

    if let Some(dir) = ffmpeg_dir {
        args.push("--ffmpeg-location".to_string());
        args.push(dir.to_string_lossy().into_owned());
    }

    let output_dir = req.output_dir.trim();
    if !output_dir.is_empty() {
        args.push("-P".to_string());
        args.push(output_dir.to_string());
    }

    let template = req.filename_template.trim();
    let effective_template = if template.is_empty() {
        "%(title)s.%(ext)s"
    } else {
        template
    };
    args.push("-o".to_string());
    args.push(effective_template.to_string());

    let custom_fmt = req
        .custom_format_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    if let Some(fmt) = custom_fmt {
        args.push("-f".to_string());
        args.push(fmt.to_string());
    } else {
        match req.preset {
            DownloadPreset::BestMp4 => {
                args.push("-f".to_string());
                args.push(
                    "bv*[vcodec^=avc1]+ba[acodec^=mp4a]/bv*[vcodec^=avc]+ba[acodec^=mp4a]/bv*[ext=mp4][vcodec!^=av01][vcodec!^=vp09][vcodec!^=vp9]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b"
                        .to_string(),
                );
                args.push("--merge-output-format".to_string());
                args.push("mp4".to_string());
            }
            DownloadPreset::Mp41080p => {
                args.push("-f".to_string());
                args.push(
                    "bv*[height<=1080][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=1080][vcodec^=avc]+ba[acodec^=mp4a]/bv*[height<=1080][ext=mp4][vcodec!^=av01][vcodec!^=vp09][vcodec!^=vp9]+ba[ext=m4a]/b[height<=1080][ext=mp4]/bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b"
                        .to_string(),
                );
                args.push("--merge-output-format".to_string());
                args.push("mp4".to_string());
            }
            DownloadPreset::AudioOnly => {
                args.push("-x".to_string());
                args.push("--audio-format".to_string());
                args.push(req.audio_format.as_flag_value().to_string());
                args.push("--audio-quality".to_string());
                args.push("0".to_string());
            }
            DownloadPreset::BestRaw => {
                args.push("-f".to_string());
                args.push("bv*+ba/b".to_string());
            }
        }
    }

    if req.write_subs || req.embed_subs {
        args.push("--write-subs".to_string());
        args.push("--write-auto-subs".to_string());
        // With no filter yt-dlp picks one track, preferring published English.
        if let Some(langs) = req.sub_langs.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            args.push("--sub-langs".to_string());
            args.push(langs.to_string());
        }
    }

    if req.embed_subs {
        args.push("--embed-subs".to_string());
    }

    if req.embed_metadata {
        args.push("--embed-metadata".to_string());
    }

    if req.embed_thumbnail {
        args.push("--embed-thumbnail".to_string());
    }

    let sb: Vec<String> = req
        .sponsorblock_remove
        .iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if !sb.is_empty() {
        args.push("--sponsorblock-remove".to_string());
        args.push(sb.join(","));
    }

    if req.split_chapters {
        args.push("--split-chapters".to_string());
    }

    if let Some(browser) = req
        .cookies_from_browser
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && *s != "none")
    {
        args.push("--cookies-from-browser".to_string());
        args.push(browser.to_string());
    }

    if let Some(rate) = req
        .limit_rate
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        args.push("--limit-rate".to_string());
        args.push(rate.to_string());
    }

    if let Some(extra) = req
        .extra_args
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        args.extend(split_extra_args(extra));
    }

    args.push("--".to_string());
    args.push(req.url.trim().to_string());
    args
}

/// Formats a human-readable command preview, omitting internal ReelDrop progress-template plumbing.
pub fn format_command_preview(ytdlp_bin: &str, args: &[String]) -> String {
    let mut parts = vec![quote_arg(ytdlp_bin)];
    let mut skip_next = false;

    for arg in args {
        if skip_next {
            skip_next = false;
            continue;
        }
        if arg == "--progress-template" || arg == "--print" || arg == "--progress-delta" {
            skip_next = true;
            continue;
        }
        if arg == "--newline"
            || arg == "--no-simulate"
            || arg == "--no-quiet"
            || arg == "--progress"
        {
            continue;
        }
        parts.push(quote_arg(arg));
    }

    parts.join(" ")
}

fn quote_arg(arg: &str) -> String {
    if arg.is_empty() {
        return "\"\"".to_string();
    }
    if arg.chars().any(|c| c.is_whitespace() || c == '"' || c == '\'' || c == '[' || c == ']' || c == '(' || c == ')' || c == '&' || c == '*') {
        let escaped = arg.replace('"', "\\\"");
        format!("\"{escaped}\"")
    } else {
        arg.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn base_request() -> DownloadRequest {
        DownloadRequest {
            url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ".to_string(),
            title: None,
            uploader: None,
            thumbnail: None,
            preset: DownloadPreset::BestMp4,
            audio_format: AudioFormat::Mp3,
            output_dir: "/tmp/downloads".to_string(),
            filename_template: "%(title)s.%(ext)s".to_string(),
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
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn mac_subtitle_download_uses_homebrew_deno_when_installed() {
        let mut req = base_request();
        req.write_subs = true;
        req.embed_subs = true;
        let args = build_download_args(&req, None);
        if let Some(path) = ["/opt/homebrew/bin/deno", "/usr/local/bin/deno"]
            .into_iter().find(|p| Path::new(p).is_file())
        {
            assert!(args.windows(2).any(|w| w[0] == "--js-runtimes" && w[1] == format!("deno:{path}")));
        }
        assert!(args.contains(&"--embed-subs".to_string()));
        assert!(!args.contains(&"--sub-langs".into()));
    }

    #[test]
    fn subtitle_requests_include_auto_captions_without_requesting_all_translations() {
        for (write, embed) in [(false, false), (true, false), (false, true), (true, true)] {
            let mut req = base_request();
            req.write_subs = write;
            req.embed_subs = embed;
            let args = build_download_args(&req, None);
            assert_eq!(args.contains(&"--write-auto-subs".into()), write || embed);
            assert_eq!(args.contains(&"--write-subs".into()), write || embed);
            assert_eq!(args.contains(&"--embed-subs".into()), embed);
            assert!(!args.contains(&"--sub-langs".into()));
        }
    }

    #[test]
    fn builds_best_mp4_with_ffmpeg_location() {
        let req = base_request();
        let ffmpeg = PathBuf::from("/opt/homebrew/bin");
        let args = build_download_args(&req, Some(&ffmpeg));

        assert!(args.windows(2).any(|w| w == ["--ffmpeg-location", "/opt/homebrew/bin"]));
        assert!(args.windows(2).any(|w| w == ["--merge-output-format", "mp4"]));
        assert!(args.windows(2).any(|w| w == ["-P", "/tmp/downloads"]));
        assert!(args.windows(2).any(|w| w == ["-o", "%(title)s.%(ext)s"]));
        assert_eq!(args[args.len() - 2], "--");
        assert_eq!(args[args.len() - 1], "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    }

    #[test]
    fn builds_audio_only_with_advanced_flags() {
        let mut req = base_request();
        req.preset = DownloadPreset::AudioOnly;
        req.audio_format = AudioFormat::Flac;
        req.embed_metadata = true;
        req.embed_thumbnail = true;
        req.write_subs = true;
        req.embed_subs = true;
        req.sub_langs = Some("en,ja".to_string());
        req.sponsorblock_remove = vec!["sponsor".to_string(), "intro".to_string()];
        req.split_chapters = true;
        req.cookies_from_browser = Some("chrome".to_string());
        req.limit_rate = Some("5M".to_string());
        req.extra_args = Some("--postprocessor-args \"ffmpeg:-af loudnorm\"".to_string());

        let args = build_download_args(&req, None);

        assert!(args.contains(&"-x".to_string()));
        assert!(args.windows(2).any(|w| w == ["--audio-format", "flac"]));
        assert!(args.windows(2).any(|w| w == ["--sub-langs", "en,ja"]));
        assert!(args.contains(&"--embed-subs".to_string()));
        assert!(args.contains(&"--embed-metadata".to_string()));
        assert!(args.contains(&"--embed-thumbnail".to_string()));
        assert!(args.windows(2).any(|w| w == ["--sponsorblock-remove", "sponsor,intro"]));
        assert!(args.contains(&"--split-chapters".to_string()));
        assert!(args.windows(2).any(|w| w == ["--cookies-from-browser", "chrome"]));
        assert!(args.windows(2).any(|w| w == ["--limit-rate", "5M"]));
        assert!(args.windows(2).any(|w| w == ["--postprocessor-args", "ffmpeg:-af loudnorm"]));
    }

    #[test]
    fn custom_format_overrides_preset() {
        let mut req = base_request();
        req.preset = DownloadPreset::Mp41080p;
        req.custom_format_id = Some("137+140".to_string());
        let args = build_download_args(&req, None);
        assert!(args.windows(2).any(|w| w == ["-f", "137+140"]));
        assert!(!args.contains(&"--merge-output-format".to_string()));
    }

    #[test]
    fn split_extra_args_handles_quotes() {
        let parsed = split_extra_args("--retries 5 --ppa \"Metadata:-metadata comment='hello world'\"");
        assert_eq!(
            parsed,
            vec![
                "--retries",
                "5",
                "--ppa",
                "Metadata:-metadata comment='hello world'",
            ]
        );
    }

    #[test]
    fn preview_omits_internal_plumbing() {
        let req = base_request();
        let args = build_download_args(&req, None);
        assert!(args.contains(&"--no-quiet".to_string()));
        assert!(args.contains(&"--progress".to_string()));
        assert!(args.windows(2).any(|w| w == ["--progress-delta", "0.2"]));
        assert!(args.windows(2).any(|w| w == ["--progress-template", PROGRESS_TEMPLATE]));
        assert!(args.windows(2).any(|w| w == ["--progress-template", POSTPROCESS_TEMPLATE]));

        let preview = format_command_preview("yt-dlp", &args);
        assert!(!preview.contains("REELDROP_PROG"));
        assert!(!preview.contains("REELDROP_PP"));
        assert!(!preview.contains("REELDROP_FINAL"));
        assert!(!preview.contains("--no-quiet"));
        assert!(!preview.contains("--progress-delta"));
        assert!(preview.starts_with("yt-dlp "));
    }

    #[test]
    fn mp4_presets_prefer_quicktime_compatible_avc1_and_mp4a() {
        for preset in [DownloadPreset::BestMp4, DownloadPreset::Mp41080p] {
            let mut req = base_request();
            req.preset = preset;
            let args = build_download_args(&req, None);
            let fmt = args
                .windows(2)
                .find(|w| w[0] == "-f")
                .map(|w| w[1].as_str())
                .unwrap();
            assert!(fmt.contains("vcodec^=avc1"));
            assert!(fmt.contains("acodec^=mp4a"));
            assert!(args.windows(2).any(|w| w == ["--merge-output-format", "mp4"]));
        }

        let mut raw_req = base_request();
        raw_req.preset = DownloadPreset::BestRaw;
        let raw_args = build_download_args(&raw_req, None);
        assert!(raw_args.windows(2).any(|w| w == ["-f", "bv*+ba/b"]));
        assert!(!raw_args.contains(&"--merge-output-format".to_string()));
    }
}
