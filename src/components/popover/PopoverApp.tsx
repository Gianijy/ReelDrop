import {
  ArrowUpRight,
  ClipboardPaste,
  Download,
  FolderOpen,
  FolderSearch,
  Loader2,
  Pause,
  Play,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import { isValidMediaUrl } from '@/lib/formats';
import { api, isTauriEnv } from '@/lib/tauri';
import { cn } from '@/lib/utils';
import type {
  AppSettings,
  AudioFormat,
  DownloadJob,
  DownloadPreset,
  MediaInfo,
} from '@/types/ipc';

export function PopoverApp() {
  const [url, setUrl] = useState('');
  const [preset, setPreset] = useState<DownloadPreset>('best_mp4');
  const [audioFormat, setAudioFormat] = useState<AudioFormat>('mp3');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [jobs, setJobs] = useState<DownloadJob[]>([]);
  const [pausedAll, setPausedAll] = useState(false);
  const [preview, setPreview] = useState<MediaInfo | null>(null);
  const [inspecting, setInspecting] = useState(false);

  useEffect(() => {
    if (!isTauriEnv()) return;
    api.getSettings().then((s) => {
      setSettings(s);
      setPreset(s.defaultPreset);
      setAudioFormat(s.defaultAudioFormat);
      document.documentElement.setAttribute('data-theme', s.theme);
    });
    api.getQueue().then(setJobs);
    api.getPausedAll().then(setPausedAll);

    const unsubs = [
      api.onQueueUpdated(setJobs),
      api.onSettingsUpdated((s) => {
        setSettings(s);
        document.documentElement.setAttribute('data-theme', s.theme);
      }),
      api.onPausedAllChanged(setPausedAll),
    ];

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        api.hidePopover();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unsubs.forEach((p) => p.then((fn) => fn()));
    };
  }, []);

  const inspectQuick = async (candidate: string) => {
    if (!isValidMediaUrl(candidate)) {
      setPreview(null);
      return;
    }
    setInspecting(true);
    try {
      const info = await api.inspectUrl(candidate);
      setPreview(info);
    } catch {
      setPreview(null);
    } finally {
      setInspecting(false);
    }
  };

  const handlePaste = async () => {
    const text = (await api.readClipboard()).trim();
    if (text) {
      setUrl(text);
      void inspectQuick(text);
    }
  };

  const handleDownload = async () => {
    if (!isValidMediaUrl(url) || !settings) return;
    await api.enqueueDownload({
      url: url.trim(),
      title: preview?.title ?? null,
      uploader: preview?.channel ?? preview?.uploader ?? null,
      thumbnail: preview?.thumbnail ?? null,
      preset,
      audioFormat,
      outputDir: settings.downloadDir,
      filenameTemplate: settings.defaultFilenameTemplate,
      customFormatId: null,
      writeSubs: false,
      embedSubs: false,
      subLangs: null,
      embedMetadata: false,
      embedThumbnail: false,
      sponsorblockRemove: [],
      splitChapters: false,
      cookiesFromBrowser: null,
      limitRate: null,
      extraArgs: null,
    });
    setUrl('');
    setPreview(null);
  };

  const visibleJobs = jobs.slice(0, 3);

  return (
    <div className="hig-material flex h-full w-full flex-col justify-between bg-[var(--bg-popover)] p-3.5 text-[var(--text-primary)] select-none">
      <div className="space-y-3">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-[6px] bg-[var(--accent)] text-white">
              <Download className="h-3 w-3" />
            </span>
            <span className="text-[13px] font-semibold tracking-tight">Quick Download</span>
          </div>
          <Button size="sm" variant="ghost" onClick={() => api.openMainWindow()}>
            <span>Open App</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </header>

        <div className="flex items-center gap-1.5">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text').trim();
              if (isValidMediaUrl(pasted)) {
                setTimeout(() => void inspectQuick(pasted), 0);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && isValidMediaUrl(url)) {
                void handleDownload();
              }
            }}
            placeholder="Paste video or playlist URL…"
            className="h-8 flex-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:outline-none"
          />
          <Button size="icon" variant="secondary" title="Paste URL" onClick={handlePaste}>
            <ClipboardPaste className="h-3.5 w-3.5" />
          </Button>
        </div>

        {(inspecting || preview) && (
          <div className="flex items-center gap-2.5 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
            {inspecting ? (
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                <span>Inspecting link…</span>
              </div>
            ) : (
              preview && (
                <>
                  {preview.thumbnail && (
                    <img
                      src={preview.thumbnail}
                      alt=""
                      className="h-10 w-16 shrink-0 rounded-[5px] object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium">{preview.title}</p>
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                      {preview.channel || preview.uploader}
                    </p>
                  </div>
                </>
              )
            )}
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'best_mp4' as const, label: 'Best MP4', audio: 'mp3' as const },
            { id: 'audio_only' as const, label: 'Audio MP3', audio: 'mp3' as const },
            { id: 'best_raw' as const, label: 'Best Quality', audio: 'mp3' as const },
          ].map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPreset(item.id);
                  setAudioFormat(item.audio);
                }}
                className={cn(
                  'btn-press rounded-[8px] border px-2 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={!isValidMediaUrl(url)}
          onClick={handleDownload}
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download Now</span>
        </Button>

        <div className="space-y-1.5">
          <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
            Recent Activity
          </span>
          {visibleJobs.length === 0 ? (
            <p className="rounded-[9px] border border-dashed border-[var(--border-subtle)] py-4 text-center text-[11.5px] text-[var(--text-tertiary)]">
              No active downloads
            </p>
          ) : (
            <div className="space-y-1.5">
              {visibleJobs.map((job) => (
                <div
                  key={job.id}
                  className="space-y-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11.5px] font-medium">{job.title}</span>
                    {job.status === 'completed' && job.outputPath ? (
                      <button
                        type="button"
                        onClick={() => api.revealFile(job.outputPath!)}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <FolderSearch className="inline h-3 w-3 mr-0.5" />
                        Reveal
                      </button>
                    ) : (
                      <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {job.percent.toFixed(0)}%
                      </span>
                    )}
                  </div>
                  <Progress
                    value={job.status === 'merging' ? 100 : job.percent}
                    tone={job.status === 'completed' ? 'success' : job.status === 'error' ? 'error' : 'accent'}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <footer className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5">
        <Button size="sm" variant="ghost" onClick={() => api.openDownloadsFolder()}>
          <FolderOpen className="h-3.5 w-3.5" />
          <span>Downloads</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => (pausedAll ? api.resumeAllDownloads() : api.pauseAllDownloads())}
        >
          {pausedAll ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          <span>{pausedAll ? 'Resume All' : 'Pause All'}</span>
        </Button>
      </footer>
    </div>
  );
}
