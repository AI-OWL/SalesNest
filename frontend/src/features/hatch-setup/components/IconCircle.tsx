import { cn } from '@/lib/utils';

type Size = 32 | 40 | 48 | 64;

const sizeClass: Record<Size, string> = {
  32: 'h-8 w-8 min-h-8 min-w-8 text-sm',
  40: 'h-10 w-10 min-h-10 min-w-10 text-base',
  48: 'h-12 w-12 min-h-12 min-w-12 text-lg',
  64: 'h-16 w-16 min-h-16 min-w-16 text-2xl',
};

export function IconCircle({
  children,
  size = 40,
  className,
  filled,
  filledTone = 'emerald',
  emptied = 'brand',
}: {
  children: React.ReactNode;
  size?: Size;
  className?: string;
  /** Filled circle (e.g. active / on state) */
  filled?: boolean;
  /** Match Company DNA “attention” chips when set to amber */
  filledTone?: 'emerald' | 'amber';
  /** Muted empty state for setup tiles (vs brand red soft) */
  emptied?: 'brand' | 'neutral';
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-full border transition-colors',
        sizeClass[size],
        filled
          ? filledTone === 'amber'
            ? 'border-amber-500/55 bg-amber-500/[0.18] text-amber-900 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] dark:text-amber-100'
            : 'border-emerald-500/55 bg-emerald-500/[0.16] text-emerald-800 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] dark:text-emerald-200'
          : emptied === 'neutral'
            ? 'border-border/70 bg-muted/30 text-muted-foreground dark:border-white/[0.1] dark:bg-white/[0.04]'
            : 'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] text-[var(--sn-red)]',
        className,
      )}
    >
      {children}
    </div>
  );
}
