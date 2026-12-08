import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SimpleControls } from '@/components/download/SimpleControls';

describe('SimpleControls', () => {
  it('renders presets and lets user switch to audio only format', () => {
    const onPresetChange = vi.fn();
    const onAudioFormatChange = vi.fn();

    const { rerender } = render(
      <SimpleControls
        preset="best_mp4"
        audioFormat="mp3"
        outputDir="/tmp/Downloads"
        filenameTemplate="%(title)s.%(ext)s"
        onPresetChange={onPresetChange}
        onAudioFormatChange={onAudioFormatChange}
        onPickOutputDir={vi.fn()}
        onTemplateChange={vi.fn()}
      />
    );

    const audioRadio = screen.getByRole('radio', { name: /audio only/i });
    fireEvent.click(audioRadio);
    expect(onPresetChange).toHaveBeenCalledWith('audio_only');

    rerender(
      <SimpleControls
        preset="audio_only"
        audioFormat="mp3"
        outputDir="/tmp/Downloads"
        filenameTemplate="%(title)s.%(ext)s"
        onPresetChange={onPresetChange}
        onAudioFormatChange={onAudioFormatChange}
        onPickOutputDir={vi.fn()}
        onTemplateChange={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /flac/i }));
    expect(onAudioFormatChange).toHaveBeenCalledWith('flac');
  });
});
