'use client';

import { useEffect, useMemo, useState } from 'react';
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
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import { getConfigureTrainingCoachInsight } from '@/features/hatch-setup/lib/hatchSetupInsights';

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

  const configureCoachInsight = useMemo(
    () => getConfigureTrainingCoachInsight({ duration, mustCompleteAll }),
    [duration, mustCompleteAll],
  );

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
      description: 'Require new reps to finish every module before being marked complete.',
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
      <header className="mx-auto mb-4 max-w-[500px] text-center lg:mb-5">
        <ChapterLabel>Chapter three</ChapterLabel>
        <SetupHeadline as="h1" className="mt-1.5">
          Configure training
        </SetupHeadline>
        <p className="mx-auto mt-1.5 max-w-[420px] text-[13px] font-normal leading-snug text-muted-foreground">
          Set completion rules, duration, and pacing before you generate your course.
        </p>
        <div className="mx-auto mt-3 flex max-w-[180px] flex-col gap-1">
          <SetupChapterProgressBars activeIndex={2} />
        </div>
      </header>

      <div className="mx-auto mb-6 max-w-3xl">
        <SetupAiCoachBanner>{configureCoachInsight}</SetupAiCoachBanner>
      </div>

      {error ? (
        <div
          role="alert"
          className="mx-auto mb-6 max-w-3xl rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <section className="mx-auto mb-6 max-w-5xl">
        <p className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-emerald-500/90" aria-hidden />
          Completion rules
        </p>
        <div className="grid gap-3 md:grid-cols-3 md:gap-3">
          {rules.map((r) => {
            const Icon = r.icon;
            return (
              <button
                key={r.key}
                type="button"
                onClick={r.onToggle}
                className={cn(
                  'hatch-setup-tile flex flex-col rounded-xl border bg-card p-3.5 text-left shadow-sm transition-[opacity,box-shadow,border-color] sm:p-4 dark:shadow-none',
                  r.active
                    ? 'border-emerald-500/35 opacity-100 ring-1 ring-emerald-500/20 dark:border-emerald-500/25'
                    : 'border-border opacity-100 ring-1 ring-violet-600/20 dark:border-violet-500/20',
                )}
              >
                <IconCircle size={32} filled={r.active} className="mb-2 shrink-0">
                  {r.active ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                  ) : (
                    <Icon className="h-3.5 w-3.5 opacity-90" />
                  )}
                </IconCircle>
                <h3 className="text-[13px] font-semibold leading-tight tracking-tight text-foreground">{r.title}</h3>
                <p className="mt-1.5 flex-1 text-xs font-normal leading-snug text-muted-foreground">{r.description}</p>
                <p className="mt-2 text-[11px] font-medium">
                  <span
                    className={
                      r.active
                        ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                        : 'text-violet-900/90 dark:text-violet-300/70'
                    }
                  >
                    {r.active ? 'On' : 'Off'}
                  </span>
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="hatch-setup-well mx-auto max-w-5xl rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5 dark:border-transparent dark:bg-transparent dark:shadow-none">
        <ChapterLabel>Duration &amp; pacing</ChapterLabel>
        <p className="mt-1 text-xs font-normal leading-snug text-muted-foreground">
          Choose an intensity. You can change this later.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-3">
          {(['fast_track', 'standard', 'deep_ramp'] as Duration[]).map((d) => {
            const meta = DURATION_META[d];
            const selected = duration === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setDuration(d)}
                className={cn(
                  'relative flex flex-col items-center gap-1 px-3 py-3 text-center transition-colors sm:py-3.5',
                  selected
                    ? 'bg-card shadow-sm ring-2 ring-inset ring-violet-600/55 dark:bg-card dark:ring-violet-400/35'
                    : 'bg-background/80 dark:bg-muted/25',
                )}
              >
                {selected ? (
                  <span className="absolute right-1.5 top-1.5 rounded border border-violet-500/40 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-white shadow-sm">
                    Selected
                  </span>
                ) : null}
                <span className="text-[22px] leading-none sm:text-2xl" aria-hidden>
                  {meta.emoji}
                </span>
                <span className="text-[13px] font-semibold leading-tight tracking-tight text-foreground">{meta.title}</span>
                <span className="text-xs font-normal leading-snug text-muted-foreground">{meta.subtitle}</span>
              </button>
            );
          })}
        </div>

        <div className="hatch-setup-tile mt-3 space-y-4 rounded-xl border border-border bg-background p-3.5 shadow-sm sm:p-4 dark:border-transparent dark:shadow-none">
          <div>
            <Label className="text-[13px] font-semibold text-foreground">Modules per day: {modulesPerDay}</Label>
            <p className="mt-0.5 text-xs font-normal leading-snug text-muted-foreground">
              How many modules reps should aim to complete each training day.
            </p>
            <input
              type="range"
              min={1}
              max={5}
              value={modulesPerDay}
              onChange={(e) => setModulesPerDay(Number(e.target.value))}
              className="mt-3 h-2 w-full cursor-pointer accent-emerald-500"
            />
          </div>
          <div className="flex flex-col gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Label className="text-[13px] font-semibold text-foreground">Daily reminder</Label>
              <p className="text-xs font-normal leading-snug text-muted-foreground">Email nudge to stay on pace.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={dailyReminder}
                onClick={() => setDailyReminder(!dailyReminder)}
                className={cn(
                  'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                  dailyReminder
                    ? 'bg-emerald-600 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]'
                    : 'bg-violet-950/50 dark:bg-violet-950/60',
                )}
              >
                <span
                  className={cn(
                    'inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform dark:bg-zinc-100',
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

      <footer className="mx-auto mt-5 flex max-w-5xl flex-col items-center gap-2 sm:flex-row sm:justify-between">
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
