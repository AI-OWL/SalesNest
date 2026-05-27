'use client';

import { useId } from 'react';
import { Sparkles } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import type { CoachHints } from '@/features/onboarding/fetchCoachHints';

/**
 * Desktop fixed rail: below app header (`h-14`) + sticky progress strip.
 * Adjust both if progress bar height changes.
 */
export const onboardingCoachRailLayout = {
  top: 'top-[7.5rem]',
  height: 'h-[calc(100vh-7.5rem)]',
} as const;

function CoachSkeleton({ rail }: { rail?: boolean }) {
  const reduced = usePrefersReducedMotion();
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton
        className={cn(
          rail ? 'h-4 w-[88%]' : 'h-5 w-[min(100%,28rem)]',
          'motion-reduce:animate-none motion-reduce:opacity-80'
        )}
      />
      <div className={cn('space-y-3', !rail && 'md:grid md:grid-cols-2 md:gap-3')}>
        {(rail ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5]).map((i) => (
          <div key={i} className="flex gap-2">
            <Skeleton
              className={cn(
                'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                'motion-reduce:animate-none motion-reduce:opacity-80'
              )}
            />
            <Skeleton
              className={cn(
                'h-3.5 flex-1',
                'motion-reduce:animate-none motion-reduce:opacity-80',
                i % 3 === 0 ? 'max-w-[92%]' : i % 3 === 1 ? 'max-w-[88%]' : 'max-w-[84%]'
              )}
            />
          </div>
        ))}
      </div>
      <Skeleton
        className={cn('h-2.5 w-2/3 max-w-md', 'motion-reduce:animate-none motion-reduce:opacity-80')}
      />
    </div>
  );
}

type FootnoteVariant = 'individual' | 'team';

type Props = {
  hints: CoachHints;
  /** True while a follow-up fetch is in flight (shows refresh skeleton overlay) */
  hintsLoading: boolean;
  footnoteVariant?: FootnoteVariant;
  /**
   * `stack` — full-width band for mobile / top of flow.
   * `rail` — narrow column for the fixed right panel (desktop).
   */
  variant?: 'stack' | 'rail';
};

function footnoteFor(hints: CoachHints, variant: FootnoteVariant) {
  if (hints.source === 'ai') {
    return variant === 'team'
      ? 'Suggestions grounded in your inputs. After login, Training Hub, Hatch, and scenarios stay scoped to the vertical you set here.'
      : 'Suggestions grounded in what you entered. After login, Training Hub, Hatch, and scenarios stay scoped to the vertical you set here.';
  }
  return variant === 'team'
    ? 'Guidance updates as you add company context. Your workspace keeps a single industry — unrelated verticals stay hidden after signup.'
    : 'Guidance updates as you fill each section. Your workspace keeps a single industry — unrelated verticals stay hidden after signup.';
}

/**
 * Live coach for onboarding: use `stack` in the main scroll column (e.g. mobile),
 * and `rail` inside the fixed right panel on large screens.
 */
export function OnboardingCoachInsightsPanel({
  hints,
  hintsLoading,
  footnoteVariant = 'individual',
  variant = 'stack',
}: Props) {
  const reduced = usePrefersReducedMotion();
  const rail = variant === 'rail';
  const headingId = useId();

  return (
    <section
      className={cn('w-full', !rail && 'mb-10')}
      aria-busy={hintsLoading}
      aria-labelledby={headingId}
    >
      <div
        className={cn(
          'relative overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/[0.09] via-background/40 to-transparent shadow-sm',
          rail
            ? 'rounded-xl px-5 py-5 sm:px-6 sm:py-5 md:px-7 md:py-6 xl:px-8'
            : 'p-6 md:p-8'
        )}
        aria-live="polite"
      >
        <div className={cn('mb-3 flex flex-wrap items-center gap-2 text-primary', rail && 'mb-2.5')}>
          <Sparkles className={cn('shrink-0 text-primary', rail ? 'h-4 w-4' : 'h-5 w-5')} aria-hidden />
          <p
            id={headingId}
            className={cn(
              'font-semibold uppercase tracking-wider',
              rail ? 'text-[10px] xl:text-xs' : 'text-xs md:text-sm'
            )}
          >
            Live coach
          </p>
        </div>

        <div className={cn('relative', rail ? 'min-h-[180px]' : 'min-h-[240px] md:min-h-[200px]')}>
          <div
            className={cn(
              'transition-opacity duration-300 ease-out motion-reduce:transition-none',
              hintsLoading && (reduced ? 'opacity-25' : 'opacity-[0.22] blur-[0.3px]')
            )}
          >
            <p
              className={cn(
                'font-semibold leading-snug tracking-tight text-black dark:text-foreground',
                rail
                  ? 'text-sm leading-snug xl:text-[0.95rem]'
                  : 'max-w-4xl text-lg md:text-xl'
              )}
            >
              {hints.headline}
            </p>
            <ul
              className={cn(
                'list-none text-sm leading-relaxed text-muted-foreground',
                rail ? 'mt-4 space-y-2.5' : 'mt-5 grid gap-x-8 gap-y-2.5 md:grid-cols-2 md:text-[0.9375rem]'
              )}
            >
              {hints.bullets.map((b) => (
                <li key={b} className="flex gap-2.5">
                  <span
                    className={cn(
                      'mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/80',
                      rail && 'mt-1.5 h-1 w-1'
                    )}
                    aria-hidden
                  />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <p
              className={cn(
                'mt-4 max-w-3xl text-muted-foreground/90',
                rail ? 'text-[10px] leading-relaxed xl:text-xs' : 'mt-6 text-xs md:text-sm'
              )}
            >
              {footnoteFor(hints, footnoteVariant)}
            </p>
          </div>
          {hintsLoading ? (
            <div
              className={cn(
                'pointer-events-none absolute inset-0 z-[1] flex flex-col rounded-md',
                'bg-background/55 px-1 py-1 backdrop-blur-[2px]',
                !reduced && 'animate-in fade-in-0 duration-200',
                'motion-reduce:animate-none'
              )}
            >
              <CoachSkeleton rail={rail} />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
