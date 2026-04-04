'use client';

import { useEffect, useState } from 'react';
import { Loader2, Clock } from 'lucide-react';
import type { PlaygroundScenario } from '@/features/playground/api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const SCENARIO_REVIEW_SECONDS = 30;

function displayTags(tags: string[]) {
  return tags.filter((t) => !t.startsWith('focus:'));
}

interface ScenarioReviewBeforeCallDialogProps {
  scenario: PlaygroundScenario | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after the review countdown; must start the session and navigate. */
  onProceed: (scenario: PlaygroundScenario) => Promise<void>;
}

export function ScenarioReviewBeforeCallDialog({
  scenario,
  open,
  onOpenChange,
  onProceed,
}: ScenarioReviewBeforeCallDialogProps) {
  const [secondsLeft, setSecondsLeft] = useState(SCENARIO_REVIEW_SECONDS);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !scenario) {
      setSecondsLeft(SCENARIO_REVIEW_SECONDS);
      setStarting(false);
      setError(null);
      return;
    }

    setSecondsLeft(SCENARIO_REVIEW_SECONDS);
    setStarting(false);
    setError(null);

    let alive = true;
    let remaining = SCENARIO_REVIEW_SECONDS;

    const id = window.setInterval(() => {
      if (!alive) return;
      remaining -= 1;
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(id);
        alive = false;
        setStarting(true);
        void (async () => {
          try {
            await onProceed(scenario);
          } catch (e) {
            setStarting(false);
            setError(e instanceof Error ? e.message : 'Could not start the call');
            setSecondsLeft(SCENARIO_REVIEW_SECONDS);
          }
        })();
      }
    }, 1000);

    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [open, scenario?.id, onProceed, scenario]);

  const tags = scenario ? displayTags(scenario.tags) : [];
  const canDismiss = !starting;

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty.toLowerCase()) {
      case 'easy':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800';
      case 'medium':
        return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800';
      case 'hard':
        return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-800';
      default:
        return 'bg-muted/40 text-foreground border-border';
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => canDismiss && onOpenChange(next)}>
      <DialogContent
        className={cn(
          'max-h-[min(90vh,720px)] max-w-lg gap-0 overflow-hidden p-0 sm:max-w-xl',
          starting && '[&>button]:hidden'
        )}
        onPointerDownOutside={(e) => {
          if (!canDismiss) e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          if (!canDismiss) e.preventDefault();
        }}
      >
        {scenario ? (
          <>
            <DialogHeader className="space-y-3 border-b border-border px-6 py-5 text-left">
              <DialogTitle className="pr-8 text-xl font-semibold leading-snug">
                {scenario.title}
              </DialogTitle>
              <DialogDescription className="text-left text-sm leading-relaxed text-muted-foreground">
                Read the full situation below. Your practice call will start automatically in{' '}
                <span className="font-semibold tabular-nums">{secondsLeft}</span>{' '}
                {secondsLeft === 1 ? 'second' : 'seconds'}.
              </DialogDescription>
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1.5 text-sm font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                <Clock className="h-4 w-4" />
                <span className="tabular-nums">{secondsLeft}s</span>
                <span className="text-xs">remaining</span>
              </div>
            </DialogHeader>

            <div className="max-h-[min(42vh,320px)] space-y-5 overflow-y-auto px-6 py-5">
              {scenario.description ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Situation
                  </p>
                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">
                    {scenario.description}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No additional description for this scenario.</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize',
                    getDifficultyColor(scenario.difficulty)
                  )}
                >
                  {scenario.difficulty}
                </span>
                {scenario.persona_name ? (
                  <span className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
                    {scenario.persona_name}
                  </span>
                ) : null}
                {typeof scenario.estimated_duration_minutes === 'number' &&
                scenario.estimated_duration_minutes > 0 ? (
                  <span className="rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-muted-foreground">
                    ~{scenario.estimated_duration_minutes} min
                  </span>
                ) : null}
              </div>

              {tags.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Tags
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {error ? (
              <div className="border-t border-destructive/20 bg-destructive/10 px-6 py-3 text-sm font-medium text-destructive">
                {error}
              </div>
            ) : null}

            <DialogFooter className="flex-row items-center justify-between gap-3 border-t border-border bg-muted/30 px-6 py-4">
              {starting ? (
                <div className="flex w-full items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Starting your call…
                </div>
              ) : (
                <>
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={() => onOpenChange(false)}
                    className="min-w-[100px]"
                  >
                    Cancel
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Wait for the timer or cancel to pick another scenario.
                  </p>
                </>
              )}
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}