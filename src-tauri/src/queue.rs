use crate::binaries::resolve_binary_path;
use crate::settings::{load_history, load_settings, save_history, HistoryEntry};
use crate::ytdlp::args::{build_download_args, DownloadRequest};
use crate::ytdlp::parser::{parse_output_line, ParsedLine};
use crate::ytdlp::runner::create_command;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::sync::{oneshot, Mutex, Notify};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum JobStatus {
    FetchingInfo,
    Queued,
    Downloading,
    Merging,
    Completed,
    Paused,
    Canceled,
    Error,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CancelReason {
    Cancel,
    Pause,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadJob {
    pub id: String,
    pub request: DownloadRequest,
    #[serde(skip)]
    retry_browser: Option<String>,
    pub title: String,
    pub uploader: Option<String>,
    pub thumbnail: Option<String>,
    pub status: JobStatus,
    pub percent: f64,
    pub speed: String,
    pub eta: String,
    pub size_label: String,
    pub status_detail: String,
    pub output_path: Option<String>,
    pub error: Option<String>,
    pub created_at: String,
}

impl DownloadJob {
    fn prepare_retry(&mut self, browser: Option<String>) -> Result<(), String> {
        if !matches!(self.status, JobStatus::Error | JobStatus::Canceled) {
            return Err("This download is no longer available for retry.".into());
        }
        if let Some(name) = browser.as_deref() {
            let url = reqwest::Url::parse(&self.request.url).map_err(|_| "Invalid video URL")?;
            let host = url.host_str().unwrap_or_default();
            if self.status != JobStatus::Error
                || !matches!(name, "chrome" | "safari" | "firefox" | "edge")
                || !matches!(url.scheme(), "https" | "http")
                || !(matches!(host, "youtube.com" | "youtu.be") || host.ends_with(".youtube.com"))
                || !self.error.as_deref().unwrap_or_default().to_ascii_lowercase().contains("sign in to confirm")
            {
                return Err("Browser retry is unavailable for this download.".into());
            }
        }
        self.retry_browser = browser;
        self.status = JobStatus::Queued;
        self.percent = 0.0;
        self.speed = "—".into();
        self.eta = "—".into();
        self.error = None;
        self.status_detail = "Queued (Retry)".into();
        Ok(())
    }

    fn take_attempt(&mut self) -> DownloadRequest {
        let mut request = self.request.clone();
        if let Some(browser) = self.retry_browser.take() {
            request.cookies_from_browser = Some(browser);
        }
        request
    }
}

#[derive(Default)]
struct QueueState {
    jobs: Vec<DownloadJob>,
    cancel_senders: HashMap<String, oneshot::Sender<CancelReason>>,
    last_emit: Option<Instant>,
}

pub struct QueueManager {
    state: Arc<Mutex<QueueState>>,
    notify: Arc<Notify>,
    paused_all: Arc<AtomicBool>,
}

impl QueueManager {
    pub fn new() -> Self {
        Self {
            state: Arc::new(Mutex::new(QueueState::default())),
            notify: Arc::new(Notify::new()),
            paused_all: Arc::new(AtomicBool::new(false)),
        }
    }

    pub fn start_worker(&self, app: AppHandle) {
        let state = Arc::clone(&self.state);
        let notify = Arc::clone(&self.notify);
        let paused_all = Arc::clone(&self.paused_all);

        tauri::async_runtime::spawn(async move {
            loop {
                notify.notified().await;
                loop {
                    if paused_all.load(Ordering::SeqCst) {
                        break;
                    }

                    let max_concurrent = load_settings(&app).max_concurrent_downloads.max(1);
                    let next_job: Option<(String, DownloadRequest)> = {
                        let mut guard = state.lock().await;
                        let active_count = guard
                            .jobs
                            .iter()
                            .filter(|j| {
                                matches!(
                                    j.status,
                                    JobStatus::FetchingInfo | JobStatus::Downloading | JobStatus::Merging
                                )
                            })
                            .count();

                        if active_count >= max_concurrent {
                            None
                        } else if let Some(job) = guard
                            .jobs
                            .iter_mut()
                            .find(|j| j.status == JobStatus::Queued)
                        {
                            job.status = JobStatus::FetchingInfo;
                            job.status_detail = "Fetching Info".to_string();
                            Some((job.id.clone(), job.take_attempt()))
                        } else {
                            None
                        }
                    };

                    let Some((job_id, request)) = next_job else {
                        break;
                    };

                    emit_queue(&app, &state, true).await;

                    let app_clone = app.clone();
                    let state_clone = Arc::clone(&state);
                    let notify_clone = Arc::clone(&notify);
                    tauri::async_runtime::spawn(async move {
                        run_download_job(app_clone, state_clone, job_id, request).await;
                        notify_clone.notify_waiters();
                    });
                }
            }
        });
    }

    pub async fn enqueue(&self, app: &AppHandle, request: DownloadRequest) -> DownloadJob {
        let id = Uuid::new_v4().to_string();
        let title = request
            .title
            .clone()
            .filter(|t| !t.trim().is_empty())
            .unwrap_or_else(|| request.url.clone());

        let job = DownloadJob {
            id: id.clone(),
            request: request.clone(),
            title,
            uploader: request.uploader.clone(),
            thumbnail: request.thumbnail.clone(),
            status: JobStatus::Queued,
            percent: 0.0,
            speed: "—".to_string(),
            eta: "—".to_string(),
            size_label: "—".to_string(),
            status_detail: "Queued".to_string(),
            output_path: None,
            error: None,
            retry_browser: None,
            created_at: Utc::now().to_rfc3339(),
        };

        {
            let mut guard = self.state.lock().await;
            guard.jobs.insert(0, job.clone());
        }

        emit_queue(app, &self.state, true).await;
        self.notify.notify_waiters();
        job
    }

    pub async fn list_jobs(&self) -> Vec<DownloadJob> {
        self.state.lock().await.jobs.clone()
    }

    pub fn is_paused_all(&self) -> bool {
        self.paused_all.load(Ordering::SeqCst)
    }

    pub async fn cancel_job(&self, app: &AppHandle, id: &str) -> Result<(), String> {
        let mut guard = self.state.lock().await;
        if let Some(tx) = guard.cancel_senders.remove(id) {
            let _ = tx.send(CancelReason::Cancel);
        }
        if let Some(job) = guard.jobs.iter_mut().find(|j| j.id == id) {
            if !matches!(job.status, JobStatus::Completed) {
                job.status = JobStatus::Canceled;
                job.status_detail = "Canceled".to_string();
                job.speed = "—".to_string();
                job.eta = "—".to_string();
            }
        }
        drop(guard);
        emit_queue(app, &self.state, true).await;
        self.notify.notify_waiters();
        Ok(())
    }

    pub async fn pause_job(&self, app: &AppHandle, id: &str) -> Result<(), String> {
        let mut guard = self.state.lock().await;
        if let Some(tx) = guard.cancel_senders.remove(id) {
            let _ = tx.send(CancelReason::Pause);
        }
        if let Some(job) = guard.jobs.iter_mut().find(|j| j.id == id) {
            if matches!(
                job.status,
                JobStatus::Queued | JobStatus::Downloading | JobStatus::FetchingInfo
            ) {
                job.status = JobStatus::Paused;
                job.status_detail = "Paused".to_string();
                job.speed = "—".to_string();
                job.eta = "—".to_string();
            }
        }
        drop(guard);
        emit_queue(app, &self.state, true).await;
        self.notify.notify_waiters();
        Ok(())
    }

    pub async fn resume_job(&self, app: &AppHandle, id: &str) -> Result<(), String> {
        let mut guard = self.state.lock().await;
        if let Some(job) = guard.jobs.iter_mut().find(|j| j.id == id) {
            if job.status == JobStatus::Paused {
                job.status = JobStatus::Queued;
                job.status_detail = "Queued (Resuming)".to_string();
            }
        }
        drop(guard);
        emit_queue(app, &self.state, true).await;
        self.notify.notify_waiters();
        Ok(())
    }

    pub async fn retry_job(
        &self,
        app: &AppHandle,
        id: &str,
        browser: Option<String>,
    ) -> Result<(), String> {
        let mut guard = self.state.lock().await;
        let job = guard.jobs.iter_mut().find(|j| j.id == id).ok_or("Download removed")?;
        job.prepare_retry(browser)?;
        drop(guard);
        emit_queue(app, &self.state, true).await;
        self.notify.notify_waiters();
        Ok(())
    }

    pub async fn remove_job(&self, app: &AppHandle, id: &str) -> Result<(), String> {
        let mut guard = self.state.lock().await;
        if let Some(tx) = guard.cancel_senders.remove(id) {
            let _ = tx.send(CancelReason::Cancel);
        }
        guard.jobs.retain(|j| j.id != id);
        drop(guard);
        emit_queue(app, &self.state, true).await;
        Ok(())
    }

    pub async fn clear_finished(&self, app: &AppHandle) -> Result<(), String> {
        let mut guard = self.state.lock().await;
        guard.jobs.retain(|j| {
            !matches!(
                j.status,
                JobStatus::Completed | JobStatus::Canceled | JobStatus::Error
            )
        });
        drop(guard);
        emit_queue(app, &self.state, true).await;
        Ok(())
    }

    pub async fn pause_all(&self, app: &AppHandle) -> Result<(), String> {
        self.paused_all.store(true, Ordering::SeqCst);
        let mut guard = self.state.lock().await;
        let senders: Vec<(String, oneshot::Sender<CancelReason>)> =
            guard.cancel_senders.drain().collect();
        for (_, tx) in senders {
            let _ = tx.send(CancelReason::Pause);
        }
        for job in &mut guard.jobs {
            if matches!(
                job.status,
                JobStatus::Queued | JobStatus::Downloading | JobStatus::FetchingInfo
            ) {
                job.status = JobStatus::Paused;
                job.status_detail = "Paused".to_string();
                job.speed = "—".to_string();
                job.eta = "—".to_string();
            }
        }
        drop(guard);
        emit_queue(app, &self.state, true).await;
        let _ = app.emit("paused-all-changed", true);
        Ok(())
    }

    pub async fn resume_all(&self, app: &AppHandle) -> Result<(), String> {
        self.paused_all.store(false, Ordering::SeqCst);
        let mut guard = self.state.lock().await;
        for job in &mut guard.jobs {
            if job.status == JobStatus::Paused {
                job.status = JobStatus::Queued;
                job.status_detail = "Queued (Resuming)".to_string();
            }
        }
        drop(guard);
        emit_queue(app, &self.state, true).await;
        let _ = app.emit("paused-all-changed", false);
        self.notify.notify_waiters();
        Ok(())
    }
}

async fn emit_queue(app: &AppHandle, state: &Arc<Mutex<QueueState>>, force: bool) {
    let snapshot: Option<Vec<DownloadJob>> = {
        let mut guard = state.lock().await;
        let should_emit = force
            || guard
                .last_emit
                .map(|t| t.elapsed() >= Duration::from_millis(100))
                .unwrap_or(true);
        if should_emit {
            guard.last_emit = Some(Instant::now());
            Some(guard.jobs.clone())
        } else {
            None
        }
    };

    if let Some(jobs) = snapshot {
        let _ = app.emit("queue-updated", jobs);
    }
}

async fn run_download_job(
    app: AppHandle,
    state: Arc<Mutex<QueueState>>,
    job_id: String,
    request: DownloadRequest,
) {
    let Some((ytdlp_path, _)) = resolve_binary_path(&app, "yt-dlp") else {
        mark_job_error(
            &app,
            &state,
            &job_id,
            "yt-dlp binary not found. Open Settings -> Dependencies to install it.",
        )
        .await;
        return;
    };

    let ffmpeg_dir: Option<PathBuf> = resolve_binary_path(&app, "ffmpeg")
        .and_then(|(p, _)| p.parent().map(|d| d.to_path_buf()));

    let args = build_download_args(&request, ffmpeg_dir.as_deref());
    let mut cmd = create_command(&ytdlp_path);
    cmd.args(&args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            mark_job_error(&app, &state, &job_id, &format!("Failed to launch yt-dlp: {e}")).await;
            return;
        }
    };

    let (cancel_tx, mut cancel_rx) = oneshot::channel::<CancelReason>();
    {
        let mut guard = state.lock().await;
        guard.cancel_senders.insert(job_id.clone(), cancel_tx);
    }

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let tracker = Arc::new(Mutex::new(StreamTracker::default()));

    let state_out = Arc::clone(&state);
    let app_out = app.clone();
    let job_id_out = job_id.clone();
    let tracker_out = Arc::clone(&tracker);
    let stdout_task = tauri::async_runtime::spawn(async move {
        if let Some(out) = stdout {
            let mut reader = BufReader::new(out).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                handle_process_line(&app_out, &state_out, &tracker_out, &job_id_out, &line).await;
            }
        }
    });

    let last_error = Arc::new(Mutex::new(Option::<String>::None));
    let last_error_err = Arc::clone(&last_error);
    let state_err = Arc::clone(&state);
    let app_err = app.clone();
    let job_id_err = job_id.clone();
    let tracker_err = Arc::clone(&tracker);
    let stderr_task = tauri::async_runtime::spawn(async move {
        if let Some(err) = stderr {
            let mut reader = BufReader::new(err).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let parsed = parse_output_line(&line);
                if let ParsedLine::ErrorLine(msg) = &parsed {
                    *last_error_err.lock().await = Some(msg.clone());
                }
                handle_process_line(&app_err, &state_err, &tracker_err, &job_id_err, &line).await;
            }
        }
    });

    let mut cancel_reason: Option<CancelReason> = None;
    let exit_status = tokio::select! {
        res = child.wait() => Some(res),
        reason = &mut cancel_rx => {
            cancel_reason = reason.ok();
            let _ = child.kill().await;
            let _ = child.wait().await;
            None
        }
    };

    let _ = stdout_task.await;
    let _ = stderr_task.await;

    {
        let mut guard = state.lock().await;
        guard.cancel_senders.remove(&job_id);
    }

    if let Some(reason) = cancel_reason {
        let mut guard = state.lock().await;
        if let Some(job) = guard.jobs.iter_mut().find(|j| j.id == job_id) {
            match reason {
                CancelReason::Pause => {
                    job.status = JobStatus::Paused;
                    job.status_detail = "Paused".to_string();
                }
                CancelReason::Cancel => {
                    job.status = JobStatus::Canceled;
                    job.status_detail = "Canceled".to_string();
                }
            }
            job.speed = "—".to_string();
            job.eta = "—".to_string();
        }
        drop(guard);
        emit_queue(&app, &state, true).await;
        return;
    }

    match exit_status {
        Some(Ok(status)) if status.success() => {
            let missing_subtitles = tracker.lock().await.missing_subtitles;
            let completed_job = {
                let mut guard = state.lock().await;
                let mut found = None;
                if let Some(job) = guard.jobs.iter_mut().find(|j| j.id == job_id) {
                    job.status = JobStatus::Completed;
                    job.percent = 100.0;
                    job.speed = "—".to_string();
                    job.eta = "00:00".to_string();
                    job.status_detail = if missing_subtitles {
                        "Completed · No matching subtitles"
                    } else {
                        "Completed"
                    }.to_string();
                    found = Some(job.clone());
                }
                found
            };
            emit_queue(&app, &state, true).await;
            if let Some(job) = completed_job {
                record_history(&app, &job);
            }
        }
        Some(Ok(status)) => {
            let err_msg = last_error
                .lock()
                .await
                .clone()
                .unwrap_or_else(|| format!("yt-dlp exited with status {status}"));
            let failed_job = mark_job_error(&app, &state, &job_id, &err_msg).await;
            if let Some(job) = failed_job {
                record_history(&app, &job);
            }
        }
        Some(Err(e)) => {
            let failed_job =
                mark_job_error(&app, &state, &job_id, &format!("Process wait error: {e}")).await;
            if let Some(job) = failed_job {
                record_history(&app, &job);
            }
        }
        None => {}
    }
}

