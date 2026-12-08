import { Download } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar, type NavTab } from '@/components/Sidebar';
import {
  AdvancedDrawer,
  type AdvancedOptionsState,
} from '@/components/download/AdvancedDrawer';
import { MediaPreviewCard } from '@/components/download/MediaPreviewCard';
import { SimpleControls } from '@/components/download/SimpleControls';
import { UrlInputBar } from '@/components/download/UrlInputBar';
import { HistoryView } from '@/components/queue/HistoryView';
import { QueueView } from '@/components/queue/QueueView';
import { SettingsView } from '@/components/settings/SettingsView';
import { Button } from '@/components/ui/Button';
import { FolderPickerDialog } from '@/components/ui/FolderPickerDialog';
import { isValidMediaUrl } from '@/lib/formats';
import { api, isTauriEnv } from '@/lib/tauri';
import type {
  AppSettings,
  AudioFormat,
  BinaryDownloadProgress,
  BinaryStatus,
  DownloadJob,
  DownloadPreset,
  DownloadRequest,
  HistoryEntry,
  MediaInfo,
} from '@/types/ipc';

const DEFAULT_SETTINGS: AppSettings = {
  downloadDir: '',
  defaultPreset: 'best_mp4',
  defaultAudioFormat: 'mp3',
  defaultFilenameTemplate: '%(title)s.%(ext)s',
  maxConcurrentDownloads: 3,
  theme: 'system',
  closeToTray: true,
};

