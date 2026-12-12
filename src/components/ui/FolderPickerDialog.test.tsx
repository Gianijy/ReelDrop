import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FolderPickerDialog } from '@/components/ui/FolderPickerDialog';
import { api } from '@/lib/tauri';

vi.mock('@/lib/tauri', () => ({
  api: {
    folderShortcuts: async () => [{ label: 'Home', path: '/home', kind: 'home' }],
    listDirectory: vi.fn(),
    createFolder: vi.fn(),
    pickDirectory: vi.fn(),
  },
}));

describe('FolderPickerDialog', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('allows escape from a stalled directory and ignores its late result', async () => {
    const home = { currentPath: '/home', parentPath: '/', entries: [] };
    let finish!: (value: typeof home) => void;
    vi.mocked(api.listDirectory)
      .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(home);
    const select = vi.fn();
    render(<FolderPickerDialog open initialPath="/slow" onOpenChange={vi.fn()} onSelect={select} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Home' }));
    await screen.findByDisplayValue('/home');
    await act(async () => finish({ ...home, currentPath: '/slow' }));
    fireEvent.click(screen.getByText('Select Folder'));
    expect(select).toHaveBeenCalledWith('/home');
  });

  it('blocks stale selection and keeps the current directory when showing hidden folders', async () => {
    const home = { currentPath: '/home', parentPath: '/', entries: [] };
    vi.mocked(api.listDirectory)
      .mockResolvedValueOnce(home)
      .mockResolvedValueOnce({ ...home, currentPath: '/' })
      .mockReturnValueOnce(new Promise(() => {}));
    render(<FolderPickerDialog open initialPath="/home" onOpenChange={vi.fn()} onSelect={vi.fn()} />);
    await screen.findByDisplayValue('/home');
    fireEvent.click(screen.getByLabelText('Parent folder'));
    await screen.findByDisplayValue('/');
    fireEvent.click(screen.getByLabelText('Toggle hidden folders'));
    expect(screen.getByRole('button', { name: 'Select Folder' })).toBeDisabled();
    expect(api.listDirectory).toHaveBeenLastCalledWith('/', true);
  });

  it('keeps the browser open when the native panel is cancelled', async () => {
    vi.mocked(api.listDirectory).mockResolvedValueOnce({ currentPath: '/home', parentPath: '/', entries: [] });
    vi.mocked(api.pickDirectory).mockResolvedValueOnce(null);
    const close = vi.fn();
    render(<FolderPickerDialog open onOpenChange={close} onSelect={vi.fn()} />);
    await screen.findByDisplayValue('/home');
    await act(async () => { fireEvent.click(screen.getByText('System Picker…')); });
    expect(api.pickDirectory).toHaveBeenCalledWith('/home');
    expect(close).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Select Folder' })).toBeEnabled();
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
      })
      .mockResolvedValueOnce({
        currentPath: '/Users/test/Downloads/Clips',
        parentPath: '/Users/test/Downloads',
        entries: [
          { name: 'YouTube', path: '/Users/test/Downloads/Clips/YouTube', isHidden: false },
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
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});
