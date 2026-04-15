import { cn } from '@/lib/utils';

/** Thin bars: completed (emerald), active (primary), upcoming (muted). */
export function SetupChapterProgressBars({
  activeIndex,
  total = 5,
  className,
}: {
  activeIndex: number;
  total?: number;
  className?: string;
}) {
  return (
    <div className={cn('flex w-full max-w-[220px] flex-col gap-2 sm:ml-auto', className)} role="presentation">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={cn(
            'h-0.5 w-full rounded-full transition-colors',
            i < activeIndex && 'bg-emerald-500/70',
            i === activeIndex && 'bg-[var(--sn-red)]',
            i > activeIndex && 'bg-muted/80 dark:bg-white/[0.06]',
          )}
        />
      ))}
    </div>
  );
}
