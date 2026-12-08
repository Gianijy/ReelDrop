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
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
  onReveal: (path: string) => void;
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
          Completed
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
          {job.error && (
            <span className="max-w-[55%] truncate text-[var(--status-error)]" title={job.error}>
              {job.error}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
