use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeSet;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaFormat {
    pub format_id: String,
    pub ext: String,
    pub resolution: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub fps: Option<f64>,
    pub vcodec: String,
    pub acodec: String,
    pub filesize: Option<u64>,
    pub tbr: Option<f64>,
    pub format_note: Option<String>,
    pub has_video: bool,
    pub has_audio: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SubtitleTrack {
    pub code: String,
    pub name: String,
    pub is_auto: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfo {
    pub id: String,
    pub title: String,
    pub uploader: Option<String>,
    pub channel: Option<String>,
    pub duration: Option<f64>,
    pub thumbnail: Option<String>,
    pub webpage_url: String,
    pub is_playlist: bool,
    pub playlist_count: Option<usize>,
    pub extractor: Option<String>,
    pub formats: Vec<MediaFormat>,
    pub subtitles: Vec<SubtitleTrack>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProgressUpdate {
    pub percent: f64,
    pub speed: String,
    pub eta: String,
    pub total_size: String,
    pub downloaded_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    pub filename: Option<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum ParsedLine {
    FormatPlan { is_two_stream: bool },
    Progress(ProgressUpdate),
    PostProcess { processor: String, status: String },
    Merging(String),
    MergingDestination(String),
    Destination(String),
    FinalFile(String),
    NoSubtitles,
    ErrorLine(String),
    Ignore,
}

fn clean_field(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed == "NA"
        || trimmed == "N/A"
        || trimmed == "None"
        || trimmed.starts_with("Unknown")
    {
        String::new()
    } else {
        trimmed.to_string()
    }
}

pub fn parse_output_line(line: &str) -> ParsedLine {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return ParsedLine::Ignore;
    }

    if let Some(rest) = trimmed.strip_prefix("REELDROP_PROG|") {
        let parts: Vec<&str> = rest.splitn(8, '|').collect();
        if parts.len() >= 7 {
            let percent_raw = parts[0].trim().trim_end_matches('%').trim();
            let percent = percent_raw.parse::<f64>().unwrap_or(0.0).clamp(0.0, 100.0);
            let speed = {
                let s = clean_field(parts[1]);
                if s.is_empty() { "—".to_string() } else { s }
            };
            let eta = {
                let e = clean_field(parts[2]);
                if e.is_empty() { "—".to_string() } else { e }
            };
            let total_size = {
                let exact = clean_field(parts[3]);
                if !exact.is_empty() {
                    exact
                } else {
                    let est = clean_field(parts[4]);
                    if !est.is_empty() { est } else { "—".to_string() }
                }
            };
            let downloaded_bytes = clean_field(parts[5]).parse::<u64>().ok();
            let total_bytes = clean_field(parts[6]).parse::<u64>().ok();
            let filename = parts.get(7).map(|s| clean_field(s)).filter(|s| !s.is_empty());

            return ParsedLine::Progress(ProgressUpdate {
                percent,
                speed,
                eta,
                total_size,
                downloaded_bytes,
                total_bytes,
                filename,
            });
        }
    }

    if let Some(rest) = trimmed.strip_prefix("REELDROP_PP|") {
        let mut parts = rest.splitn(2, '|');
        let processor = parts.next().unwrap_or("").trim().to_string();
        let status = parts.next().unwrap_or("").trim().to_string();
        if !processor.is_empty() {
            return ParsedLine::PostProcess { processor, status };
        }
    }

    if let Some(path) = trimmed.strip_prefix("REELDROP_FINAL|") {
        let p = path.trim();
        if !p.is_empty() && p != "NA" {
            return ParsedLine::FinalFile(p.to_string());
        }
    }

    if trimmed.starts_with("[info] There are no subtitles for the requested languages")
        || trimmed.starts_with("[EmbedSubtitle] There aren't any subtitles to embed")
    {
        return ParsedLine::NoSubtitles;
    }

    if trimmed.starts_with("[info]") {
        if let Some((_, fmt_part)) = trimmed.split_once("Downloading 1 format(s):") {
            return ParsedLine::FormatPlan {
                is_two_stream: fmt_part.contains('+'),
            };
        }
    }

    if trimmed.starts_with("[Merger]")
        || trimmed.starts_with("[ExtractAudio]")
        || trimmed.starts_with("[VideoRemuxer]")
        || trimmed.starts_with("[EmbedThumbnail]")
        || trimmed.starts_with("[EmbedSubtitle]")
        || trimmed.starts_with("[Metadata]")
        || trimmed.starts_with("[SponsorBlock]")
        || trimmed.starts_with("[SplitChapters]")
    {
        if let Some(rest) = trimmed.strip_prefix("[Merger] Merging formats into \"") {
            let dest = rest.trim_end_matches('"').to_string();
            return ParsedLine::MergingDestination(dest);
        }
        return ParsedLine::Merging(trimmed.to_string());
    }

    if let Some(dest) = trimmed.strip_prefix("[download] Destination:") {
        let d = dest.trim();
        if !d.is_empty() {
            return ParsedLine::Destination(d.to_string());
        }
    }

    if let Some(err) = trimmed.strip_prefix("ERROR:") {
        return ParsedLine::ErrorLine(err.trim().to_string());
    }

    ParsedLine::Ignore
}

pub fn parse_media_info(json_str: &str, fallback_url: &str) -> Result<MediaInfo, String> {
    let val: Value =
        serde_json::from_str(json_str).map_err(|e| format!("Failed to parse yt-dlp JSON: {e}"))?;

    let is_playlist = val.get("_type").and_then(Value::as_str) == Some("playlist")
        || val.get("entries").and_then(Value::as_array).is_some();

    let entries = val.get("entries").and_then(Value::as_array);
    let playlist_count = val
        .get("playlist_count")
        .and_then(Value::as_u64)
        .map(|n| n as usize)
        .or_else(|| entries.map(|e| e.len()));

    let first_entry = entries.and_then(|arr| arr.first());

    let id = val
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or("unknown")
        .to_string();

    let title = val
        .get("title")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .or_else(|| first_entry.and_then(|e| e.get("title")).and_then(Value::as_str))
        .unwrap_or("Untitled Media")
        .to_string();

    let uploader = val
        .get("uploader")
        .and_then(Value::as_str)
        .or_else(|| val.get("channel").and_then(Value::as_str))
        .or_else(|| first_entry.and_then(|e| e.get("uploader")).and_then(Value::as_str))
        .map(|s| s.to_string());

    let channel = val
        .get("channel")
        .and_then(Value::as_str)
        .map(|s| s.to_string())
        .or_else(|| uploader.clone());

    let duration = val
        .get("duration")
        .and_then(Value::as_f64)
        .or_else(|| first_entry.and_then(|e| e.get("duration")).and_then(Value::as_f64));

    let thumbnail = val
        .get("thumbnail")
        .and_then(Value::as_str)
        .or_else(|| {
            val.get("thumbnails")
                .and_then(Value::as_array)
                .and_then(|arr| arr.last())
                .and_then(|t| t.get("url"))
                .and_then(Value::as_str)
        })
        .or_else(|| first_entry.and_then(|e| e.get("thumbnail")).and_then(Value::as_str))
        .map(|s| s.to_string());

    let webpage_url = val
        .get("webpage_url")
        .and_then(Value::as_str)
        .or_else(|| val.get("original_url").and_then(Value::as_str))
        .unwrap_or(fallback_url)
        .to_string();

    let extractor = val
        .get("extractor_key")
        .or_else(|| val.get("extractor"))
        .and_then(Value::as_str)
        .map(|s| s.to_string());

    let format_source = val
        .get("formats")
        .and_then(Value::as_array)
        .or_else(|| first_entry.and_then(|e| e.get("formats")).and_then(Value::as_array));

    let formats = format_source
        .map(|arr| {
            arr.iter()
                .filter_map(parse_single_format)
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    let subtitle_source = if val.get("subtitles").is_some() || val.get("automatic_captions").is_some() {
        &val
    } else {
        first_entry.unwrap_or(&val)
    };
    let subtitles = parse_subtitles(subtitle_source);

    Ok(MediaInfo {
        id,
        title,
        uploader,
        channel,
        duration,
        thumbnail,
        webpage_url,
        is_playlist,
        playlist_count,
        extractor,
        formats,
        subtitles,
    })
}

fn parse_single_format(f: &Value) -> Option<MediaFormat> {
    let format_id = f.get("format_id").and_then(Value::as_str)?.to_string();
    let ext = f
        .get("ext")
        .and_then(Value::as_str)
        .unwrap_or("unknown")
        .to_string();
    if ext == "mhtml" {
        return None;
    }

    let vcodec = f
        .get("vcodec")
        .and_then(Value::as_str)
        .unwrap_or("none")
        .to_string();
    let acodec = f
        .get("acodec")
        .and_then(Value::as_str)
        .unwrap_or("none")
        .to_string();

    let has_video = vcodec != "none" && !vcodec.is_empty();
    let has_audio = acodec != "none" && !acodec.is_empty();
    if !has_video && !has_audio {
        return None;
    }

    let width = f.get("width").and_then(Value::as_u64).map(|n| n as u32);
    let height = f.get("height").and_then(Value::as_u64).map(|n| n as u32);
    let fps = f.get("fps").and_then(Value::as_f64);
    let tbr = f.get("tbr").and_then(Value::as_f64);
    let filesize = f
        .get("filesize")
        .and_then(Value::as_u64)
        .or_else(|| f.get("filesize_approx").and_then(Value::as_u64));
    let format_note = f
        .get("format_note")
        .and_then(Value::as_str)
        .map(|s| s.to_string());

    let resolution = f
        .get("resolution")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty() && *s != "audio only")
        .map(|s| s.to_string())
        .or_else(|| match (width, height) {
            (Some(w), Some(h)) => Some(format!("{w}x{h}")),
            (None, Some(h)) => Some(format!("{h}p")),
            _ if !has_video => Some("audio only".to_string()),
            _ => Some("unknown".to_string()),
        })
        .unwrap_or_else(|| "unknown".to_string());

    Some(MediaFormat {
        format_id,
        ext,
        resolution,
        width,
        height,
        fps,
        vcodec,
        acodec,
        filesize,
        tbr,
        format_note,
        has_video,
        has_audio,
    })
}

fn parse_subtitles(source: &Value) -> Vec<SubtitleTrack> {
    let mut seen = BTreeSet::new();
    let mut tracks = Vec::new();

    for (key, is_auto) in [("subtitles", false), ("automatic_captions", true)] {
        if let Some(obj) = source.get(key).and_then(Value::as_object) {
            for (code, entries) in obj {
                if code == "live_chat" || !seen.insert(code.clone()) {
                    continue;
                }
                let name = entries
                    .as_array()
                    .and_then(|arr| arr.first())
                    .and_then(|item| item.get("name"))
                    .and_then(Value::as_str)
                    .unwrap_or(code.as_str())
                    .to_string();
                tracks.push(SubtitleTrack {
                    code: code.clone(),
                    name,
                    is_auto,
                });
            }
        }
    }

    tracks.sort_by(|a, b| a.is_auto.cmp(&b.is_auto).then_with(|| a.code.cmp(&b.code)));
    tracks
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_subtitles_is_not_a_merge_step() {
        for line in [
            "[info] There are no subtitles for the requested languages",
            "[EmbedSubtitle] There aren't any subtitles to embed",
        ] {
            assert_eq!(parse_output_line(line), ParsedLine::NoSubtitles);
        }
    }

    #[test]
    fn parses_progress_template_line() {
        let line = "REELDROP_PROG| 45.2%| 4.21MiB/s|00:12|NA| 52.40MiB|23715840|NA|/tmp/video.mp4";
        match parse_output_line(line) {
            ParsedLine::Progress(p) => {
                assert!((p.percent - 45.2).abs() < 0.01);
                assert_eq!(p.speed, "4.21MiB/s");
                assert_eq!(p.eta, "00:12");
                assert_eq!(p.total_size, "52.40MiB");
                assert_eq!(p.downloaded_bytes, Some(23715840));
                assert_eq!(p.total_bytes, None);
                assert_eq!(p.filename.as_deref(), Some("/tmp/video.mp4"));
            }
            other => panic!("Expected Progress, got {other:?}"),
        }
    }

    #[test]
    fn parses_merger_and_final_file_lines() {
        assert_eq!(
            parse_output_line("[Merger] Merging formats into \"/Users/test/Downloads/Clip.mp4\""),
            ParsedLine::MergingDestination("/Users/test/Downloads/Clip.mp4".to_string())
        );
        assert_eq!(
            parse_output_line("[ExtractAudio] Destination: /tmp/song.mp3"),
            ParsedLine::Merging("[ExtractAudio] Destination: /tmp/song.mp3".to_string())
        );
        assert_eq!(
            parse_output_line("REELDROP_PP|Merger|started"),
            ParsedLine::PostProcess {
                processor: "Merger".to_string(),
                status: "started".to_string()
            }
        );
        assert_eq!(
            parse_output_line("[info] EaXHfuHRWwg: Downloading 1 format(s): 137+140-20"),
            ParsedLine::FormatPlan {
                is_two_stream: true
            }
        );
        assert_eq!(
            parse_output_line("[info] jNQXAC9IVRw: Downloading 1 format(s): 18"),
            ParsedLine::FormatPlan {
                is_two_stream: false
            }
        );
        assert_eq!(
            parse_output_line("REELDROP_FINAL|/Users/test/Downloads/Clip.mp4"),
            ParsedLine::FinalFile("/Users/test/Downloads/Clip.mp4".to_string())
        );
        assert_eq!(
            parse_output_line("ERROR: Video unavailable"),
            ParsedLine::ErrorLine("Video unavailable".to_string())
        );
    }

    #[test]
    fn parses_single_video_media_info() {
        let json = r#"{
          "id": "abc123",
          "title": "Demo Video",
          "uploader": "Demo Channel",
          "duration": 125.0,
          "thumbnail": "https://example.com/thumb.jpg",
          "webpage_url": "https://example.com/watch?v=abc123",
          "extractor_key": "Youtube",
          "formats": [
            {"format_id": "sb0", "ext": "mhtml", "vcodec": "none", "acodec": "none"},
            {"format_id": "140", "ext": "m4a", "vcodec": "none", "acodec": "mp4a.40.2", "abr": 128.0, "filesize": 2048000},
            {"format_id": "137", "ext": "mp4", "width": 1920, "height": 1080, "fps": 30.0, "vcodec": "avc1", "acodec": "none", "filesize": 15000000}
          ],
          "subtitles": {
            "en": [{"name": "English"}]
          }
        }"#;

        let info = parse_media_info(json, "https://example.com").unwrap();
        assert_eq!(info.title, "Demo Video");
        assert!(!info.is_playlist);
        assert_eq!(info.formats.len(), 2);
        assert_eq!(info.subtitles.len(), 1);
        assert_eq!(info.subtitles[0].code, "en");
    }

    #[test]
    fn parses_playlist_media_info() {
        let json = r#"{
          "_type": "playlist",
          "id": "PL123",
          "title": "My Playlist",
          "uploader": "Creator",
          "playlist_count": 12,
          "entries": [
            {
              "id": "v1",
              "title": "First",
              "thumbnail": "https://example.com/1.jpg",
              "formats": []
            }
          ]
        }"#;
        let info = parse_media_info(json, "https://example.com/playlist").unwrap();
        assert!(info.is_playlist);
        assert_eq!(info.playlist_count, Some(12));
        assert_eq!(info.thumbnail.as_deref(), Some("https://example.com/1.jpg"));
    }
}
