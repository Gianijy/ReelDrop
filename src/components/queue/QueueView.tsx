import { ListOrdered, Pause, Play, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { QueueItemRow } from '@/components/queue/QueueItemRow';
import type { DownloadJob } from '@/types/ipc';

interface QueueViewProps {
  jobs: DownloadJob[];
  pausedAll: boolean;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onClearFinished: () => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string, browser?: string) => Promise<void>;
  onRemove: (id: string) => void;
  onReveal: (path: string) => void;
  onGoToDownload: () => void;
}

export function QueueView({
  jobs,
  pausedAll,
  onPauseAll,
  onResumeAll,
  onClearFinished,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onRemove,
  onReveal,
  onGoToDownload,
}: QueueViewProps) {
  const hasFinished = jobs.some(
    (j) => j.status === 'completed' || j.status === 'canceled' || j.status === 'error'
  );

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Download Queue
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[var(--text-secondary)] tabular-nums">
            {jobs.length} {jobs.length === 1 ? 'item' : 'items'} in session
          </p>
        </div>

        <div className="flex items-center gap-2">
          {pausedAll ? (
            <Button variant="primary" size="sm" onClick={onResumeAll}>
              <Play className="h-3.5 w-3.5" />
              <span>Resume All</span>
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              disabled={jobs.length === 0}
              onClick={onPauseAll}
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause All</span>
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            disabled={!hasFinished}
            onClick={onClearFinished}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Finished</span>
          </Button>
        </div>
      </div>

      {jobs.length === 0 ? (
        <div
          role="status"
          className="flex flex-1 flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/50 p-10 text-center"
        >
          <ListOrdered className="h-10 w-10 text-[var(--text-tertiary)]" />
          <h2 className="mt-3 text-[14px] font-semibold text-[var(--text-primary)]">
            Queue is empty
          </h2>
          <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">
            Paste a link in Download or use the Menu Bar popover to start downloading.
          </p>
          <Button className="mt-4" variant="primary" size="md" onClick={onGoToDownload}>
            New Download
          </Button>
        </div>
      ) : (
        <div className="space-y-2.5 overflow-y-auto pr-1">
          {jobs.map((job) => (
            <QueueItemRow
              key={job.id}
              job={job}
              onPause={onPause}
              onResume={onResume}
              onCancel={onCancel}
              onRetry={onRetry}
              onRemove={onRemove}
              onReveal={onReveal}
            />
          ))}
        </div>
      )}
    </div>
  );
}
