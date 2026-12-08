import { FolderOpen, Film, Music, Sparkles, Monitor } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { FILENAME_TEMPLATES } from '@/lib/formats';
import { cn } from '@/lib/utils';
import type { AudioFormat, DownloadPreset } from '@/types/ipc';

interface SimpleControlsProps {
  preset: DownloadPreset;
  audioFormat: AudioFormat;
  outputDir: string;
  filenameTemplate: string;
  onPresetChange: (preset: DownloadPreset) => void;
  onAudioFormatChange: (fmt: AudioFormat) => void;
  onPickOutputDir: () => void;
  onTemplateChange: (tpl: string) => void;
}

const PRESETS: Array<{
  id: DownloadPreset;
  title: string;
  subtitle: string;
  icon: typeof Film;
}> = [
  { id: 'best_mp4', title: 'Best Video + Audio', subtitle: 'QuickTime MP4 (H.264)', icon: Sparkles },
  { id: 'mp4_1080p', title: '1080p MP4', subtitle: 'Balanced H.264 HD', icon: Monitor },
  { id: 'audio_only', title: 'Audio Only', subtitle: 'MP3 / M4A / FLAC', icon: Music },
  { id: 'best_raw', title: 'Best Raw Quality', subtitle: 'VP9 / AV1 (MKV/WebM)', icon: Film },
];

export function SimpleControls({
  preset,
  audioFormat,
  outputDir,
  filenameTemplate,
  onPresetChange,
  onAudioFormatChange,
  onPickOutputDir,
  onTemplateChange,
}: SimpleControlsProps) {
  const isKnownTemplate = FILENAME_TEMPLATES.some((t) => t.value === filenameTemplate);

  return (
    <div className="space-y-4">
      <div>
        <span className="mb-2 block text-[13px] font-medium text-[var(--text-secondary)]">
          Quick Preset
        </span>
        <div
          role="radiogroup"
          aria-label="Download preset"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {PRESETS.map((item) => {
            const Icon = item.icon;
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onPresetChange(item.id)}
                className={cn(
                  'btn-press flex flex-col items-start gap-1.5 rounded-[11px] border p-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-active)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                )}
              >
                <Icon
                  className={cn(
                    'h-[17px] w-[17px]',
                    active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                  )}
                />
                <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  {item.title}
                </span>
                <span className="text-[12px] text-[var(--text-secondary)]">{item.subtitle}</span>
              </button>
            );
          })}
        </div>

        {preset === 'audio_only' && (
          <div className="mt-3 flex items-center gap-2">
            <span className="text-[13px] text-[var(--text-secondary)]">Audio format:</span>
            <div className="inline-flex rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              {(['mp3', 'm4a', 'flac'] as AudioFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onAudioFormatChange(fmt)}
                  className={cn(
                    'rounded-[6px] px-3 py-1 text-[12.5px] font-medium uppercase transition-colors cursor-pointer',
                    audioFormat === fmt
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
            Save To Folder
          </label>
          <div className="flex items-center gap-2">
            <div
              title={outputDir}
              className="flex h-9 flex-1 items-center truncate rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)]"
            >
              <span className="truncate">{outputDir || 'Default Downloads'}</span>
            </div>
            <Button variant="secondary" size="md" onClick={onPickOutputDir}>
              <FolderOpen className="h-4 w-4" />
              <span>Choose…</span>
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
            Filename Template
          </label>
          <Select
            value={isKnownTemplate ? filenameTemplate : '__custom__'}
            onValueChange={(val) => {
              if (val !== '__custom__') onTemplateChange(val);
            }}
          >
            <SelectTrigger aria-label="Filename template">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILENAME_TEMPLATES.map((tpl) => (
                <SelectItem key={tpl.value} value={tpl.value}>
                  {tpl.label}
                </SelectItem>
              ))}
              {!isKnownTemplate && <SelectItem value="__custom__">Custom template</SelectItem>}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
