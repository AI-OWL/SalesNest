'use client';

/**
 * Full-screen gate before voice WebSocket connects for scenario practice.
 * 30s countdown with visibility pause + reset when the tab is hidden.
 */

import { useEffect, useRef, useState } from 'react';
import { Bot, Clock, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const TOTAL_SEC = 30;
const R = 44;
const C = 2 * Math.PI * R;

export interface ScenarioReviewGateProps {
  title: string;
  description: string;
  userRole: string;
  aiRole: string;
  difficultyLabel: string;
  objectives: string[];
  onStart: () => void;
  onCancel: () => void;
}

export function ScenarioReviewGate({
  title,
  description,
  userRole,
  aiRole,
  difficultyLabel,
  objectives,
  onStart,
  onCancel,
}: ScenarioReviewGateProps) {
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SEC);
  const pausedRef = useRef(false);
  const autoStartedRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const onVis = () => {
      if (typeof document === 'undefined') return;
      if (document.visibilityState === 'hidden') {
        setSecondsLeft(TOTAL_SEC);
        pausedRef.current = true;
      } else {
        pausedRef.current = false;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    onVis();
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      if (pausedRef.current) return;
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  useEffect(() => {
    if (secondsLeft !== 0 || autoStartedRef.current) return;
    autoStartedRef.current = true;
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    onStart();
  }, [secondsLeft, onStart]);

  const handleStartNow = () => {
    if (autoStartedRef.current) return;
    autoStartedRef.current = true;
    if (intervalRef.current) clearInterval(intervalRef.current);
    onStart();
  };

  const dashOffset = C * (1 - secondsLeft / TOTAL_SEC);

  return (
    <div
      className="fixed inset-0 z-[100] flex min-h-[100dvh] items-center justify-center bg-background/80 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scenario-review-title"
    >
      <div
        className={cn(
          'flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border/80 bg-card',
          'shadow-2xl shadow-black/20 ring-1 ring-black/5 dark:ring-white/10'
        )}
      >
        {/* Header */}
        <div className="border-b border-border/60 bg-gradient-to-b from-muted/30 to-muted/10 px-5 py-5 sm:px-8 sm:py-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Review your scenario
              </p>
              <h1
                id="scenario-review-title"
                className="mt-2 text-balance text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl"
              >
                {title}
              </h1>
            </div>
            <Badge
              variant="secondary"
              className="w-fit shrink-0 border border-border/60 bg-background/80 px-3 py-1 text-xs font-semibold"
            >
              {difficultyLabel}
            </Badge>
          </div>
        </div>

        {/* Scrollable body */}
        <div
          className="min-h-[12rem] max-h-[min(50vh,30rem)] space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-8 sm:py-6"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <section>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Scenario
            </p>
            <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/95">
              {description || 'No additional description was stored for this session.'}
            </p>
          </section>

          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            <div className="flex min-h-[5.5rem] flex-col rounded-xl border border-border/70 bg-muted/20 p-4">
              <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                <User className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                <p className="text-[11px] font-semibold uppercase tracking-wide">Your role</p>
              </div>
              <p className="text-sm font-medium leading-snug text-foreground">{userRole}</p>
            </div>
            <div className="flex min-h-[5.5rem] flex-col rounded-xl border border-border/70 bg-muted/20 p-4">
              <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                <Bot className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                <p className="text-[11px] font-semibold uppercase tracking-wide">AI is playing</p>
              </div>
              <p className="text-sm font-medium leading-snug text-foreground">{aiRole}</p>
            </div>
          </div>

          {objectives.length > 0 ? (
            <section>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Key objectives
              </p>
              <ul className="mt-3 space-y-2 pl-1 text-sm leading-relaxed text-foreground/95">
                {objectives.map((o, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden />
                    <span>{o}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        {/* Footer */}
        <div className="border-t border-border/60 bg-muted/15 px-5 py-5 sm:px-8 sm:py-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
            <div className="flex items-center gap-5">
              <div className="relative h-28 w-28 shrink-0" aria-live="polite" aria-atomic="true">
                <span className="sr-only">{secondsLeft} seconds until the call starts</span>
                <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden>
                  <circle
                    cx="50"
                    cy="50"
                    r={R}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    className="text-muted/35"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={R}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    className="text-primary transition-[stroke-dashoffset] duration-700 ease-linear"
                    strokeDasharray={C}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <span
                  className="absolute inset-0 flex flex-col items-center justify-center"
                  aria-hidden
                >
                  <span className="text-3xl font-bold tabular-nums tracking-tight text-foreground">
                    {secondsLeft}
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    sec
                  </span>
                </span>
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-foreground">
                  <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <p className="text-sm font-semibold">Auto-start</p>
                </div>
                <p className="max-w-[16rem] text-xs leading-relaxed text-muted-foreground">
                  The call begins when the timer reaches zero. If you switch tabs, the timer resets so you
                  don&apos;t miss the briefing.
                </p>
              </div>
            </div>

            <div className="flex w-full flex-col gap-3 sm:w-auto sm:min-w-[240px] sm:shrink-0">
              <Button type="button" size="lg" className="w-full font-semibold shadow-sm" onClick={handleStartNow}>
                Start call now
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full border-border/80 bg-background/50 font-medium"
                onClick={onCancel}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
