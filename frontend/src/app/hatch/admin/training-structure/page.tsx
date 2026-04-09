'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, Check, ListChecks, SkipForward, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { cn } from '@/lib/utils';
import {
  ChapterLabel,
  SetupHeadline,
  SetupChapterProgressBars,
  IconCircle,
} from '@/features/hatch-setup/components';

type Duration = 'fast_track' | 'standard' | 'deep_ramp';

const DURATION_META: Record<
  Duration,
  { emoji: string; title: string; subtitle: string }
> = {
  fast_track: { emoji: '⚡', title: 'Fast track', subtitle: '2–3 days, intensive' },
  standard: { emoji: '🕐', title: 'Standard', subtitle: '1 week, balanced' },
  deep_ramp: { emoji: '△', title: 'Deep ramp', subtitle: '2–3 weeks, thorough' },
};

export default function TrainingStructurePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const {
    hatchConfig,
    loading,
    saving,
    error,
    fetchHatchConfig,
    saveHatchConfig,
    clearError,
  } = useHatchAdminStore();

  const [duration, setDuration] = useState<Duration>('fast_track');
  const [mustCompleteAll, setMustCompleteAll] = useState(true);
  const [canSkipOptional, setCanSkipOptional] = useState(false);
  const [canRetryFailed, setCanRetryFailed] = useState(true);
  const [modulesPerDay, setModulesPerDay] = useState(3);
  const [dailyReminder, setDailyReminder] = useState(false);
  const [reminderTime, setReminderTime] = useState('09:00');

  useEffect(() => {
    fetchHatchConfig();
  }, [fetchHatchConfig]);

  useEffect(() => {
    if (hatchConfig) {
      setDuration((hatchConfig.training_duration as Duration) || 'fast_track');
      setMustCompleteAll(hatchConfig.must_complete_all_modules ?? true);
      setCanSkipOptional(hatchConfig.can_skip_optional ?? false);
      setCanRetryFailed(hatchConfig.can_retry_failed ?? true);
      const mix = hatchConfig.training_mix as Record<string, unknown> | null | undefined;
      if (mix && typeof mix.modules_per_day === 'number') {
        setModulesPerDay(Math.min(5, Math.max(1, mix.modules_per_day)));
      }
      if (mix && typeof mix.daily_reminder === 'boolean') {
        setDailyReminder(mix.daily_reminder);
      }
      if (mix && typeof mix.reminder_time === 'string') {
        setReminderTime(mix.reminder_time);
      }
    }
  }, [hatchConfig]);

  const handleSave = async () => {
    clearError();
    const prevMix = (hatchConfig?.training_mix as Record<string, unknown> | undefined) || {};
    const success = await saveHatchConfig({
      training_duration: duration,
      training_mix: {
        ...prevMix,
        modules_per_day: modulesPerDay,
        daily_reminder: dailyReminder,
        reminder_time: reminderTime,
      },
      must_complete_all_modules: mustCompleteAll,
      can_skip_optional: canSkipOptional,
      can_retry_failed: canRetryFailed,
    });
    if (success) {
      router.push(paths.courseCreate);
    }
  };

  if (loading && !hatchConfig) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const rules = [
    {
      key: 'all',
      title: 'Must complete all modules',
      description: 'Require new hires to finish every module before being marked complete.',
      active: mustCompleteAll,
      onToggle: () => setMustCompleteAll(!mustCompleteAll),
      icon: ListChecks,
    },
    {
      key: 'skip',
      title: 'Can skip optional modules',
      description: 'Allow skipping modules marked optional.',
      active: canSkipOptional,
      onToggle: () => setCanSkipOptional(!canSkipOptional),
      icon: SkipForward,
    },
    {
      key: 'retry',
      title: 'Can retry failed modules',
      description: 'Let reps retry modules they did not pass.',
      active: canRetryFailed,
      onToggle: () => setCanRetryFailed(!canRetryFailed),
      icon: RotateCcw,
    },
  ] as const;

  return (
    <div className="w-full">
      <header className="mx-auto mb-6 max-w-[500px] text-center lg:mb-8">
        <ChapterLabel>Chapter three</ChapterLabel>
        <SetupHeadline as="h1" className="mt-2">
          Configure training
        </SetupHeadline>
        <p className="mx-auto mt-2 max-w-[500px] text-sm text-muted-foreground">
          Set completion rules, duration, and pacing before you generate your course.
        </p>
        <div className="mx-auto mt-6 flex max-w-[200px] flex-col gap-2">
          <SetupChapterProgressBars activeIndex={2} />
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="mx-auto mb-6 max-w-3xl rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <section className="mx-auto mb-10 max-w-5xl">
        <p className="mb-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Completion rules
        </p>
        <div className="grid gap-4 md:grid-cols-3 md:gap-6">
          {rules.map((r) => {
            const Icon = r.icon;
            return (
              <button
                key={r.key}
                type="button"
                onClick={r.onToggle}
                className={cn(
                  'flex min-h-[180px] flex-col rounded-lg border border-border bg-card p-6 text-left shadow-sm transition-opacity',
                  r.active ? 'opacity-100' : 'opacity-90',
                )}
              >
                <IconCircle size={40} filled={r.active} className="mb-4">
                  {r.active ? <Check className="h-5 w-5" strokeWidth={2.5} /> : <Icon className="h-5 w-5" />}
                </IconCircle>
                <h3 className="text-lg font-semibold text-foreground">{r.title}</h3>
                <p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">{r.description}</p>
                <p className="mt-3 text-xs font-medium text-muted-foreground">
                  {r.active ? 'Active' : 'Tap to enable'}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-5xl rounded-lg border border-border bg-muted/50 p-6 shadow-sm dark:bg-muted/20 sm:p-8">
        <ChapterLabel>Duration &amp; pacing</ChapterLabel>
        <p className="mt-2 text-sm text-muted-foreground">Choose an intensity. You can change this later.</p>

        <div className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
          {(['fast_track', 'standard', 'deep_ramp'] as Duration[]).map((d) => {
            const meta = DURATION_META[d];
            const selected = duration === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setDuration(d)}
                className={cn(
                  'relative flex flex-col items-center gap-2 px-4 py-6 text-center transition-colors',
                  selected ? 'bg-card' : 'bg-background/80 dark:bg-background/40',
                )}
              >
                {selected ? (
                  <span className="absolute right-2 top-2 rounded-md border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    Selected
                  </span>
                ) : null}
                <span className="text-2xl leading-none" aria-hidden>
                  {meta.emoji}
                </span>
                <span className="text-sm font-semibold text-foreground">{meta.title}</span>
                <span className="text-xs text-muted-foreground">{meta.subtitle}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 space-y-5 rounded-lg border border-border bg-card p-5 shadow-sm">
          <div>
            <Label className="text-base font-medium">Modules per day: {modulesPerDay}</Label>
            <p className="mt-1 text-sm text-muted-foreground">
              How many modules reps should aim to complete each training day.
            </p>
            <input
              type="range"
              min={1}
              max={5}
              value={modulesPerDay}
              onChange={(e) => setModulesPerDay(Number(e.target.value))}
              className="mt-4 w-full accent-foreground"
            />
          </div>
          <div className="flex flex-col gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Label className="text-base font-medium">Daily reminder</Label>
              <p className="text-sm text-muted-foreground">Email nudge to stay on pace.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={dailyReminder}
                onClick={() => setDailyReminder(!dailyReminder)}
                className={cn(
                  'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                  dailyReminder ? 'bg-foreground' : 'bg-muted',
                )}
              >
                <span
                  className={cn(
                    'inline-block h-4 w-4 transform rounded-full bg-background transition-transform',
                    dailyReminder ? 'translate-x-6' : 'translate-x-1',
                  )}
                />
              </button>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                disabled={!dailyReminder}
                className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm disabled:opacity-50"
              />
            </div>
          </div>
        </div>
      </section>

      <footer className="mx-auto mt-8 flex max-w-5xl flex-col items-center gap-3 sm:flex-row sm:justify-between">
        <Button variant="outline" asChild>
          <Link href={paths.messaging}>Back</Link>
        </Button>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {saving ? 'Saving…' : 'Continue'}
        </Button>
      </footer>
    </div>
  );
}
