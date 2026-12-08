import { CheckCircle2, Download, FolderOpen, RefreshCw, AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Progress } from '@/components/ui/Progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { FILENAME_TEMPLATES } from '@/lib/formats';
import type {
  AppSettings,
  BinaryDownloadProgress,
  BinaryInfo,
  BinaryStatus,
  DownloadPreset,
} from '@/types/ipc';

interface SettingsViewProps {
  settings: AppSettings;
  binaryStatus: BinaryStatus | null;
  downloadProgress: BinaryDownloadProgress | null;
  onUpdateSettings: (next: AppSettings) => void;
  onPickDefaultFolder: () => Promise<void>;
  onRefreshBinaries: () => void;
  onUpdateYtdlp: () => Promise<void>;
  onDownloadFfmpeg: () => Promise<void>;
}

function BinaryRow({
  label,
  info,
  actionLabel,
  busy,
  onAction,
}: {
  label: string;
  info?: BinaryInfo;
  actionLabel: string;
  busy: boolean;
  onAction: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-primary)]">{label}</span>
          {info?.found ? (
            <Badge tone="success">
              <CheckCircle2 className="h-3 w-3" />
              {info.version || 'Installed'}
            </Badge>
          ) : (
            <Badge tone="warning">
              <AlertTriangle className="h-3 w-3" />
              Missing
            </Badge>
          )}
          {info?.found && <Badge tone="neutral">{info.source}</Badge>}
        </div>
        <p className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
          {info?.path || 'Not detected on PATH or managed bin folder'}
        </p>
      </div>

      <Button variant="secondary" size="sm" disabled={busy} onClick={onAction}>
        <Download className="h-3.5 w-3.5" />
        <span>{busy ? 'Working…' : actionLabel}</span>
      </Button>
    </div>
  );
}

export function SettingsView({
  settings,
  binaryStatus,
  downloadProgress,
  onUpdateSettings,
  onPickDefaultFolder,
  onRefreshBinaries,
  onUpdateYtdlp,
  onDownloadFfmpeg,
}: SettingsViewProps) {
  const [updatingYtdlp, setUpdatingYtdlp] = useState(false);
  const [downloadingFfmpeg, setDownloadingFfmpeg] = useState(false);
  const [isPickingFolder, setIsPickingFolder] = useState(false);
  const [depError, setDepError] = useState<string | null>(null);

  const handleBrowseFolder = async () => {
    if (isPickingFolder) return;
    setIsPickingFolder(true);
    try {
      await onPickDefaultFolder();
    } finally {
      setIsPickingFolder(false);
    }
  };

  const handleUpdateYtdlp = async () => {
    setDepError(null);
    setUpdatingYtdlp(true);
    try {
      await onUpdateYtdlp();
    } catch (e) {
      setDepError(String(e));
    } finally {
      setUpdatingYtdlp(false);
    }
  };

  const handleDownloadFfmpeg = async () => {
    setDepError(null);
    setDownloadingFfmpeg(true);
    try {
      await onDownloadFfmpeg();
    } catch (e) {
      setDepError(String(e));
    } finally {
      setDownloadingFfmpeg(false);
    }
  };

  return (
    <div className="space-y-6 overflow-y-auto pr-1">
      <div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-0.5 text-[13.5px] text-[var(--text-secondary)]">
          Configure default download behavior, appearance, and bundled engines.
        </p>
      </div>

      <section className="space-y-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">General</h2>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-medium text-[var(--text-secondary)]">
              Default Download Folder
            </label>
            <div className="flex items-center gap-2">
              <div className="flex h-9 flex-1 items-center truncate rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px]">
                <span className="truncate">{settings.downloadDir}</span>
              </div>
              <Button
                variant="secondary"
                size="md"
                disabled={isPickingFolder}
                onClick={handleBrowseFolder}
              >
                <FolderOpen className="h-4 w-4" />
                <span>{isPickingFolder ? 'Opening…' : 'Browse…'}</span>
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Appearance
            </label>
            <Select
              value={settings.theme}
              onValueChange={(theme) =>
                onUpdateSettings({ ...settings, theme: theme as AppSettings['theme'] })
              }
            >
              <SelectTrigger aria-label="Appearance theme">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="system">System (Match OS)</SelectItem>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Default Quick Preset
            </label>
            <Select
              value={settings.defaultPreset}
              onValueChange={(v) =>
                onUpdateSettings({ ...settings, defaultPreset: v as DownloadPreset })
              }
            >
              <SelectTrigger aria-label="Default preset">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="best_mp4">Best Video + Audio (MP4)</SelectItem>
                <SelectItem value="mp4_1080p">1080p MP4</SelectItem>
                <SelectItem value="audio_only">Audio Only</SelectItem>
                <SelectItem value="best_raw">Best Available Raw</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Max Concurrent Downloads
            </label>
            <Select
              value={String(settings.maxConcurrentDownloads)}
              onValueChange={(v) =>
                onUpdateSettings({ ...settings, maxConcurrentDownloads: Number(v) })
              }
            >
              <SelectTrigger aria-label="Max concurrent downloads">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} parallel {n === 1 ? 'download' : 'downloads'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Default Filename Template
            </label>
            <Select
              value={settings.defaultFilenameTemplate}
              onValueChange={(v) =>
                onUpdateSettings({ ...settings, defaultFilenameTemplate: v })
              }
            >
              <SelectTrigger aria-label="Default filename template">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILENAME_TEMPLATES.map((tpl) => (
                  <SelectItem key={tpl.value} value={tpl.value}>
                    {tpl.label} ({tpl.value})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <label className="flex items-center justify-between rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 cursor-pointer">
          <div>
            <p className="text-[13px] font-medium text-[var(--text-primary)]">
              Keep running in Menu Bar / System Tray when closed
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Closing the main window hides it instead of quitting active downloads.
            </p>
          </div>
          <Switch
            checked={settings.closeToTray}
            onCheckedChange={(checked) =>
              onUpdateSettings({ ...settings, closeToTray: checked })
            }
          />
        </label>
      </section>

      <section className="space-y-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Dependencies &amp; Updates
            </h2>
            <p className="text-[12.5px] text-[var(--text-secondary)]">
              Managed binaries live in{' '}
              <span className="font-mono">{binaryStatus?.managedDir || 'app data'}</span>
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onRefreshBinaries}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Re-scan</span>
          </Button>
        </div>

        <div className="space-y-2">
          <BinaryRow
            label="yt-dlp"
            info={binaryStatus?.ytDlp}
            actionLabel={binaryStatus?.ytDlp.found ? 'Update yt-dlp' : 'Install yt-dlp'}
            busy={updatingYtdlp}
            onAction={handleUpdateYtdlp}
          />
          <BinaryRow
            label="ffmpeg"
            info={binaryStatus?.ffmpeg}
            actionLabel={binaryStatus?.ffmpeg.found ? 'Reinstall ffmpeg' : 'Install ffmpeg'}
            busy={downloadingFfmpeg}
            onAction={handleDownloadFfmpeg}
          />
        </div>

        {downloadProgress && downloadProgress.status === 'downloading' && (
          <div className="space-y-1 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
            <div className="flex justify-between text-xs text-[var(--text-secondary)] tabular-nums">
              <span>Downloading {downloadProgress.binary}…</span>
              <span>{downloadProgress.percent.toFixed(0)}%</span>
            </div>
            <Progress value={downloadProgress.percent} />
          </div>
        )}

        {depError && (
          <p role="alert" className="text-xs text-[var(--status-error)]">
            {depError}
          </p>
        )}
      </section>
    </div>
  );
}
