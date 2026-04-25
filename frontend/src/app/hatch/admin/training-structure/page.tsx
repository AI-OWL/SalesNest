'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { CalendarClock, Check, Dna, ListChecks, Loader2, SkipForward, RotateCcw, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { appendQueryParam, useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { cn } from '@/lib/utils';
import {
  ChapterLabel,
  SetupHeadline,
  IconCircle,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import { getConfigureTrainingCoachInsight } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

type Duration = 'fast_track' | 'standard' | 'deep_ramp';

const DURATION_META: Record<
  Duration,
  { emoji: string; title: string; subtitle: string; hint: string }
> = {
  fast_track: {
    emoji: '⚡',
    title: 'Fast track',
    subtitle: '2–3 days, intensive',
    hint: 'Best for tight launches and experienced hires.',
  },
  standard: {
    emoji: '🕐',
    title: 'Standard',
    subtitle: '1 week, balanced',
    hint: 'A steady cadence for most sales teams.',
  },
  deep_ramp: {
    emoji: '△',
    title: 'Deep ramp',
    subtitle: '2–3 weeks, thorough',
    hint: 'Room for role-play and product depth.',
  },
};

function SectionTitle({
  icon: Icon,
  kicker,
  children,
  description,
  className,
}: {
  icon: LucideIcon;
  kicker: string;
  children: ReactNode;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn('space-y-2.5', className)}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/90 sm:text-[11px]">
        {kicker}
      </p>
      <h2 className="flex items-start gap-2.5 text-lg font-semibold leading-tight tracking-tight text-foreground sm:items-center sm:text-[1.125rem]">
        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-muted/35 text-muted-foreground shadow-sm ring-1 ring-black/[0.04] sm:mt-0 dark:border-white/10 dark:bg-white/[0.04] dark:ring-white/[0.04]">
          <Icon className="h-4 w-4" strokeWidth={2} aria-hidden />
        </span>
        <span className="min-w-0 flex-1 pt-0.5 sm:pt-0">{children}</span>
      </h2>
      {description ? (
        <p className="ml-0 text-[13px] font-normal leading-relaxed text-muted-foreground [text-wrap:pretty] sm:ml-[2.75rem]">
          {description}
        </p>
      ) : null}
    </div>
  );
}