#[derive(Default)]
struct StreamTracker {
    missing_subtitles: bool,
    has_two_streams: bool,
    download_pass: u8,
}

fn map_postprocessor_detail(processor: &str) -> String {
    if processor.contains("ExtractAudio") {
        "Converting Audio".to_string()
    } else if processor.contains("EmbedThumbnail") || processor.contains("Metadata") {
        "Embedding Metadata".to_string()
    } else if processor.contains("EmbedSubtitle") {
        "Embedding Subtitles".to_string()
    } else if processor.contains("Merger")
        || processor.contains("VideoRemuxer")
        || processor.contains("Fixup")
    {
        "Merging with FFmpeg".to_string()
    } else {
        "Post-processing".to_string()
    }
}

async fn handle_process_line(
    app: &AppHandle,
    state: &Arc<Mutex<QueueState>>,
    tracker: &Arc<Mutex<StreamTracker>>,
    job_id: &str,
    line: &str,
) {
    let parsed = parse_output_line(line);
    if matches!(parsed, ParsedLine::Ignore) {
        return;
    }

    let (has_two_streams, download_pass) = {
        let mut t = tracker.lock().await;
        match &parsed {
            ParsedLine::NoSubtitles => {
                t.missing_subtitles = true;
                return;
            }
            ParsedLine::FormatPlan { is_two_stream } => {
                t.has_two_streams = *is_two_stream;
            }
            ParsedLine::Destination(_) => {
                t.download_pass = t.download_pass.saturating_add(1);
            }
            _ => {}
        }
        (t.has_two_streams, t.download_pass)
    };

    let mut should_emit = false;
    let mut force_emit = false;

    {
        let mut guard = state.lock().await;
        if let Some(job) = guard.jobs.iter_mut().find(|j| j.id == job_id) {
            if matches!(job.status, JobStatus::Paused | JobStatus::Canceled) {
                return;
            }
            match parsed {
                ParsedLine::FormatPlan { .. } => {}
                ParsedLine::Progress(p) => {
                    job.status = JobStatus::Downloading;
                    if has_two_streams {
                        if download_pass <= 1 {
                            job.percent = (p.percent * 0.85).clamp(0.0, 85.0);
                            job.status_detail = "Downloading Video".to_string();
                        } else {
                            job.percent = (85.0 + p.percent * 0.13).clamp(85.0, 98.0);
                            job.status_detail = "Downloading Audio".to_string();
                        }
                    } else {
                        job.percent = p.percent;
                        job.status_detail = "Downloading".to_string();
                    }
                    job.speed = p.speed;
                    job.eta = p.eta;
                    if p.total_size != "—" {
                        job.size_label = p.total_size;
                    }
                    should_emit = true;
                }
                ParsedLine::PostProcess { processor, status } => {
                    if status != "finished" {
                        job.status = JobStatus::Merging;
                        job.percent = job.percent.max(99.0);
                        job.status_detail = map_postprocessor_detail(&processor);
                        job.speed = "—".to_string();
                        job.eta = "—".to_string();
                        should_emit = true;
                        force_emit = true;
                    }
                }
                ParsedLine::MergingDestination(path) => {
                    job.status = JobStatus::Merging;
                    job.percent = job.percent.max(99.0);
                    job.status_detail = "Merging with FFmpeg".to_string();
                    job.speed = "—".to_string();
                    job.eta = "—".to_string();
                    job.output_path = Some(path);
                    should_emit = true;
                    force_emit = true;
                }
                ParsedLine::Merging(msg) => {
                    job.status = JobStatus::Merging;
                    job.percent = job.percent.max(99.0);
                    job.status_detail = map_postprocessor_detail(&msg);
                    job.speed = "—".to_string();
                    job.eta = "—".to_string();
                    should_emit = true;
                    force_emit = true;
                }
                ParsedLine::Destination(path) => {
                    job.output_path = Some(path);
                    job.status = JobStatus::Downloading;
                    job.status_detail = if has_two_streams {
                        if download_pass <= 1 {
                            "Downloading Video".to_string()
                        } else {
                            "Downloading Audio".to_string()
                        }
                    } else {
                        "Downloading".to_string()
                    };
                    should_emit = true;
                    force_emit = true;
                }
                ParsedLine::FinalFile(path) => {
                    job.output_path = Some(path);
                    should_emit = true;
                    force_emit = true;
                }
                ParsedLine::ErrorLine(msg) => {
                    job.error = Some(msg);
                }
                ParsedLine::NoSubtitles | ParsedLine::Ignore => {}
            }
        }
    }

    if should_emit {
        emit_queue(app, state, force_emit).await;
    }
}

