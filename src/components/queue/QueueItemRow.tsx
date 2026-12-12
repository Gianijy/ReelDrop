import { useState } from 'react';
import { BROWSER_OPTIONS } from '@/lib/formats';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Film,
  FolderSearch,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import type { DownloadJob, JobStatus } from '@/types/ipc';

interface QueueItemRowProps {
  job: DownloadJob;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string, browser?: string) => Promise<void>;
  onRemove: (id: string) => void;
  onReveal: (path: string) => void;
}

function needsYouTubeSignIn(job: DownloadJob) {
  if (job.status !== 'error' || !/sign in to confirm/i.test(job.error ?? '')) return false;
  try {
    const { protocol, hostname } = new URL(job.request.url);
    return ['http:', 'https:'].includes(protocol) &&
      (hostname === 'youtu.be' || hostname === 'youtube.com' || hostname.endsWith('.youtube.com'));
  } catch {
    return false;
  }
}

function SignInRetry({ job, onRetry }: Pick<QueueItemRowProps, 'job' | 'onRetry'>) {
  const [browser, setBrowser] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const retry = async () => {
    if (!browser || pending) return;
    setPending(true);
    setError('');
    try {
      await onRetry(job.id, browser);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-2 rounded-lg bg-[var(--bg-surface)] p-3 text-[12.5px]">
      <p className="font-semibold">YouTube needs you to sign in</p>
      <p className="text-[var(--text-secondary)]">
        Open this video in your browser and complete YouTube’s verification. Choose that browser
        below to let yt-dlp read its cookies for this attempt only.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Signed-in browser"
          className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2"
          value={browser}
          disabled={pending}
          onChange={(event) => setBrowser(event.target.value)}
        >
          <option value="">Choose browser…</option>
          {BROWSER_OPTIONS.filter((b) => b.value !== 'none').map((b) => (
            <option key={b.value} value={b.value}>{b.label}</option>
          ))}
        </select>
        <Button size="sm" variant="primary" disabled={!browser || pending} onClick={retry}>
          Retry with cookies
        </Button>
      </div>
      {error && <p role="alert" className="text-[var(--status-error)]">{error}</p>}
      <details className="text-[var(--text-secondary)]">
        <summary className="cursor-pointer">Error details</summary>
        <p className="mt-1 break-words">{job.error}</p>
      </details>
    </div>
  );
}

function StatusBadge({ status, detail }: { status: JobStatus; detail: string }) {
  switch (status) {
    case 'fetching_info':
      return (
        <Badge tone="accent">
          <Loader2 className="h-3 w-3 animate-spin" />
          Fetching Info
        </Badge>
      );
    case 'queued':
      return (
        <Badge tone="neutral">
          <Clock className="h-3 w-3" />
          Queued
        </Badge>
      );
    case 'downloading':
      return (
        <Badge tone="accent">
          <Loader2 className="h-3 w-3 animate-spin" />
          {detail || 'Downloading'}
        </Badge>
      );
    case 'merging':
      return (
        <Badge tone="warning">
          <Loader2 className="h-3 w-3 animate-spin" />
          {detail || 'Merging with FFmpeg'}
        </Badge>
      );
    case 'completed':
      return (
        <Badge tone="success">
          <CheckCircle2 className="h-3 w-3" />
          {detail || 'Completed'}
        </Badge>
      );
    case 'paused':
      return (
        <Badge tone="warning">
          <Pause className="h-3 w-3" />
          Paused
        </Badge>
      );
    case 'canceled':
      return (
        <Badge tone="neutral">
          <XCircle className="h-3 w-3" />
          Canceled
        </Badge>
      );
    case 'error':
      return (
        <Badge tone="error">
          <AlertCircle className="h-3 w-3" />
          Error
        </Badge>
      );
  }
}

export function QueueItemRow({
  job,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onRemove,
  onReveal,
}: QueueItemRowProps) {
  const signIn = needsYouTubeSignIn(job);
  const isActive =
    job.status === 'fetching_info' ||
    job.status === 'queued' ||
    job.status === 'downloading' ||
    job.status === 'merging';

  const progressTone =
    job.status === 'completed'
      ? 'success'
      : job.status === 'error'
        ? 'error'
        : job.status === 'merging' || job.status === 'paused'
          ? 'warning'
          : 'accent';

  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="h-11 w-18 shrink-0 overflow-hidden rounded-[6px] bg-[var(--bg-surface)]">
            {job.thumbnail ? (
              <img src={job.thumbnail} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[var(--text-tertiary)]">
                <Film className="h-4 w-4" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-[14.5px] font-semibold text-[var(--text-primary)]">
              {job.title}
            </h4>
            <p className="truncate text-[12.5px] text-[var(--text-secondary)]">
              {job.uploader || job.request.url}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <StatusBadge status={job.status} detail={job.statusDetail} />

          {isActive && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Pause download"
              title="Pause"
              onClick={() => onPause(job.id)}
            >
              <Pause className="h-3.5 w-3.5" />
            </Button>
          )}
          {job.status === 'paused' && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Resume download"
              title="Resume"
              onClick={() => onResume(job.id)}
            >
              <Play className="h-3.5 w-3.5" />
            </Button>
          )}
          {(isActive || job.status === 'paused') && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Cancel download"
              title="Cancel"
              onClick={() => onCancel(job.id)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
          {(job.status === 'error' || job.status === 'canceled') && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Retry download"
              title="Retry"
              onClick={() => onRetry(job.id)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          )}
          {job.status === 'completed' && job.outputPath && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onReveal(job.outputPath!)}
            >
              <FolderSearch className="h-3.5 w-3.5" />
              <span>Reveal</span>
            </Button>
          )}
          {!isActive && (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Remove from queue"
              title="Remove"
              onClick={() => onRemove(job.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Progress value={job.percent} tone={progressTone} />
        <div className="flex items-center justify-between text-[12.5px] text-[var(--text-secondary)] tabular-nums">
          <div className="flex items-center gap-3">
            <span className="font-medium text-[var(--text-primary)]">
              {job.percent.toFixed(1)}%
            </span>
            <span>{job.speed}</span>
            <span>ETA {job.eta}</span>
            <span>{job.sizeLabel}</span>
          </div>
          {job.error && !signIn && (
            <span className="max-w-[55%] truncate text-[var(--status-error)]" title={job.error}>
              {job.error}
            </span>
          )}
        </div>
      </div>
      {signIn && <SignInRetry job={job} onRetry={onRetry} />}
    </div>
  );
}
