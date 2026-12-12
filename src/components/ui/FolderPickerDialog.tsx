import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowUp,
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Folder,
  FolderPlus,
  Home,
  Monitor,
  Music,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { api } from '@/lib/tauri';
import { cn } from '@/lib/utils';
import type { DirectoryListing, FolderShortcut } from '@/types/ipc';

interface FolderPickerDialogProps {
  open: boolean;
  title?: string;
  initialPath?: string;
  onOpenChange: (open: boolean) => void;
  onSelect: (path: string) => Promise<void> | void;
}

function ShortcutIcon({ kind }: { kind: string }) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (kind) {
    case 'home':
      return <Home className={cls} />;
    case 'desktop':
      return <Monitor className={cls} />;
    case 'downloads':
      return <Download className={cls} />;
    case 'documents':
      return <FileText className={cls} />;
    case 'movies':
      return <Film className={cls} />;
    case 'music':
      return <Music className={cls} />;
    default:
      return <Folder className={cls} />;
  }
}

export const FolderPickerDialog: React.FC<FolderPickerDialogProps> = ({
  open,
  title = 'Choose Folder',
  initialPath,
  onOpenChange,
  onSelect,
}) => {
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [pathInput, setPathInput] = useState(initialPath ?? '');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingError, setCreatingError] = useState<string | null>(null);

  const [shortcuts, setShortcuts] = useState<FolderShortcut[]>([]);
  const [picking, setPicking] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const request = useRef(0);

  const loadDirectory = useCallback(async (targetPath: string | undefined, hidden: boolean) => {
    const id = ++request.current;
    setLoading(true);
    setListing(null);
    setPathInput(targetPath ?? '');
    setSelectedPath(null);
    setFilterQuery('');
    setCreatingFolder(false);
    setNewFolderName('');
    setCreatingError(null);
    setShowHidden(hidden);
    setError(null);
    setPickError(null);
    try {
      const res = await api.listDirectory(targetPath, hidden);
      if (id !== request.current) return;
      setListing(res);
      setPathInput(res.currentPath);
    } catch (err) {
      if (id === request.current) setError(String(err));
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void api.folderShortcuts().then((items) => {
      if (active) setShortcuts(items);
    }).catch(() => { /* Path entry remains available. */ });
    void loadDirectory(initialPath, false);
    return () => {
      active = false;
      request.current++;
      setListing(null);
      setSelectedPath(null);
    };
  }, [open, initialPath, loadDirectory]);

  const filteredEntries = useMemo(() => {
    if (!listing) return [];
    const q = filterQuery.trim().toLowerCase();
    if (!q) return listing.entries;
    return listing.entries.filter((e) => e.name.toLowerCase().includes(q));
  }, [listing, filterQuery]);

  const effectiveSelection = selectedPath ?? listing?.currentPath ?? '';

  const handleNavigateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathInput.trim()) return;
    void loadDirectory(pathInput.trim(), showHidden);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing) return;
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    setCreatingError(null);
    const id = request.current;
    try {
      const createdPath = await api.createFolder(listing.currentPath, trimmed);
      if (id === request.current) await loadDirectory(createdPath, showHidden);
    } catch (err) {
      if (id === request.current) setCreatingError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleConfirm = async (native: boolean) => {
    if (picking) return;
    setPicking(true);
    setPickError(null);
    try {
      const path = native ? await api.pickDirectory(listing?.currentPath) : effectiveSelection;
      if (!path) return;
      await onSelect(path);
      onOpenChange(false);
    } catch (err) {
      setPickError(String(err));
    } finally {
      setPicking(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!picking) onOpenChange(next); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 flex h-[520px] w-[min(680px,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-popover)] focus:outline-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <Dialog.Title className="text-[14px] font-semibold tracking-tight">
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close folder picker"
                className="rounded-md p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Path Bar & Actions */}
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <Button
              type="button"
              variant="secondary"
              size="icon"
              disabled={!listing?.parentPath || loading}
              onClick={() => listing?.parentPath && void loadDirectory(listing.parentPath, showHidden)}
              title="Go to parent folder"
              aria-label="Parent folder"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>

            <form onSubmit={handleNavigateSubmit} className="flex-1">
              <input
                type="text"
                value={pathInput}
                onChange={(e) => setPathInput(e.target.value)}
                placeholder="/Users/..."
                aria-label="Current folder path"
                className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 font-mono text-[12px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
            </form>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setCreatingFolder((v) => !v);
                setCreatingError(null);
              }}
              disabled={!listing}
              title="Create new folder"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>New Folder</span>
            </Button>

            <Button
              type="button"
              variant={showHidden ? 'primary' : 'ghost'}
              size="icon"
              disabled={!listing}
              onClick={() => listing && void loadDirectory(listing.currentPath, !showHidden)}
              title={showHidden ? 'Hide hidden folders' : 'Show hidden folders'}
              aria-label="Toggle hidden folders"
            >
              {showHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            </Button>
          </div>

          {/* Inline New Folder Bar */}
          {creatingFolder && (
            <form
              onSubmit={handleCreateFolder}
              className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3 py-2"
            >
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder name..."
                aria-label="New folder name"
                className="h-7 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-[12.5px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              />
              <Button type="submit" size="sm" variant="primary" disabled={!newFolderName.trim()}>
                Create
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setCreatingFolder(false);
                  setNewFolderName('');
                  setCreatingError(null);
                }}
              >
                Cancel
              </Button>
              {creatingError && (
                <p className="w-full text-[11.5px] text-[var(--danger)]">{creatingError}</p>
              )}
            </form>
          )}

          {/* Body: Favorites Sidebar + Folder List */}
          <div className="flex min-h-0 flex-1">
            {/* Favorites */}
            <aside className="w-44 shrink-0 overflow-y-auto border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-2">
              <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Favorites
              </div>
              <div className="mt-1 space-y-0.5">
                {shortcuts.map((shortcut: FolderShortcut) => {
                  const isActive = listing?.currentPath === shortcut.path;
                  return (
                    <button
                      key={shortcut.path}
                      type="button"
                      onClick={() => void loadDirectory(shortcut.path, showHidden)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] transition-colors',
                        isActive
                          ? 'bg-[var(--bg-active)] font-medium text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <ShortcutIcon kind={shortcut.kind} />
                      <span className="truncate">{shortcut.label}</span>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Folder List */}
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="border-b border-[var(--border-subtle)] px-3 py-1.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    type="text"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder="Filter folders..."
                    aria-label="Filter folders"
                    className="h-7 w-full rounded-md bg-[var(--bg-surface)] pl-7 pr-2 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  />
                </div>
              </div>

              <div
                role="listbox"
                aria-label="Folders"
                className="flex-1 overflow-y-auto p-1.5"
              >
                {error ? (
                  <div className="p-4 text-[12.5px] text-[var(--danger)]">{error}</div>
                ) : loading && !listing ? (
                  <div className="p-4 text-[12.5px] text-[var(--text-tertiary)]">
                    Loading folders...
                  </div>
                ) : filteredEntries.length === 0 ? (
                  <div className="p-6 text-center text-[12.5px] text-[var(--text-tertiary)]">
                    {filterQuery.trim()
                      ? 'No folders match your filter.'
                      : 'No subfolders here. Click "Select Folder" to use this folder.'}
                  </div>
                ) : (
                  filteredEntries.map((entry) => {
                    const isSelected = selectedPath === entry.path;
                    return (
                      <button
                        key={entry.path}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => setSelectedPath(entry.path)}
                        onDoubleClick={() => void loadDirectory(entry.path, showHidden)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors',
                          isSelected
                            ? 'bg-[var(--bg-active)] font-medium text-[var(--accent)]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Folder className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                          <span className="truncate">{entry.name}</span>
                        </span>
                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {pickError && <p role="alert" className="px-4 py-2 text-xs text-[var(--danger)]">{pickError}</p>}
          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={picking}
                onClick={() => void handleConfirm(true)}
                title="Open macOS system folder dialog"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>System Picker…</span>
              </Button>
              <span
                className="truncate font-mono text-[11.5px] text-[var(--text-tertiary)]"
                title={effectiveSelection}
              >
                {effectiveSelection}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={picking} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!effectiveSelection || picking}
                onClick={() => void handleConfirm(false)}
              >
                Select Folder
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
