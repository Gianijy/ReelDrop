import * as React from 'react';
import { ClipboardPaste, Link2, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface UrlInputBarProps {
  url: string;
  isInspecting: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onUrlChange: (value: string) => void;
  onInspect: (urlOverride?: string) => void;
  onPasteClick: () => void;
}

export function UrlInputBar({
  url,
  isInspecting,
  inputRef,
  onUrlChange,
  onInspect,
  onPasteClick,
}: UrlInputBarProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && url.trim()) {
      e.preventDefault();
      onInspect();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').trim();
    if (pasted.startsWith('http://') || pasted.startsWith('https://')) {
      setTimeout(() => onInspect(pasted), 0);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor="media-url-input"
        className="text-[13px] font-medium text-[var(--text-secondary)]"
      >
        Media URL (Video, Playlist, or Channel)
      </label>
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Link2
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]"
          />
          <input
            ref={inputRef}
            id="media-url-input"
            type="url"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder="Paste a YouTube, Vimeo, Twitch, or any yt-dlp URL…"
            spellCheck={false}
            autoComplete="off"
            className="h-10 w-full rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-9 pr-8 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] shadow-2xs transition-colors focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--accent)_25%,transparent)]"
          />
          {url && (
            <button
              type="button"
              aria-label="Clear URL"
              onClick={() => onUrlChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <Button
          variant="secondary"
          size="lg"
          onClick={onPasteClick}
          title="Paste from Clipboard (Cmd/Ctrl+V)"
        >
          <ClipboardPaste className="h-3.5 w-3.5" />
          <span>Paste</span>
        </Button>

        <Button
          variant="secondary"
          size="lg"
          onClick={() => onInspect()}
          disabled={!url.trim() || isInspecting}
        >
          {isInspecting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          <span>{isInspecting ? 'Inspecting…' : 'Inspect'}</span>
        </Button>
      </div>
    </div>
  );
}
