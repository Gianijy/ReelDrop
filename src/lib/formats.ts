import type { AudioFormat, DownloadPreset, MediaFormat } from '@/types/ipc';

export const FILENAME_TEMPLATES = [
  { label: 'Title only', value: '%(title)s.%(ext)s' },
  { label: 'Uploader - Title', value: '%(uploader)s - %(title)s.%(ext)s' },
  { label: 'Playlist Index - Title', value: '%(playlist_index)s - %(title)s.%(ext)s' },
  { label: 'Date - Title', value: '%(upload_date)s - %(title)s.%(ext)s' },
] as const;

export const SPONSORBLOCK_CATEGORIES = [
  { id: 'sponsor', label: 'Sponsor' },
  { id: 'intro', label: 'Intro' },
  { id: 'outro', label: 'Outro' },
  { id: 'selfpromo', label: 'Self-Promo' },
  { id: 'interaction', label: 'Interaction' },
  { id: 'filler', label: 'Filler' },
] as const;

export const BROWSER_OPTIONS = [
  { value: 'none', label: 'None (No cookies)' },
  { value: 'chrome', label: 'Google Chrome' },
  { value: 'safari', label: 'Safari' },
  { value: 'firefox', label: 'Firefox' },
  { value: 'edge', label: 'Microsoft Edge' },
] as const;

export function isValidMediaUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '—';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function sortAndGroupFormats(formats: MediaFormat[]): {
  muxed: MediaFormat[];
  videoOnly: MediaFormat[];
  audioOnly: MediaFormat[];
} {
  const byQualityDesc = (a: MediaFormat, b: MediaFormat) =>
    (b.height ?? 0) - (a.height ?? 0) || (b.tbr ?? 0) - (a.tbr ?? 0);

  const muxed = formats.filter((f) => f.hasVideo && f.hasAudio).sort(byQualityDesc);
  const videoOnly = formats.filter((f) => f.hasVideo && !f.hasAudio).sort(byQualityDesc);
  const audioOnly = formats
    .filter((f) => !f.hasVideo && f.hasAudio)
    .sort((a, b) => (b.tbr ?? 0) - (a.tbr ?? 0));

  return { muxed, videoOnly, audioOnly };
}

export function formatPresetLabel(preset: DownloadPreset, audioFormat?: AudioFormat): string {
  switch (preset) {
    case 'best_mp4':
      return 'Best Video + Audio (MP4)';
    case 'mp4_1080p':
      return '1080p MP4';
    case 'audio_only':
      return `Audio Only (${(audioFormat ?? 'mp3').toUpperCase()})`;
    case 'best_raw':
      return 'Best Available Raw';
  }
}
