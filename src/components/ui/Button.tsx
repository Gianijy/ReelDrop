import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'md', type = 'button', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] shadow-xs border border-transparent',
      secondary:
        'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] shadow-2xs',
      ghost:
        'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent',
      danger:
        'bg-[color-mix(in_srgb,var(--status-error)_12%,transparent)] text-[var(--status-error)] hover:bg-[color-mix(in_srgb,var(--status-error)_18%,transparent)] border border-[color-mix(in_srgb,var(--status-error)_28%,transparent)]',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-[12.5px] rounded-[8px] gap-1.5',
      md: 'h-9 px-3.5 text-[13.5px] rounded-[9px] gap-1.5',
      lg: 'h-10 px-4 text-[14px] font-medium rounded-[10px] gap-2',
      icon: 'h-8 w-8 rounded-[8px] p-0 justify-center',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'btn-press inline-flex items-center justify-center font-medium select-none whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
