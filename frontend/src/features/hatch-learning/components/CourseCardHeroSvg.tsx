import { TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  /** Kept for API stability; all cards use the same hero. */
  courseKey: string;
  className?: string;
};

/**
 * Course-card cover — sales-themed growth icon (pipeline / quota trajectory).
 */
export function CourseCardHeroSvg({ courseKey: _courseKey, className }: Props) {
  return (
    <div
      className={cn(
        'pointer-events-none flex h-full w-full items-center justify-center overflow-hidden',
        'bg-gradient-to-br from-[color:var(--s2)] via-[color:var(--s3)] to-[color:var(--s2)]',
        className,
      )}
      aria-hidden
    >
      <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[color:var(--blue)]/[0.14] blur-2xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-10 h-32 w-32 rounded-full bg-[color:var(--blue)]/[0.09] blur-2xl" />
      <TrendingUp
        className="relative z-[1] h-11 w-11 shrink-0 text-[color:var(--blue)] sm:h-12 sm:w-12"
        strokeWidth={1.6}
        aria-hidden
      />
    </div>
  );
}
