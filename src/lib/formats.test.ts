import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatDuration,
  isValidMediaUrl,
  sortAndGroupFormats,
} from '@/lib/formats';
import type { MediaFormat } from '@/types/ipc';

describe('formats helpers', () => {
  it('validates http and https media URLs', () => {
    expect(isValidMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(true);
    expect(isValidMediaUrl('http://example.com/video.mp4')).toBe(true);
    expect(isValidMediaUrl('ftp://example.com/file')).toBe(false);
    expect(isValidMediaUrl('not a url')).toBe(false);
    expect(isValidMediaUrl('   ')).toBe(false);
  });

  it('formats durations cleanly', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatDuration(null)).toBe('—');
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10485760)).toBe('10.0 MB');
    expect(formatBytes(null)).toBe('—');
  });

  it('groups and sorts formats descending by height/bitrate', () => {
    const formats: MediaFormat[] = [
      {
        formatId: '18',
        ext: 'mp4',
        resolution: '360p',
        width: 640,
        height: 360,
        fps: 30,
        vcodec: 'avc1',
        acodec: 'mp4a',
        filesize: 1000,
        tbr: 500,
        formatNote: null,
        hasVideo: true,
        hasAudio: true,
      },
      {
        formatId: '137',
        ext: 'mp4',
        resolution: '1080p',
        width: 1920,
        height: 1080,
        fps: 60,
        vcodec: 'avc1',
        acodec: 'none',
        filesize: 5000,
        tbr: 3500,
        formatNote: null,
        hasVideo: true,
        hasAudio: false,
      },
      {
        formatId: '140',
        ext: 'm4a',
        resolution: 'audio only',
        width: null,
        height: null,
        fps: null,
        vcodec: 'none',
        acodec: 'mp4a',
        filesize: 800,
        tbr: 128,
        formatNote: null,
        hasVideo: false,
        hasAudio: true,
      },
    ];

    const grouped = sortAndGroupFormats(formats);
    expect(grouped.muxed.map((f) => f.formatId)).toEqual(['18']);
    expect(grouped.videoOnly.map((f) => f.formatId)).toEqual(['137']);
    expect(grouped.audioOnly.map((f) => f.formatId)).toEqual(['140']);
  });
});
