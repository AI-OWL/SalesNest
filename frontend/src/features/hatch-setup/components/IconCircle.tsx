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
}: {
  children: React.ReactNode;
  size?: Size;
  className?: string;
  /** Filled circle (e.g. active / on state) — emerald accent instead of flat white-on-ink */
  filled?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-full border-2 transition-colors',
        sizeClass[size],
        filled
          ? 'border-emerald-500/55 bg-emerald-500/[0.16] text-emerald-800 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] dark:text-emerald-200'
          : 'border-violet-600/45 bg-violet-600/[0.08] text-violet-800 dark:border-violet-400/30 dark:bg-violet-950/35 dark:text-violet-200/90',
        className,
      )}
    >
      {children}
    </div>
  );
}
