import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { readText } from '@tauri-apps/plugin-clipboard-manager';
import type {
  AppSettings,
  BinaryDownloadProgress,
  BinaryStatus,
  DirectoryListing,
  FolderShortcut,
  DownloadJob,
  DownloadRequest,
  HistoryEntry,
  MediaInfo,
} from '@/types/ipc';

export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export const api = {
  inspectUrl: (url: string, cookiesFromBrowser?: string | null) =>
    invoke<MediaInfo>('inspect_url', {
      url,
      cookiesFromBrowser: cookiesFromBrowser ?? null,
    }),

  previewCommand: (request: DownloadRequest) =>
    invoke<string>('preview_command', { request }),

  enqueueDownload: (request: DownloadRequest) =>
    invoke<DownloadJob>('enqueue_download', { request }),

  getQueue: () => invoke<DownloadJob[]>('get_queue'),
  cancelDownload: (id: string) => invoke<void>('cancel_download', { id }),
  pauseDownload: (id: string) => invoke<void>('pause_download', { id }),
  resumeDownload: (id: string) => invoke<void>('resume_download', { id }),
  retryDownload: (id: string, browser?: string) =>
    invoke<void>('retry_download', { id, browser: browser ?? null }),
  removeDownload: (id: string) => invoke<void>('remove_download', { id }),
  clearFinishedDownloads: () => invoke<void>('clear_finished_downloads'),
  pauseAllDownloads: () => invoke<void>('pause_all_downloads'),
  resumeAllDownloads: () => invoke<void>('resume_all_downloads'),
  getPausedAll: () => invoke<boolean>('get_paused_all'),

  getHistory: () => invoke<HistoryEntry[]>('get_history'),
  clearHistory: () => invoke<HistoryEntry[]>('clear_history'),
  removeHistoryItem: (id: string) => invoke<HistoryEntry[]>('remove_history_item', { id }),

  getSettings: () => invoke<AppSettings>('get_settings'),
  updateSettings: (settings: AppSettings) =>
    invoke<AppSettings>('update_settings', { settings }),

  getBinaryStatus: () => invoke<BinaryStatus>('get_binary_status'),
  updateYtdlp: () => invoke<BinaryStatus>('update_ytdlp'),
  downloadFfmpeg: () => invoke<BinaryStatus>('download_ffmpeg'),

  openMainWindow: () => invoke<void>('open_main_window'),
  hidePopover: () => invoke<void>('hide_popover'),
  revealFile: (path: string) => invoke<void>('reveal_file', { path }),
  openDownloadsFolder: () => invoke<void>('open_downloads_folder'),

  folderShortcuts: () => invoke<FolderShortcut[]>('collect_folder_shortcuts'),
  listDirectory: (path?: string, includeHidden?: boolean): Promise<DirectoryListing> =>
    invoke<DirectoryListing>('list_directory', {
      path: path ?? null,
      includeHidden: includeHidden ?? false,
    }),
  createFolder: (parentPath: string, name: string): Promise<string> =>
    invoke<string>('create_folder', { parentPath, name }),
  pickDirectory: (defaultPath?: string): Promise<string | null> =>
    invoke<string | null>('pick_directory', { defaultPath: defaultPath ?? null }),

  readClipboard: async (): Promise<string> => {
    try {
      return (await readText()) ?? '';
    } catch {
      if (navigator.clipboard?.readText) {
        return await navigator.clipboard.readText();
      }
      return '';
    }
  },

  onQueueUpdated: (cb: (jobs: DownloadJob[]) => void): Promise<UnlistenFn> =>
    listen<DownloadJob[]>('queue-updated', (e) => cb(e.payload)),

  onHistoryUpdated: (cb: (history: HistoryEntry[]) => void): Promise<UnlistenFn> =>
    listen<HistoryEntry[]>('history-updated', (e) => cb(e.payload)),

  onSettingsUpdated: (cb: (settings: AppSettings) => void): Promise<UnlistenFn> =>
    listen<AppSettings>('settings-updated', (e) => cb(e.payload)),

  onPausedAllChanged: (cb: (paused: boolean) => void): Promise<UnlistenFn> =>
    listen<boolean>('paused-all-changed', (e) => cb(e.payload)),

  onOpenSettings: (cb: () => void): Promise<UnlistenFn> =>
    listen<void>('open-settings', () => cb()),

  onPopoverOpened: (cb: () => void): Promise<UnlistenFn> =>
    listen<void>('popover-opened', () => cb()),

  onBinaryDownloadProgress: (cb: (p: BinaryDownloadProgress) => void): Promise<UnlistenFn> =>
    listen<BinaryDownloadProgress>('binary-download-progress', (e) => cb(e.payload)),
};
