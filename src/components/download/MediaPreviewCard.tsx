import { AlertCircle, Film, ListVideo, RefreshCw, Subtitles, User } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatDuration, sortAndGroupFormats } from '@/lib/formats';
import type { MediaInfo } from '@/types/ipc';

interface MediaPreviewCardProps {
  info: MediaInfo | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function MediaPreviewCard({
  info,
  isLoading,
  error,
  onRetry,
}: MediaPreviewCardProps) {
  if (isLoading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Fetching media metadata"
        className="flex gap-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 animate-pulse"
      >
        <div className="h-24 w-42 shrink-0 rounded-[8px] bg-[var(--border-subtle)]" />
        <div className="flex flex-1 flex-col justify-center gap-2.5">
          <div className="h-4 w-3/4 rounded bg-[var(--border-subtle)]" />
          <div className="h-3 w-1/3 rounded bg-[var(--border-subtle)]" />
          <div className="flex gap-2">
            <div className="h-5 w-16 rounded-full bg-[var(--border-subtle)]" />
            <div className="h-5 w-20 rounded-full bg-[var(--border-subtle)]" />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start justify-between gap-3 rounded-[12px] border border-[color-mix(in_srgb,var(--status-error)_30%,transparent)] bg-[color-mix(in_srgb,var(--status-error)_8%,transparent)] p-4"
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-error)]" />
          <div className="space-y-0.5">
            <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Could not inspect URL
            </p>
            <p className="text-[13px] text-[var(--text-secondary)] break-all">{error}</p>
          </div>
        </div>
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  if (!info) {
    return (
      <div className="flex items-center gap-3 rounded-[12px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/60 px-4 py-4 text-[13px] text-[var(--text-secondary)]">
        <Film className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
        <span>
          Paste any video, playlist, or channel URL to preview its title, resolution options, and subtitles before downloading.
        </span>
      </div>
    );
  }

  const { muxed, videoOnly, audioOnly } = sortAndGroupFormats(info.formats);
  const maxHeight = Math.max(
    0,
    ...muxed.map((f) => f.height ?? 0),
    ...videoOnly.map((f) => f.height ?? 0)
  );

  return (
    <div className="flex gap-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
      <div className="relative h-24 w-42 shrink-0 overflow-hidden rounded-[8px] bg-[var(--border-subtle)]">
        {info.thumbnail ? (
          <img
            src={info.thumbnail}
            alt={info.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[var(--text-tertiary)]">
            <Film className="h-6 w-6" />
          </div>
        )}
        {info.duration != null && (
          <span className="absolute bottom-1.5 right-1.5 rounded-[5px] bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
            {formatDuration(info.duration)}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div>
          <h3 className="line-clamp-2 text-[15.5px] font-semibold leading-snug text-[var(--text-primary)]">
            {info.title}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[var(--text-secondary)]">
            {(info.channel || info.uploader) && (
              <span className="inline-flex items-center gap-1 truncate">
                <User className="h-3 w-3 shrink-0" />
                {info.channel || info.uploader}
              </span>
            )}
            {info.extractor && (
              <span className="text-[var(--text-tertiary)]">• {info.extractor}</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {info.isPlaylist && (
            <Badge tone="accent">
              <ListVideo className="h-3 w-3" />
              Playlist{info.playlistCount ? ` (${info.playlistCount})` : ''}
            </Badge>
          )}
          {maxHeight > 0 && (
            <Badge tone="neutral" className="tabular-nums">
              Up to {maxHeight}p
            </Badge>
          )}
          {audioOnly.length > 0 && (
            <Badge tone="neutral" className="tabular-nums">
              {audioOnly.length} audio tracks
            </Badge>
          )}
          {info.subtitles.length > 0 && (
            <Badge tone="neutral" className="tabular-nums">
              <Subtitles className="h-3 w-3" />
              {info.subtitles.length} subs
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
