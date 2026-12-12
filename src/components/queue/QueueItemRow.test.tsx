import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { QueueItemRow } from './QueueItemRow';
import type { DownloadJob } from '@/types/ipc';

const challenge = '[youtube] xB3ZmUH6GqU: Sign in to confirm you’re not a bot.';

function renderFailure(error: string, url = 'https://youtu.be/xB3ZmUH6GqU') {
  const job: DownloadJob = {
    id: 'job1', title: 'Video', uploader: null, thumbnail: null, status: 'error',
    percent: 0, speed: '—', eta: '—', sizeLabel: '—', statusDetail: 'Error',
    outputPath: null, error, createdAt: '2026-12-12T00:00:00Z',
    request: {
      url, title: null, uploader: null, thumbnail: null, preset: 'best_mp4',
      audioFormat: 'mp3', outputDir: '/tmp', filenameTemplate: '%(title)s.%(ext)s',
      customFormatId: null, writeSubs: true, embedSubs: true, subLangs: 'en.*',
      embedMetadata: false, embedThumbnail: false, sponsorblockRemove: [],
      splitChapters: false, cookiesFromBrowser: null, limitRate: null, extraArgs: null,
    },
  };
  const retry = vi.fn().mockResolvedValue(undefined);
  render(<QueueItemRow job={job} onRetry={retry} onPause={vi.fn()} onResume={vi.fn()}
    onCancel={vi.fn()} onRemove={vi.fn()} onReveal={vi.fn()} />);
  return retry;
}

it('requires an explicit browser choice and a separate retry for a YouTube sign-in challenge', async () => {
  const retry = renderFailure(challenge);
  const button = screen.getByRole('button', { name: 'Retry with cookies' });
  expect(button).toBeDisabled();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'firefox' } });
  expect(retry).not.toHaveBeenCalled();
  retry.mockRejectedValueOnce(new Error('Queue unavailable'));
  fireEvent.click(button);
  expect(retry).toHaveBeenCalledWith('job1', 'firefox');
  expect(await screen.findByRole('alert')).toHaveTextContent('Queue unavailable');
});

it.each([
  ['HTTP Error 403: Forbidden', 'https://www.youtube.com/watch?v=abc'],
  [challenge, 'https://youtube.com.example.org/abc'],
])('keeps ordinary retries for %s on %s', (error, url) => {
  const retry = renderFailure(error, url);
  expect(screen.queryByRole('combobox')).toBeNull();
  fireEvent.click(screen.getByLabelText('Retry download'));
  expect(retry).toHaveBeenCalledWith('job1');
});
