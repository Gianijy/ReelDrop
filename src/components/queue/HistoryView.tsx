import { CheckCircle2, AlertCircle, FolderSearch, History, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { HistoryEntry } from '@/types/ipc';

interface HistoryViewProps {
  entries: HistoryEntry[];
  onReveal: (path: string) => void;
  onRedownload: (url: string) => void;
  onRemoveItem: (id: string) => void;
  onClearHistory: () => void;
}

export function HistoryView({
  entries,
  onReveal,
  onRedownload,
  onRemoveItem,
  onClearHistory,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        (item.uploader?.toLowerCase().includes(q) ?? false)
    );
  }, [entries, query]);

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Download History
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[var(--text-secondary)] tabular-nums">
            {entries.length} saved {entries.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          disabled={entries.length === 0}
          onClick={onClearHistory}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Clear History</span>
        </Button>
      </div>

      {entries.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter history by title, channel, or URL…"
            aria-label="Filter download history"
            className="h-8 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div
          role="status"
          className="flex flex-1 flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/50 p-10 text-center"
        >
          <History className="h-10 w-10 text-[var(--text-tertiary)]" />
          <h2 className="mt-3 text-[14px] font-semibold text-[var(--text-primary)]">
            {entries.length === 0 ? 'No downloads yet' : 'No matching history items'}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Completed and failed downloads appear here for quick access.
          </p>
        </div>
      ) : (
        <div className="space-y-2 overflow-y-auto pr-1">
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                    {entry.title}
                  </h4>
                  {entry.status === 'completed' ? (
                    <Badge tone="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Completed
                    </Badge>
                  ) : (
                    <Badge tone="error">
                      <AlertCircle className="h-3 w-3" />
                      Failed
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-secondary)] tabular-nums">
                  {entry.uploader ? `${entry.uploader} • ` : ''}
                  {entry.fileSizeLabel ? `${entry.fileSizeLabel} • ` : ''}
                  {new Date(entry.completedAt).toLocaleString()}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {entry.outputPath && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onReveal(entry.outputPath!)}
                  >
                    <FolderSearch className="h-3.5 w-3.5" />
                    <span>Reveal</span>
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  title="Download again"
                  aria-label="Download again"
                  onClick={() => onRedownload(entry.url)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Remove"
                  aria-label="Remove history entry"
                  onClick={() => onRemoveItem(entry.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
