import * as Collapsible from '@radix-ui/react-collapsible';
import { Check, ChevronDown, Copy, SlidersHorizontal, Terminal } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import {
  BROWSER_OPTIONS,
  SPONSORBLOCK_CATEGORIES,
  formatBytes,
  sortAndGroupFormats,
} from '@/lib/formats';
import { cn } from '@/lib/utils';
import type { MediaInfo } from '@/types/ipc';

export interface AdvancedOptionsState {
  customFormatId: string;
  writeSubs: boolean;
  embedSubs: boolean;
  subLangs: string;
  embedMetadata: boolean;
  embedThumbnail: boolean;
  sponsorblockRemove: string[];
  splitChapters: boolean;
  cookiesFromBrowser: string;
  limitRate: string;
  extraArgs: string;
  filenameTemplate: string;
}

interface AdvancedDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: AdvancedOptionsState;
  onChange: (patch: Partial<AdvancedOptionsState>) => void;
  mediaInfo: MediaInfo | null;
  commandPreview: string;
}

export function AdvancedDrawer({
  open,
  onOpenChange,
  options,
  onChange,
  mediaInfo,
  commandPreview,
}: AdvancedDrawerProps) {
  const [copied, setCopied] = useState(false);
  const grouped = sortAndGroupFormats(mediaInfo?.formats ?? []);

  const toggleSponsorBlock = (cat: string) => {
    const exists = options.sponsorblockRemove.includes(cat);
    const next = exists
      ? options.sponsorblockRemove.filter((c) => c !== cat)
      : [...options.sponsorblockRemove, cat];
    onChange({ sponsorblockRemove: next });
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(commandPreview);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <Collapsible.Root
      open={open}
      onOpenChange={onOpenChange}
      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <Collapsible.Trigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between px-4 py-3 text-left text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-[12px] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" />
            Advanced Options &amp; Command Preview
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-[var(--text-tertiary)] transition-transform duration-150',
              open && 'rotate-180'
            )}
          />
        </button>
      </Collapsible.Trigger>

      <Collapsible.Content className="border-t border-[var(--border-subtle)] p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="block text-[12.5px] font-medium text-[var(--text-secondary)]">
              Stream Format (-f)
            </label>
            <Select
              value={options.customFormatId || '__auto__'}
              onValueChange={(v) =>
                onChange({ customFormatId: v === '__auto__' ? '' : v })
              }
            >
              <SelectTrigger aria-label="Stream format">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__auto__">Auto (from Quick Preset)</SelectItem>
                {grouped.muxed.map((f) => (
                  <SelectItem key={`m-${f.formatId}`} value={f.formatId}>
                    {f.resolution} • {f.ext} ({f.formatId}) {f.filesize ? `• ${formatBytes(f.filesize)}` : ''}
                  </SelectItem>
                ))}
                {grouped.videoOnly.map((f) => (
                  <SelectItem key={`v-${f.formatId}`} value={`${f.formatId}+ba/b`}>
                    {f.resolution} {f.fps ? `${Math.round(f.fps)}fps` : ''} • {f.ext} video+best audio ({f.formatId})
                  </SelectItem>
                ))}
                {grouped.audioOnly.map((f) => (
                  <SelectItem key={`a-${f.formatId}`} value={f.formatId}>
                    Audio • {f.ext} {f.tbr ? `${Math.round(f.tbr)}kbps` : ''} ({f.formatId})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Browser Cookies (--cookies-from-browser)
            </label>
            <Select
              value={options.cookiesFromBrowser || 'none'}
              onValueChange={(v) => onChange({ cookiesFromBrowser: v })}
            >
              <SelectTrigger aria-label="Browser cookies">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BROWSER_OPTIONS.map((b) => (
                  <SelectItem key={b.value} value={b.value}>
                    {b.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="custom-template-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Output Template (-o)
            </label>
            <input
              id="custom-template-input"
              type="text"
              value={options.filenameTemplate}
              onChange={(e) => onChange({ filenameTemplate: e.target.value })}
              className="h-8 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="limit-rate-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Rate Limit (--limit-rate)
            </label>
            <input
              id="limit-rate-input"
              type="text"
              value={options.limitRate}
              onChange={(e) => onChange({ limitRate: e.target.value })}
              placeholder="e.g. 5M or 500K"
              className="h-8 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className="flex items-center justify-between rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 cursor-pointer">
            <span className="text-xs font-medium">Download Subtitles (--write-subs)</span>
            <Switch
              checked={options.writeSubs}
              onCheckedChange={(checked) => onChange({ writeSubs: checked })}
            />
          </label>
          <label className="flex items-center justify-between rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 cursor-pointer">
            <span className="text-xs font-medium">Embed Subtitles (--embed-subs)</span>
            <Switch
              checked={options.embedSubs}
              onCheckedChange={(checked) => onChange({ embedSubs: checked })}
            />
          </label>
          <label className="flex items-center justify-between rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 cursor-pointer">
            <span className="text-xs font-medium">Embed Metadata (--embed-metadata)</span>
            <Switch
              checked={options.embedMetadata}
              onCheckedChange={(checked) => onChange({ embedMetadata: checked })}
            />
          </label>
          <label className="flex items-center justify-between rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 cursor-pointer">
            <span className="text-xs font-medium">Embed Thumbnail (--embed-thumbnail)</span>
            <Switch
              checked={options.embedThumbnail}
              onCheckedChange={(checked) => onChange({ embedThumbnail: checked })}
            />
          </label>
          <label className="flex items-center justify-between rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 cursor-pointer">
            <span className="text-xs font-medium">Split Chapters (--split-chapters)</span>
            <Switch
              checked={options.splitChapters}
              onCheckedChange={(checked) => onChange({ splitChapters: checked })}
            />
          </label>
          <div className="flex items-center gap-2 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5">
            <label htmlFor="sub-langs-input" className="text-xs font-medium whitespace-nowrap">
              Subtitle languages
            </label>
            <input
              id="sub-langs-input"
              type="text"
              value={options.subLangs}
              onChange={(e) => onChange({ subLangs: e.target.value })}
              placeholder="Auto (English first)"
              title="Leave blank for one track, including automatic captions. Or enter codes like en,ja."
              className="h-6 w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[var(--text-secondary)]">
            SponsorBlock Remove (--sponsorblock-remove)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SPONSORBLOCK_CATEGORIES.map((cat) => {
              const selected = options.sponsorblockRemove.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleSponsorBlock(cat.id)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                    selected
                      ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="extra-args-input"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Extra CLI Flags (optional, e.g. --postprocessor-args)
          </label>
          <input
            id="extra-args-input"
            type="text"
            value={options.extraArgs}
            onChange={(e) => onChange({ extraArgs: e.target.value })}
            placeholder='--postprocessor-args "ffmpeg:-af loudnorm"'
            className="h-8 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Terminal className="h-3.5 w-3.5" />
              Generated Command Preview
            </span>
            <Button size="sm" variant="ghost" onClick={handleCopyCommand}>
              {copied ? <Check className="h-3 w-3 text-[var(--status-success)]" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </Button>
          </div>
          <pre className="overflow-x-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)] select-all whitespace-pre-wrap break-all">
            {commandPreview}
          </pre>
        </div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