async fn mark_job_error(
    app: &AppHandle,
    state: &Arc<Mutex<QueueState>>,
    job_id: &str,
    msg: &str,
) -> Option<DownloadJob> {
    let job_clone = {
        let mut guard = state.lock().await;
        let mut found = None;
        if let Some(job) = guard.jobs.iter_mut().find(|j| j.id == job_id) {
            job.status = JobStatus::Error;
            job.speed = "—".to_string();
            job.eta = "—".to_string();
            job.error = Some(msg.to_string());
            job.status_detail = "Failed".to_string();
            found = Some(job.clone());
        }
        found
    };
    emit_queue(app, state, true).await;
    job_clone
}

fn record_history(app: &AppHandle, job: &DownloadJob) {
    let mut history = load_history(app);
    let preset_str = serde_json::to_value(&job.request.preset)
        .ok()
        .and_then(|v| v.as_str().map(|s| s.to_string()))
        .unwrap_or_else(|| "best_mp4".to_string());

    let entry = HistoryEntry {
        id: job.id.clone(),
        url: job.request.url.clone(),
        title: job.title.clone(),
        uploader: job.uploader.clone(),
        thumbnail: job.thumbnail.clone(),
        preset: preset_str,
        output_path: job.output_path.clone(),
        output_dir: job.request.output_dir.clone(),
        file_size_label: if job.size_label == "—" {
            None
        } else {
            Some(job.size_label.clone())
        },
        status: match job.status {
            JobStatus::Completed => "completed".to_string(),
            _ => "error".to_string(),
        },
        error: job.error.clone(),
        created_at: job.created_at.clone(),
        completed_at: Utc::now().to_rfc3339(),
    };

    history.insert(0, entry);
    if history.len() > 200 {
        history.truncate(200);
    }
    let _ = save_history(app, &history);
    let _ = app.emit("history-updated", history);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ytdlp::args::{AudioFormat, DownloadPreset};

    fn sample_request() -> DownloadRequest {
        DownloadRequest {
            url: "https://example.com/video".to_string(),
            title: Some("Sample".to_string()),
            uploader: None,
            thumbnail: None,
            preset: DownloadPreset::BestMp4,
            audio_format: AudioFormat::Mp3,
            output_dir: "/tmp".to_string(),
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

    fn sample_job() -> DownloadJob {
        DownloadJob {
            id: "job-1".to_string(),
            request: sample_request(),
            title: "Sample".to_string(),
            uploader: None,
            thumbnail: None,
            status: JobStatus::Queued,
            percent: 0.0,
            speed: "—".to_string(),
            eta: "—".to_string(),
            size_label: "—".to_string(),
            status_detail: "Queued".to_string(),
            output_path: None,
            error: None,
            retry_browser: None,
            created_at: "2026-01-01T00:00:00Z".to_string(),
        }
    }

    #[test]
    fn browser_retry_only_applies_to_one_youtube_attempt() {
        let mut job = sample_job();
        job.status = JobStatus::Error;
        job.error = Some("[youtube] abc: Sign in to confirm you’re not a bot".into());
        job.request.url = "https://youtube.com.example.org/abc".into();
        assert!(job.prepare_retry(Some("chrome".into())).is_err());
        job.request.url = "https://youtu.be/abc".into();
        assert!(job.prepare_retry(Some("chrome:other-profile".into())).is_err());
        assert_eq!(job.status, JobStatus::Error);
        job.request.embed_subs = true;
        job.prepare_retry(Some("firefox".into())).unwrap();
        assert_eq!(job.status, JobStatus::Queued);
        assert!(job.prepare_retry(Some("chrome".into())).is_err());
        let attempt = job.take_attempt();
        assert!(attempt.embed_subs);
        assert_eq!(attempt.cookies_from_browser.as_deref(), Some("firefox"));
        assert!(job.take_attempt().cookies_from_browser.is_none());
    }

    #[tokio::test]
    async fn queue_state_transitions_work() {
        let state = Arc::new(Mutex::new(QueueState::default()));
        let job = sample_job();
        state.lock().await.jobs.push(job);

        {
            let mut g = state.lock().await;
            g.jobs[0].status = JobStatus::Paused;
        }
        assert_eq!(state.lock().await.jobs[0].status, JobStatus::Paused);

        {
            let mut g = state.lock().await;
            g.jobs[0].status = JobStatus::Completed;
            g.jobs[0].percent = 100.0;
        }
        assert_eq!(state.lock().await.jobs[0].status, JobStatus::Completed);
        assert_eq!(state.lock().await.jobs[0].percent, 100.0);
    }
}