function isMacOS(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function MainApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('download');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [binaryStatus, setBinaryStatus] = useState<BinaryStatus | null>(null);
  const [binProgress, setBinProgress] = useState<BinaryDownloadProgress | null>(null);
  const [queue, setQueue] = useState<DownloadJob[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [folderPicker, setFolderPicker] = useState<{
    open: boolean;
    target: 'output' | 'default';
    initialPath: string;
  }>({
    open: false,
    target: 'output',
    initialPath: '',
  });
  const [pausedAll, setPausedAll] = useState(false);

  // Download form state
  const [url, setUrl] = useState('');
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [preset, setPreset] = useState<DownloadPreset>('best_mp4');
  const [audioFormat, setAudioFormat] = useState<AudioFormat>('mp3');
  const [outputDir, setOutputDir] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advanced, setAdvanced] = useState<AdvancedOptionsState>({
    customFormatId: '',
    writeSubs: false,
    embedSubs: false,
    subLangs: 'en.*',
    embedMetadata: false,
    embedThumbnail: false,
    sponsorblockRemove: [],
    splitChapters: false,
    cookiesFromBrowser: 'none',
    limitRate: '',
    extraArgs: '',
    filenameTemplate: '%(title)s.%(ext)s',
  });
  const [commandPreview, setCommandPreview] = useState('yt-dlp <url>');
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null);

  const urlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    if (!isTauriEnv()) return;

    api.getSettings().then((s) => {
      setSettings(s);
      setPreset(s.defaultPreset);
      setAudioFormat(s.defaultAudioFormat);
      setOutputDir(s.downloadDir);
      setAdvanced((prev) => ({
        ...prev,
        filenameTemplate: s.defaultFilenameTemplate,
      }));
    });
    api.getBinaryStatus().then(setBinaryStatus).catch(() => {});
    api.getQueue().then(setQueue).catch(() => {});
    api.getHistory().then(setHistory).catch(() => {});
    api.getPausedAll().then(setPausedAll).catch(() => {});

    const unsubs = [
      api.onQueueUpdated(setQueue),
      api.onHistoryUpdated(setHistory),
      api.onSettingsUpdated(setSettings),
      api.onPausedAllChanged(setPausedAll),
      api.onOpenSettings(() => setActiveTab('settings')),
      api.onBinaryDownloadProgress(setBinProgress),
    ];

    return () => {
      unsubs.forEach((p) => p.then((fn) => fn()));
    };
  }, []);

  const currentRequest: DownloadRequest = useMemo(
    () => ({
      url: url.trim() || '<url>',
      title: mediaInfo?.title ?? null,
      uploader: mediaInfo?.channel ?? mediaInfo?.uploader ?? null,
      thumbnail: mediaInfo?.thumbnail ?? null,
      preset,
      audioFormat,
      outputDir: outputDir || settings.downloadDir,
      filenameTemplate: advanced.filenameTemplate,
      customFormatId: advanced.customFormatId || null,
      writeSubs: advanced.writeSubs,
      embedSubs: advanced.embedSubs,
      subLangs: advanced.subLangs || null,
      embedMetadata: advanced.embedMetadata,
      embedThumbnail: advanced.embedThumbnail,
      sponsorblockRemove: advanced.sponsorblockRemove,
      splitChapters: advanced.splitChapters,
      cookiesFromBrowser:
        advanced.cookiesFromBrowser === 'none' ? null : advanced.cookiesFromBrowser,
      limitRate: advanced.limitRate || null,
      extraArgs: advanced.extraArgs || null,
    }),
    [url, mediaInfo, preset, audioFormat, outputDir, settings.downloadDir, advanced]
  );

  useEffect(() => {
    if (!isTauriEnv()) return;
    let cancelled = false;
    api
      .previewCommand(currentRequest)
      .then((cmd) => {
        if (!cancelled) setCommandPreview(cmd);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentRequest]);

  const handleInspect = useCallback(
    async (overrideUrl?: string) => {
      const target = (overrideUrl ?? url).trim();
      if (!isValidMediaUrl(target)) {
        setInspectError('Please enter a valid http:// or https:// media URL.');
        return;
      }
      setInspectError(null);
      setIsInspecting(true);
      try {
        const info = await api.inspectUrl(
          target,
          advanced.cookiesFromBrowser === 'none' ? null : advanced.cookiesFromBrowser
        );
        setMediaInfo(info);
      } catch (err) {
        setMediaInfo(null);
        setInspectError(String(err));
      } finally {
        setIsInspecting(false);
      }
    },
    [url, advanced.cookiesFromBrowser]
  );

  const handlePasteClick = useCallback(async () => {
    const text = (await api.readClipboard()).trim();
    if (!text) return;
    setUrl(text);
    if (isValidMediaUrl(text)) {
      void handleInspect(text);
    }
  }, [handleInspect]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      if (e.key === ',') {
        e.preventDefault();
        setActiveTab('settings');
      } else if (e.key === '1') {
        e.preventDefault();
        setActiveTab('download');
      } else if (e.key === '2') {
        e.preventDefault();
        setActiveTab('queue');
      } else if (e.key === '3') {
        e.preventDefault();
        setActiveTab('history');
      } else if (e.key === '4') {
        e.preventDefault();
        setActiveTab('settings');
      } else if (e.key.toLowerCase() === 'v') {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          setActiveTab('download');
          urlInputRef.current?.focus();
          void handlePasteClick();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePasteClick]);

  const handleStartDownload = async () => {
    if (!isValidMediaUrl(url)) {
      setInspectError('Please enter a valid http:// or https:// URL to download.');
      return;
    }
    await api.enqueueDownload({
      ...currentRequest,
      url: url.trim(),
    });
    setSubmitFeedback('Added to download queue');
    setTimeout(() => setSubmitFeedback(null), 2200);
    setActiveTab('queue');
  };

  const applyPickedFolder = useCallback(
    async (target: 'output' | 'default', chosen: string) => {
      if (target === 'output') {
        setOutputDir(chosen);
        return;
      }
      const saved = await api.updateSettings({
        ...settings,
        downloadDir: chosen,
      });
      setSettings(saved);
      setOutputDir(chosen);
    },
    [settings],
  );

  const openFolderPicker = useCallback(
    async (target: 'output' | 'default', initialPath: string) => {
      if (isMacOS()) {
        setFolderPicker({ open: true, target, initialPath });
        return;
      }
      const chosen = await api.pickDirectory(initialPath);
      if (chosen) {
        await applyPickedFolder(target, chosen);
      }
    },
    [applyPickedFolder],
  );

  const activeQueueCount = queue.filter(
    (j) =>
      j.status === 'fetching_info' ||
      j.status === 'queued' ||
      j.status === 'downloading' ||
      j.status === 'merging'
  ).length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        activeTab={activeTab}
        activeQueueCount={activeQueueCount}
        binaryStatus={binaryStatus}
        onSelectTab={setActiveTab}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top drag bar for native macOS Overlay titlebar */}
        <div data-tauri-drag-region className="h-10 shrink-0" />

        <div className="flex-1 overflow-y-auto px-8 pb-8">
          {activeTab === 'download' && (
            <div className="mx-auto max-w-[780px] space-y-5">
              <div>
                <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  New Download
                </h1>
                <p className="mt-0.5 text-[13.5px] text-[var(--text-secondary)]">
                  Inspect any media link, pick a preset, and queue downloads with zero CLI flags.
                </p>
              </div>

              <UrlInputBar
                url={url}
                isInspecting={isInspecting}
                inputRef={urlInputRef}
                onUrlChange={(val) => {
                  setUrl(val);
                  if (!val.trim()) {
                    setMediaInfo(null);
                    setInspectError(null);
                  }
                }}
                onInspect={handleInspect}
                onPasteClick={handlePasteClick}
              />

              <MediaPreviewCard
                info={mediaInfo}
                isLoading={isInspecting}
                error={inspectError}
                onRetry={() => handleInspect()}
              />

              <SimpleControls
                preset={preset}
                audioFormat={audioFormat}
                outputDir={outputDir}
                filenameTemplate={advanced.filenameTemplate}
                onPresetChange={setPreset}
                onAudioFormatChange={setAudioFormat}
                onPickOutputDir={() => void openFolderPicker('output', outputDir || settings.downloadDir)}
                onTemplateChange={(tpl) =>
                  setAdvanced((prev) => ({ ...prev, filenameTemplate: tpl }))
                }
              />

              <AdvancedDrawer
                open={advancedOpen}
                onOpenChange={setAdvancedOpen}
                options={advanced}
                onChange={(patch) => setAdvanced((prev) => ({ ...prev, ...patch }))}
                mediaInfo={mediaInfo}
                commandPreview={commandPreview}
              />

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-[var(--status-success)]">
                  {submitFeedback}
                </span>
                <Button
                  variant="primary"
                  size="lg"
                  disabled={!isValidMediaUrl(url)}
                  onClick={handleStartDownload}
                >
                  <Download className="h-4 w-4" />
                  <span>Start Download</span>
                </Button>
              </div>
            </div>
          )}

          {activeTab === 'queue' && (
            <div className="mx-auto h-full max-w-[780px]">
              <QueueView
                jobs={queue}
                pausedAll={pausedAll}
                onPauseAll={() => api.pauseAllDownloads()}
                onResumeAll={() => api.resumeAllDownloads()}
                onClearFinished={() => api.clearFinishedDownloads()}
                onPause={(id) => api.pauseDownload(id)}
                onResume={(id) => api.resumeDownload(id)}
                onCancel={(id) => api.cancelDownload(id)}
                onRetry={(id) => api.retryDownload(id)}
                onRemove={(id) => api.removeDownload(id)}
                onReveal={(path) => api.revealFile(path)}
                onGoToDownload={() => setActiveTab('download')}
              />
            </div>
          )}

          {activeTab === 'history' && (
            <div className="mx-auto h-full max-w-[780px]">
              <HistoryView
                entries={history}
                onReveal={(path) => api.revealFile(path)}
                onRedownload={(targetUrl) => {
                  setUrl(targetUrl);
                  setActiveTab('download');
                  void handleInspect(targetUrl);
                }}
                onRemoveItem={(id) => api.removeHistoryItem(id)}
                onClearHistory={() => api.clearHistory()}
              />
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="mx-auto max-w-[780px]">
              <SettingsView
                settings={settings}
                binaryStatus={binaryStatus}
                downloadProgress={binProgress}
                onUpdateSettings={async (next) => {
                  const saved = await api.updateSettings(next);
                  setSettings(saved);
                }}
                onPickDefaultFolder={() => openFolderPicker('default', settings.downloadDir)}
                onRefreshBinaries={async () => {
                  const status = await api.getBinaryStatus();
                  setBinaryStatus(status);
                }}
                onUpdateYtdlp={async () => {
                  const status = await api.updateYtdlp();
                  setBinaryStatus(status);
                }}
                onDownloadFfmpeg={async () => {
                  const status = await api.downloadFfmpeg();
                  setBinaryStatus(status);
                }}
              />
            </div>
          )}
        </div>
      </main>

      <FolderPickerDialog
        open={folderPicker.open}
        title={
          folderPicker.target === 'default'
            ? 'Choose Default Download Folder'
            : 'Choose Save Folder'
        }
        initialPath={folderPicker.initialPath}
        onOpenChange={(open) => setFolderPicker((prev) => ({ ...prev, open }))}
        onSelect={(chosen) => void applyPickedFolder(folderPicker.target, chosen)}
        onUseSystemPicker={async () => {
          const chosen = await api.pickDirectory(folderPicker.initialPath);
          if (chosen) {
            await applyPickedFolder(folderPicker.target, chosen);
          }
        }}
      />
    </div>
  );
}
