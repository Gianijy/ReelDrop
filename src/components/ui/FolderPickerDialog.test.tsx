import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FolderPickerDialog } from '@/components/ui/FolderPickerDialog';
import { api } from '@/lib/tauri';

vi.mock('@/lib/tauri', () => ({
  api: {
    listDirectory: vi.fn(),
    createFolder: vi.fn(),
    pickDirectory: vi.fn(),
  },
}));

describe('FolderPickerDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists folders, navigates on double-click, and selects highlighted folder', async () => {
    const listMock = vi.mocked(api.listDirectory);
    listMock
      .mockResolvedValueOnce({
        currentPath: '/Users/test/Downloads',
        parentPath: '/Users/test',
        entries: [
          { name: 'Clips', path: '/Users/test/Downloads/Clips', isHidden: false },
          { name: 'Music', path: '/Users/test/Downloads/Music', isHidden: false },
        ],
        shortcuts: [
          { label: 'Home', path: '/Users/test', kind: 'home' },
          { label: 'Downloads', path: '/Users/test/Downloads', kind: 'downloads' },
        ],
      })
      .mockResolvedValueOnce({
        currentPath: '/Users/test/Downloads/Clips',
        parentPath: '/Users/test/Downloads',
        entries: [
          { name: 'YouTube', path: '/Users/test/Downloads/Clips/YouTube', isHidden: false },
        ],
        shortcuts: [
          { label: 'Home', path: '/Users/test', kind: 'home' },
          { label: 'Downloads', path: '/Users/test/Downloads', kind: 'downloads' },
        ],
      });

    const onSelect = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <FolderPickerDialog
        open
        initialPath="/Users/test/Downloads"
        onOpenChange={onOpenChange}
        onSelect={onSelect}
      />,
    );

    const clipsOption = await screen.findByRole('option', { name: /Clips/i });
    fireEvent.doubleClick(clipsOption);

    await waitFor(() => {
      expect(listMock).toHaveBeenCalledWith('/Users/test/Downloads/Clips', false);
    });

    const ytOption = await screen.findByRole('option', { name: /YouTube/i });
    fireEvent.click(ytOption);
    fireEvent.click(screen.getByRole('button', { name: /Select Folder/i }));

    expect(onSelect).toHaveBeenCalledWith('/Users/test/Downloads/Clips/YouTube');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
