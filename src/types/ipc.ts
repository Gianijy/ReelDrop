export type DownloadPreset = 'best_mp4' | 'mp4_1080p' | 'audio_only' | 'best_raw';
export type AudioFormat = 'mp3' | 'm4a' | 'flac';

export type JobStatus =
  | 'fetching_info'
  | 'queued'
  | 'downloading'
  | 'merging'
  | 'completed'
  | 'paused'
  | 'canceled'
  | 'error';

export interface MediaFormat {
  formatId: string;
  ext: string;
  resolution: string;
  width: number | null;
  height: number | null;
  fps: number | null;
  vcodec: string;
  acodec: string;
  filesize: number | null;
  tbr: number | null;
  formatNote: string | null;
  hasVideo: boolean;
  hasAudio: boolean;
}

export interface SubtitleTrack {
  code: string;
  name: string;
  isAuto: boolean;
}

export interface MediaInfo {
  id: string;
  title: string;
  uploader: string | null;
  channel: string | null;
  duration: number | null;
  thumbnail: string | null;
  webpageUrl: string;
  isPlaylist: boolean;
  playlistCount: number | null;
  extractor: string | null;
  formats: MediaFormat[];
  subtitles: SubtitleTrack[];
}

export interface DownloadRequest {
  url: string;
  title: string | null;
  uploader: string | null;
  thumbnail: string | null;
  preset: DownloadPreset;
  audioFormat: AudioFormat;
  outputDir: string;
  filenameTemplate: string;
  customFormatId: string | null;
  writeSubs: boolean;
  embedSubs: boolean;
  subLangs: string | null;
  embedMetadata: boolean;
  embedThumbnail: boolean;
  sponsorblockRemove: string[];
  splitChapters: boolean;
  cookiesFromBrowser: string | null;
  limitRate: string | null;
  extraArgs: string | null;
}

export interface DownloadJob {
  id: string;
  request: DownloadRequest;
  title: string;
  uploader: string | null;
  thumbnail: string | null;
  status: JobStatus;
  percent: number;
  speed: string;
  eta: string;
  sizeLabel: string;
  statusDetail: string;
  outputPath: string | null;
  error: string | null;
  createdAt: string;
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  uploader: string | null;
  thumbnail: string | null;
  preset: string;
  outputPath: string | null;
  outputDir: string;
  fileSizeLabel: string | null;
  status: 'completed' | 'error';
  error: string | null;
  createdAt: string;
  completedAt: string;
}

export interface AppSettings {
  downloadDir: string;
  defaultPreset: DownloadPreset;
  defaultAudioFormat: AudioFormat;
  defaultFilenameTemplate: string;
  maxConcurrentDownloads: number;
  theme: 'system' | 'light' | 'dark';
  closeToTray: boolean;
}

export interface BinaryInfo {
  name: string;
  found: boolean;
  path: string | null;
  version: string | null;
  source: 'managed' | 'bundled' | 'system' | 'missing';
}

export interface BinaryStatus {
  ytDlp: BinaryInfo;
  ffmpeg: BinaryInfo;
  ffprobe: BinaryInfo;
  managedDir: string;
}

export interface BinaryDownloadProgress {
  binary: string;
  percent: number;
  downloadedBytes: number;
  totalBytes: number | null;
  status: string;
}

export interface FolderEntry {
  name: string;
  path: string;
  isHidden: boolean;
}

export interface FolderShortcut {
  label: string;
  path: string;
  kind: string;
}

export interface DirectoryListing {
  currentPath: string;
  parentPath: string | null;
  entries: FolderEntry[];
  shortcuts: FolderShortcut[];
}
