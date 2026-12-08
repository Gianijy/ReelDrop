import { cn } from '@/lib/utils';

type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'error';

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: 'bg-[var(--bg-hover)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
    accent:
      'bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent)] border-[color-mix(in_srgb,var(--accent)_25%,transparent)]',
    success:
      'bg-[color-mix(in_srgb,var(--status-success)_12%,transparent)] text-[var(--status-success)] border-[color-mix(in_srgb,var(--status-success)_26%,transparent)]',
    warning:
      'bg-[color-mix(in_srgb,var(--status-warning)_12%,transparent)] text-[var(--status-warning)] border-[color-mix(in_srgb,var(--status-warning)_26%,transparent)]',
    error:
      'bg-[color-mix(in_srgb,var(--status-error)_12%,transparent)] text-[var(--status-error)] border-[color-mix(in_srgb,var(--status-error)_26%,transparent)]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-tight whitespace-nowrap',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