export default function TrainingStructurePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromCompanyDna = searchParams.get('fromDna') === '1';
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
      if (fromCompanyDna) {
        router.push(appendQueryParam(paths.courseCreate, 'source', 'dna'));
      } else {
        router.push(paths.courseCreate);
      }
    }
  };

  if (loading && !hatchConfig) {
    return (
      <div className="py-10">
        <HatchFullPageSkeleton page="Training structure" detail="loading pacing, reminders, and completion rules" />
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
    <div className="w-full max-w-3xl mx-auto px-1 sm:px-0">
      <div className="page-enter">
        <header
          className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-b from-primary/[0.04] via-muted/20 to-card/40 px-5 py-7 text-center shadow-sm ring-1 ring-black/[0.03] dark:from-primary/[0.08] dark:via-white/[0.04] dark:to-card/40 dark:border-white/10 dark:ring-white/[0.04] sm:px-8 sm:py-9"
        >
          <span
            className="pointer-events-none absolute -left-8 top-0 h-32 w-32 rounded-full bg-fuchsia-500/12 blur-2xl dark:bg-fuchsia-500/20"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute -right-6 -top-4 h-28 w-28 rounded-full bg-primary/10 blur-2xl dark:bg-primary/18"
            aria-hidden
          />
          <div className="relative z-[1]">
            <ChapterLabel>Step 1 of 2</ChapterLabel>
            <SetupHeadline as="h1" className="mt-1.5">
              Configure training
            </SetupHeadline>
            <p className="mx-auto mt-2 max-w-[32rem] text-[13px] font-normal leading-relaxed text-muted-foreground [text-wrap:pretty] sm:text-sm">
              Set how reps experience the program: completion rules, how long the ramp should feel, and
              day-to-day pacing. You can revisit these anytime.
            </p>
          </div>
        </header>

        <div className="mt-5">
          <SetupAiCoachBanner className="rounded-2xl border-border/50 shadow-sm">
            {configureCoachInsight}
          </SetupAiCoachBanner>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-6 flex gap-3 rounded-2xl border border-destructive/35 bg-destructive/[0.09] px-4 py-3.5 text-sm text-destructive sm:px-5 [text-wrap:pretty]"
        >
          <span className="mt-0.5 inline-flex h-2 w-2 shrink-0 rounded-full bg-destructive" aria-hidden />
          {error}
        </div>
      ) : null}

      {fromCompanyDna ? (
        <div
          className="mt-6 overflow-hidden rounded-2xl border border-teal-500/25 bg-gradient-to-br from-teal-500/[0.1] via-teal-500/[0.04] to-transparent p-1 shadow-sm dark:border-teal-400/20 dark:from-teal-500/[0.12] dark:via-teal-500/[0.05]"
          role="status"
        >
          <div className="flex flex-col gap-3 rounded-[calc(1rem-2px)] bg-card/40 px-4 py-3.5 backdrop-blur-[1px] sm:flex-row sm:items-start sm:gap-4 sm:px-5 sm:py-4 dark:bg-card/30">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 shadow-inner ring-1 ring-teal-500/20 dark:text-teal-300">
              <Dna className="h-5 w-5" strokeWidth={2} aria-hidden />
            </div>
            <div className="min-w-0 text-left text-[13px] leading-relaxed [text-wrap:pretty] sm:pt-0.5">
              <p className="font-semibold text-foreground">You&rsquo;re continuing from Company DNA</p>
              <p className="mt-1.5 text-muted-foreground">
                Set these training rules, then tap <span className="font-medium text-foreground">Continue</span> to
                build your <strong>module path from your saved DNA</strong>. The Q&amp;A guided wizard is a
                different path (available from the course screen) if you&rsquo;d rather draft from
                questions.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mt-8 space-y-8 sm:mt-9">
        <section className="space-y-4 sm:space-y-5">
          <SectionTitle
            icon={ListChecks}
            kicker="How reps move through the course"
            description="Click a card to toggle. These work together: for example, &ldquo;must complete all&rdquo; means optional skips only apply when you allow them."
          >
            Completion rules
          </SectionTitle>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {rules.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={r.onToggle}
                  className={cn(
                    'hatch-setup-tile group flex min-h-[158px] flex-col rounded-2xl border bg-card p-4 text-left shadow-sm',
                    'transition-all duration-200',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    r.active
                      ? 'border-emerald-500/40 shadow-[0_12px_32px_-18px_rgba(16,185,129,0.45)] ring-1 ring-emerald-500/25 dark:border-emerald-500/35'
                      : 'border-border/70 hover:border-border hover:shadow-md dark:border-white/10',
                  )}
                >
                  <div className="mb-2 flex w-full items-start justify-between gap-2">
                    <IconCircle size={32} filled={r.active} className="shrink-0">
                      {r.active ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      ) : (
                        <Icon className="h-3.5 w-3.5 text-muted-foreground/90 transition-colors group-hover:text-foreground" />
                      )}
                    </IconCircle>
                    <span
                      className={cn(
                        'rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                        r.active
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {r.active ? 'On' : 'Off'}
                    </span>
                  </div>
                  <h3 className="text-[13px] font-semibold leading-snug tracking-tight text-foreground">
                    {r.title}
                  </h3>
                  <p className="mt-1.5 flex-1 text-xs font-normal leading-relaxed text-muted-foreground [text-wrap:pretty]">
                    {r.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-5 sm:space-y-6">
          <SectionTitle
            icon={Timer}
            kicker="Duration & pacing"
            description="Match ramp length to your team&rsquo;s needs. Pacing and reminders nudge day-to-day progress."
          >
            Program length
          </SectionTitle>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-3">
            {(['fast_track', 'standard', 'deep_ramp'] as Duration[]).map((d) => {
              const meta = DURATION_META[d];
              const selected = duration === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className={cn(
                    'group relative flex flex-col rounded-2xl border p-4 text-left transition-all duration-200',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    'sm:min-h-[200px] sm:items-stretch',
                    selected
                      ? 'border-primary/50 bg-primary/[0.05] shadow-md shadow-primary/20 ring-2 ring-primary/35 dark:shadow-lg dark:shadow-primary/10'
                      : 'border-border/80 bg-gradient-to-b from-card to-muted/20 hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-md dark:border-white/10 dark:from-card dark:to-white/[0.02]',
                  )}
                >
                  {selected ? (
                    <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-0.5 rounded-md border border-primary/25 bg-primary px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none tracking-wider text-primary-foreground shadow-sm">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      Active
                    </span>
                  ) : null}
                  <span
                    className="text-2xl leading-none transition-transform duration-200 group-hover:scale-110"
                    aria-hidden
                  >
                    {meta.emoji}
                  </span>
                  <span className="mt-2 text-[15px] font-semibold leading-tight tracking-tight text-foreground">
                    {meta.title}
                  </span>
                  <span className="mt-0.5 text-xs font-medium text-muted-foreground/95">{meta.subtitle}</span>
                  <p className="mt-3 line-clamp-2 flex-1 text-[12px] leading-relaxed text-muted-foreground/95 [text-wrap:pretty]">
                    {meta.hint}
                  </p>
                </button>
              );
            })}
          </div>

          <div
            className="hatch-setup-tile space-y-6 rounded-2xl border border-border/80 bg-gradient-to-b from-card via-card to-muted/10 p-5 shadow-md sm:p-6 dark:border-white/10 dark:via-card dark:to-white/[0.02]"
          >
            <div>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <Label className="text-[14px] font-semibold text-foreground">Modules per day</Label>
                <span className="text-sm font-bold tabular-nums text-foreground sm:text-base">{modulesPerDay}</span>
              </div>
              <p className="mt-0.5 text-xs font-normal leading-relaxed text-muted-foreground [text-wrap:pretty] sm:text-[13px]">
                A practical target for each training day. Reps with lighter calendars can go faster.
              </p>
              <input
                type="range"
                min={1}
                max={5}
                value={modulesPerDay}
                onChange={(e) => setModulesPerDay(Number(e.target.value))}
                className="mt-3.5 h-2.5 w-full max-w-full cursor-pointer rounded-full bg-muted accent-emerald-500 dark:accent-emerald-400"
              />
              <div className="mt-1.5 flex justify-between text-[10px] font-medium tabular-nums text-muted-foreground sm:px-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n} className={n === modulesPerDay ? 'font-bold text-foreground' : undefined}>
                    {n}
                  </span>
                ))}
              </div>
            </div>

            <div className="h-px w-full bg-border/60 dark:bg-white/10" />

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-3 sm:min-w-0 sm:flex-1 sm:pr-2">
                <div className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/30 text-muted-foreground">
                  <CalendarClock className="h-4 w-4" strokeWidth={2} aria-hidden />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-foreground">Daily reminder</p>
                  <p className="text-xs font-normal leading-relaxed text-muted-foreground [text-wrap:pretty] sm:text-[13px]">
                    Optional nudge to stay on track. We use your workspace timezone.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2.5 sm:shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={dailyReminder}
                  aria-label="Turn daily email reminder on or off"
                  onClick={() => setDailyReminder(!dailyReminder)}
                  className={cn(
                    'relative inline-flex h-7 w-12 items-center rounded-full border border-transparent transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2',
                    dailyReminder
                      ? 'bg-emerald-600 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.15)]'
                      : 'bg-muted dark:bg-zinc-700/90',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform dark:bg-zinc-100',
                      dailyReminder ? 'translate-x-7' : 'translate-x-1',
                    )}
                  />
                </button>
                <input
                  id="reminder-time"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  disabled={!dailyReminder}
                  className={cn(
                    'rounded-xl border border-border/80 bg-background px-2.5 py-2 text-sm font-medium',
                    'shadow-sm transition-[opacity,border-color]',
                    'disabled:cursor-not-allowed disabled:opacity-40',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25',
                    'dark:border-white/12 dark:bg-card',
                  )}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      <footer
        className={cn(
          'mt-10 flex flex-col items-stretch gap-3 border-t border-border/50 pt-8',
          'sm:mt-12 sm:flex-row sm:items-center',
          paths.isSetup ? 'sm:justify-end' : 'sm:justify-between',
        )}
      >
        {paths.isSetup ? null : (
          <Button
            variant="outline"
            className="h-11 rounded-xl border-border/80 bg-card/50 shadow-sm"
            asChild
          >
            <Link href={paths.dna}>Back</Link>
          </Button>
        )}
        <Button
          className="h-11 min-w-[min(100%,8.5rem)] rounded-xl font-semibold shadow-sm sm:min-w-[8.5rem]"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {saving ? 'Saving…' : 'Continue'}
        </Button>
      </footer>
    </div>
  );
}
