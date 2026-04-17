'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, Check, ListChecks, SkipForward, RotateCcw, Clock, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { cn } from '@/lib/utils';
import {
  ChapterLabel,
  SetupHeadline,
  DnaFormSection,
  DnaLiveAiTips,
  IconCircle,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import {
  getConfigureTrainingCoachInsight,
  getConfigureTrainingLiveTipLines,
} from '@/features/hatch-setup/lib/hatchSetupInsights';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import {
  HATCH_SETUP_FLOW_CONTENT_MAX,
  HATCH_SETUP_FLOW_FOOTER_BAR_CLASS,
  HATCH_SETUP_FLOW_HEADLINE_ACCENT_CLASS,
  HATCH_SETUP_FLOW_MAIN_SHELL_CLASS,
} from '@/components/hatch/hatchUiTokens';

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
  const { isSetup } = paths;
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

  const trainingLiveTips = useMemo(
    () =>
      getConfigureTrainingLiveTipLines({
        duration,
        mustCompleteAll,
        modulesPerDay,
      }),
    [duration, mustCompleteAll, modulesPerDay],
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
    const loadingBody = (
      <div className="flex min-h-[320px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
    return isSetup ? loadingBody : <HatchLeadLibraryPageChrome>{loadingBody}</HatchLeadLibraryPageChrome>;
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

  const pageBody = (
    <div className={cn('mx-auto w-full', HATCH_SETUP_FLOW_CONTENT_MAX)}>
      <header className="mb-8 space-y-3">
        <ChapterLabel>Chapter three</ChapterLabel>
        <SetupHeadline as="h1" className="text-balance text-[1.625rem] font-semibold sm:text-[1.75rem]">
          Configure training
        </SetupHeadline>
        <div className={HATCH_SETUP_FLOW_HEADLINE_ACCENT_CLASS} aria-hidden />
        <p className="max-w-3xl text-[15px] font-normal leading-relaxed text-muted-foreground">
          Set completion rules, duration, and pacing before you generate your course.
        </p>
      </header>

      <div className="mb-6">
        <SetupAiCoachBanner>{configureCoachInsight}</SetupAiCoachBanner>
      </div>

      <div className="flex flex-col gap-6">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-4 py-3 text-sm text-[var(--sn-red)] shadow-sm"
          >
            {error}
          </div>
        ) : null}

        <div className={HATCH_SETUP_FLOW_MAIN_SHELL_CLASS}>
          <div className="relative space-y-8 p-5 sm:p-6">
            <div className="flex w-full flex-wrap items-start justify-between gap-4 border-b border-border/50 pb-6 dark:border-white/[0.06]">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">Rules &amp; pacing</h2>
                <p className="text-[14px] font-normal leading-relaxed text-muted-foreground">
                  Decide how strict training should be and how quickly reps move through modules.
                </p>
              </div>
            </div>

            <DnaLiveAiTips title="Suggestions for this page" lines={trainingLiveTips} />

            <DnaFormSection
              variant="attention"
              icon="lightbulb"
              title="Completion rules"
              subtitle="Click a card to toggle — stricter paths keep reporting clean for managers."
            >
              <div className="grid gap-3 md:grid-cols-3 md:gap-3">
                {rules.map((r) => {
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.key}
                      type="button"
                      onClick={r.onToggle}
                      className={cn(
                        'flex flex-col rounded-xl border p-3.5 text-left shadow-sm transition-all outline-none sm:p-4',
                        'focus-visible:ring-0 focus-visible:ring-offset-0',
                        r.active
                          ? 'border-amber-500/55 border-l-[3px] border-l-amber-500/90 bg-gradient-to-br from-amber-500/[0.14] via-transparent to-transparent shadow-[0_0_0_1px_rgba(245,158,11,0.25)] dark:border-amber-400/40 dark:from-amber-500/18'
                          : 'border-border/70 border-l-[3px] border-l-sky-500/35 bg-gradient-to-br from-sky-500/[0.06] via-transparent to-transparent dark:border-white/[0.08] dark:from-sky-500/10',
                      )}
                    >
                      <IconCircle
                        size={32}
                        filled={r.active}
                        filledTone="amber"
                        emptied="neutral"
                        className="mb-2 shrink-0"
                      >
                        {r.active ? (
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        ) : (
                          <Icon className="h-3.5 w-3.5 opacity-90" />
                        )}
                      </IconCircle>
                      <h3 className="text-[13px] font-semibold leading-tight tracking-tight text-foreground">{r.title}</h3>
                      <p className="mt-1.5 flex-1 text-xs font-normal leading-snug text-muted-foreground">{r.description}</p>
                      <p className="mt-2 text-[11px] font-medium">
                        <span className={r.active ? 'font-semibold text-amber-900 dark:text-amber-100' : 'text-muted-foreground'}>
                          {r.active ? 'On' : 'Off'}
                        </span>
                      </p>
                    </button>
                  );
                })}
              </div>
            </DnaFormSection>

            <DnaFormSection
              variant="attention"
              icon="lightbulb"
              title="Duration & pacing"
              subtitle="Choose an intensity — you can change this later without losing progress."
            >
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/80 dark:border-white/[0.08] sm:grid-cols-3">
                {(['fast_track', 'standard', 'deep_ramp'] as Duration[]).map((d) => {
                  const meta = DURATION_META[d];
                  const selected = duration === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDuration(d)}
                      className={cn(
                        'relative flex flex-col items-center gap-1 px-3 py-3 text-center outline-none transition-colors sm:py-3.5',
                        'focus-visible:ring-0 focus-visible:ring-offset-0',
                        selected
                          ? 'border border-[var(--sn-red-border)]/80 bg-card shadow-sm dark:border-[var(--sn-red-border)]/60 dark:bg-card'
                          : 'border border-transparent bg-background/80 dark:bg-muted/25',
                      )}
                    >
                      {selected ? (
                        <span className="absolute right-1.5 top-1.5 rounded border border-[var(--sn-red-border)] bg-[var(--sn-red)] px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-white shadow-sm">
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

              <div
                className={cn(
                  'sn-panel-dark mt-6 space-y-5 rounded-xl border border-border/80 p-4 sm:p-5',
                  'dark:border-white/[0.08]',
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-900 dark:text-amber-200"
                    aria-hidden
                  >
                    <Clock className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <h3 className="text-[13px] font-semibold leading-tight tracking-tight text-foreground">
                      Modules &amp; reminders
                    </h3>
                    <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                      Pacing nudges help reps finish on time without nagging.
                    </p>
                  </div>
                </div>
                <div>
                  <Label className="text-[13px] font-semibold text-foreground">Modules per day</Label>
                  <p className="mt-0.5 text-xs font-normal leading-snug text-muted-foreground">
                    Set how many modules reps should aim to finish each training day (1–5).
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center gap-1 rounded-xl border border-border/70 bg-background/90 p-1 shadow-sm dark:border-white/[0.12] dark:bg-[hsl(226_38%_7%)]">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 shrink-0 rounded-lg text-foreground hover:bg-muted/80"
                        disabled={modulesPerDay <= 1}
                        onClick={() => setModulesPerDay((n) => Math.max(1, n - 1))}
                        aria-label="Decrease modules per day"
                      >
                        <Minus className="h-4 w-4" />
                      </Button>
                      <span className="min-w-[2.5rem] text-center text-lg font-semibold tabular-nums text-foreground">
                        {modulesPerDay}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 shrink-0 rounded-lg text-foreground hover:bg-muted/80"
                        disabled={modulesPerDay >= 5}
                        onClick={() => setModulesPerDay((n) => Math.min(5, n + 1))}
                        aria-label="Increase modules per day"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                    <span className="text-xs text-muted-foreground">Tap + or − to adjust.</span>
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08]">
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
                        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full outline-none transition-colors',
                        'focus-visible:ring-2 focus-visible:ring-amber-500/35 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                        dailyReminder
                          ? 'bg-gradient-to-r from-amber-600 to-[var(--sn-red)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)]'
                          : 'bg-muted dark:bg-white/10',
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
                      className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm outline-none transition-shadow disabled:opacity-50 dark:border-white/[0.08] focus-visible:border-border focus-visible:ring-2 focus-visible:ring-amber-500/25 focus-visible:ring-offset-0"
                    />
                  </div>
                </div>
              </div>
            </DnaFormSection>
          </div>
        </div>

        <div className={HATCH_SETUP_FLOW_FOOTER_BAR_CLASS}>
          <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground" asChild>
            <Link href={paths.messaging}>Back</Link>
          </Button>
          <Button className="rounded-xl" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {saving ? 'Saving…' : 'Continue'}
          </Button>
        </div>
      </div>
    </div>
  );

  return isSetup ? pageBody : <HatchLeadLibraryPageChrome>{pageBody}</HatchLeadLibraryPageChrome>;
}
