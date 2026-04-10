import { cn } from '@/lib/utils';

/** Thin bars: completed chapters (emerald), active (violet → fuchsia), upcoming (muted). */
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
            i < activeIndex && 'bg-emerald-500/70 shadow-[0_0_8px_-1px_rgba(16,185,129,0.45)]',
            i === activeIndex &&
              'bg-gradient-to-r from-violet-500 via-fuchsia-500 to-violet-400 shadow-[0_0_10px_-2px_rgba(139,92,246,0.5)]',
            i > activeIndex && 'bg-muted/80 dark:bg-white/[0.06]',
          )}
        />
      ))}
    </div>
  );
}
