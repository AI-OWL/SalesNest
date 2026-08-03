import { cn } from '@/lib/utils';

/**
 * One horizontal “chapter” segment track , all theme tokens (no mixed accent colors).
 * Use under the main setup stepper for a single coherent progress read.
 */
export function SetupChapterProgressBars({
  activeIndex,
  total = 5,
  className,
  'aria-label': ariaLabel = 'Setup chapter',
}: {
  activeIndex: number;
  total?: number;
  className?: string;
  'aria-label'?: string;
}) {
  return (
    <div
      className={cn('flex w-full min-w-0 items-center gap-1.5 sm:gap-2', className)}
      role="img"
      aria-label={ariaLabel}
    >
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={cn(
            'h-1 min-h-0 flex-1 rounded-full transition-all duration-300',
            i < activeIndex && 'bg-primary/45',
            i === activeIndex && 'bg-primary shadow-sm ring-1 ring-primary/25',
            i > activeIndex && 'bg-muted/90 dark:bg-white/[0.08]',
          )}
        />
      ))}
    </div>
  );
}
