import {
  CheckCircle2,
  Download,
  History,
  ListOrdered,
  Settings,
  AlertTriangle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BinaryStatus } from '@/types/ipc';

export type NavTab = 'download' | 'queue' | 'history' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  activeQueueCount: number;
  binaryStatus: BinaryStatus | null;
  onSelectTab: (tab: NavTab) => void;
}

export function Sidebar({
  activeTab,
  activeQueueCount,
  binaryStatus,
  onSelectTab,
}: SidebarProps) {
  const navItems: Array<{ id: NavTab; label: string; icon: typeof Download; badge?: number }> = [
    { id: 'download', label: 'Download', icon: Download },
    { id: 'queue', label: 'Queue', icon: ListOrdered, badge: activeQueueCount },
    { id: 'history', label: 'History', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const depsHealthy =
    binaryStatus != null && binaryStatus.ytDlp.found && binaryStatus.ffmpeg.found;

  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac/i.test(navigator.platform || navigator.userAgent);

  return (
    <aside className="hig-material flex w-[232px] shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] select-none">
      <div>
        {/* Dedicated macOS traffic-light safe-area drag strip */}
        <div
          data-tauri-drag-region
          className={cn('w-full shrink-0', isMac ? 'h-10' : 'h-3')}
        />

        {/* App brand header cleanly below macOS window controls */}
        <div
          data-tauri-drag-region
          className="flex items-center gap-2.5 px-4 pt-1 pb-3"
        >
          <span
            data-tauri-drag-region
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-[var(--accent)] text-white shadow-2xs"
          >
            <Download className="h-3.5 w-3.5" />
          </span>
          <span
            data-tauri-drag-region
            className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]"
          >
            ReelDrop
          </span>
        </div>

        <nav aria-label="Primary" className="space-y-1 px-3 pt-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={cn(
                  'btn-press flex w-full items-center justify-between rounded-[9px] px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                  active
                    ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-[17px] w-[17px] shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge != null && item.badge > 0 && (
                  <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={() => onSelectTab('settings')}
          className="flex w-full items-center gap-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-3 py-2.5 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          {depsHealthy ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-success)]" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-warning)]" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
              {depsHealthy ? 'Engine Ready' : 'Check Dependencies'}
            </p>
            <p className="truncate text-[11.5px] text-[var(--text-secondary)] tabular-nums">
              {binaryStatus?.ytDlp.version
                ? `yt-dlp ${binaryStatus.ytDlp.version}`
                : 'yt-dlp not found'}
            </p>
          </div>
        </button>
      </div>
    </aside>
  );
}
