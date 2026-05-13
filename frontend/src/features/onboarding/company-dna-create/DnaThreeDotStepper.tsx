'use client';

import { cn } from '@/lib/utils';

/** Three-dot stepper: active step uses elongated pill with `--color-primary`. */
export function DnaThreeDotStepper({ activeIndex = 1 }: { activeIndex?: 0 | 1 | 2 }) {
  return (
    <div className="flex items-center justify-center gap-2" role="presentation" aria-hidden>
      {([0, 1, 2] as const).map((i) => (
        <span
          key={i}
          className={cn(
            'h-1.5 rounded-full transition-all duration-300 ease-out',
            i === activeIndex ? 'w-6 bg-[color:var(--color-primary)]' : 'w-1.5 bg-[color:var(--t3)] opacity-45',
          )}
        />
      ))}
    </div>
  );
}
