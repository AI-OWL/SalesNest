'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  Mic,
  Target,
  Zap,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import type { WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { analyticsRangeLabel } from '@/lib/analytics/analyticsDateRange';
import { repAnalyticsQueryKey, repAnalyticsUrl } from './repAnalyticsFetch';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import { RepLiveCoachStrip } from './RepLiveCoachStrip';
import { RepWeeklyGlancePanel } from './RepWeeklyGlancePanel';
import { formatSkillLabel } from './repAnalyticsCopy';
import {
  RepAnalyticsCardHeader,
  RepAnalyticsEmptyState,
  RepSkillScoreBar,
  repAnalyticsCardSurface,
  scoreTextTone,
} from './RepAnalyticsCards';

// ─── Types ────────────────────────────────────────────────────────────────────

export type CallProfileData = {
  calls_analyzed: number;
  dimensions: {
    tonality: number;
    pacing: number;
    objection_handling: number;
    talk_listen_ratio: number;
  } | null;
  voice: {
    sessions_with_audio: number;
    avg_wpm: number | null;
    avg_filler_count: number | null;
    scores: Record<string, number>;
    top_strengths: string[];
    top_improvements: string[];
  } | null;
};

export type ModuleScoreItem = {
  label: string;
  score: number;
  breakdown: {
    quiz_score: number | null;
    activity_score: number | null;
    voice_score: number | null;
  };
};

export type ConsistencyHeatmapData = {
  dates: string[];
  counts: number[];
};

const SURFACE = repAnalyticsCardSurface;

const DIM_LABELS: Record<string, string> = {
  tonality: 'Vibe Check',
  pacing: 'Tempo Master',
  objection_handling: 'Pushback Pro',
  talk_listen_ratio: 'Ear Mode',
};

const VOICE_LABELS: Record<string, string> = {
  vocal_confidence: 'Mic Swagger',
  energy_enthusiasm: 'Spark',
  speaking_pace: 'RPM',
  filler_words: 'No Um Zone',
  pause_quality: 'Power Pauses',
  overall_vocal: 'Voice Game',
};

// ─── Call dimensions ──────────────────────────────────────────────────────────

export function CallDimensionsCard({ data, loading }: { data: CallProfileData | null; loading: boolean }) {
  if (loading) {
    return (
      <div className={cn(SURFACE, 'px-5 py-6 sm:px-6')}>
        <Skeleton className="mb-4 h-10 w-48 rounded bg-[color:var(--s2)]" />
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full rounded bg-[color:var(--s2)]" />
          ))}
        </div>
      </div>
    );
  }

  const dims = data?.dimensions;
  const n = data?.calls_analyzed ?? 0;

  return (
    <div className={cn(SURFACE, 'px-5 py-6 sm:px-6')}>
      <RepAnalyticsCardHeader
        icon={Target}
        title="Call quality breakdown"
        subtitle={
          n > 0
            ? `${n} scored call${n === 1 ? '' : 's'} averaged. Tap any bar for your fix.`
            : 'Score a practice call to unlock your dimension averages.'
        }
      />
      {dims ? (
        <div className="space-y-1">
          {Object.entries(dims).map(([key, score]) => (
            <RepSkillScoreBar
              key={key}
              label={DIM_LABELS[key] ?? formatSkillLabel(key)}
              score={score}
              skillKey={key}
              expandFix
            />
          ))}
        </div>
      ) : (
        <RepAnalyticsEmptyState message="Hop on a voice session. We will average your vibe, tempo, pushback game, and ear mode right here." />
      )}
    </div>
  );
}

// ─── Voice profile ────────────────────────────────────────────────────────────

export function VoiceProfileCard({ data, loading }: { data: CallProfileData | null; loading: boolean }) {
  if (loading) {
    return (
      <div className={cn(SURFACE, 'px-5 py-6 sm:px-6')}>
        <Skeleton className="mb-4 h-10 w-48 rounded bg-[color:var(--s2)]" />
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-lg bg-[color:var(--s2)]" />
          ))}
        </div>
      </div>
    );
  }

  const voice = data?.voice;

  return (
    <div className={cn(SURFACE, 'px-5 py-6 sm:px-6')}>
      <RepAnalyticsCardHeader
        icon={Mic}
        title="Voice profile"
        subtitle={
          voice
            ? `${voice.sessions_with_audio} call${voice.sessions_with_audio === 1 ? '' : 's'} analyzed. Pace, fillers, delivery. Tap bars for tips.`
            : 'Voice stats unlock after audio scored practice calls.'
        }
        iconClass="bg-violet-500/12 text-violet-300"
      />
      {voice ? (
        <div className="space-y-4">
          {(voice.avg_wpm != null || voice.avg_filler_count != null) && (
            <div className="grid grid-cols-2 gap-2.5">
              {voice.avg_wpm != null ? (
                <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">Pace</p>
                  <p className="mt-1 text-[18px] font-bold tabular-nums text-[color:var(--t1)]">{voice.avg_wpm}</p>
                  <p className="text-[10px] text-[color:var(--t2)]">words per min</p>
                </div>
              ) : null}
              {voice.avg_filler_count != null ? (
                <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">Fillers</p>
                  <p className="mt-1 text-[18px] font-bold tabular-nums text-[color:var(--t1)]">{voice.avg_filler_count}</p>
                  <p className="text-[10px] text-[color:var(--t2)]">per call avg</p>
                </div>
              ) : null}
            </div>
          )}

          {Object.keys(voice.scores).length > 0 ? (
            <div className="space-y-1">
              {Object.entries(voice.scores).map(([key, score]) => (
                <RepSkillScoreBar
                  key={key}
                  label={VOICE_LABELS[key] ?? formatSkillLabel(key)}
                  score={score}
                  skillKey={key}
                  expandFix
                />
              ))}
            </div>
          ) : null}

          {voice.top_strengths.length > 0 ? (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-400/90">
                Mic drops
              </p>
              <ul className="mt-2 space-y-1">
                {voice.top_strengths.map((s) => (
                  <li key={s} className="text-[12px] leading-snug text-[color:var(--t1)]">
                    · {s}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {voice.top_improvements.length > 0 ? (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-400/90">
                Upgrade next
              </p>
              <ul className="mt-2 space-y-1">
                {voice.top_improvements.map((s) => (
                  <li key={s} className="text-[12px] leading-snug text-[color:var(--t2)]">
                    → {s}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <RepAnalyticsEmptyState message="Voice practice unlocks WPM, filler count, and delivery scores. A few calls and this card lights up." />
      )}
    </div>
  );
}

// ─── Consistency heatmap ──────────────────────────────────────────────────────

const HEAT_LEVELS = [
  'bg-[color:var(--s4)]',
  'bg-[color:color-mix(in_oklab,var(--blue)_22%,var(--s4))]',
  'bg-[color:color-mix(in_oklab,var(--blue)_42%,var(--s4))]',
  'bg-[color:color-mix(in_oklab,var(--blue)_62%,var(--s4))]',
  'bg-[color:var(--blue)]',
];

export function ConsistencyHeatmapCard({
  data,
  loading,
  rangeLabel,
}: {
  data: ConsistencyHeatmapData | null;
  loading: boolean;
  rangeLabel?: string;
}) {
  const [hovered, setHovered] = useState<{ date: string; count: number } | null>(null);

  const cells = useMemo(() => {
    if (!data?.counts?.length) return [];
    const out: { count: number; date: string; wi: number; di: number }[] = [];
    for (let i = 0; i < data.counts.length; i += 7) {
      const wi = i / 7;
      for (let di = 0; di < 7; di++) {
        const idx = i + di;
        if (idx >= data.counts.length) break;
        out.push({
          count: data.counts[idx] ?? 0,
          date: data.dates[idx] ?? '',
          wi,
          di,
        });
      }
    }
    return out;
  }, [data]);

  const weeks = useMemo(() => {
    const map = new Map<number, typeof cells>();
    for (const c of cells) {
      const row = map.get(c.wi) ?? [];
      row.push(c);
      map.set(c.wi, row);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row);
  }, [cells]);

  const totalSessions = data?.counts?.reduce((a, b) => a + b, 0) ?? 0;
  const activeDays = data?.counts?.filter((c) => c > 0).length ?? 0;

  if (loading) {
    return (
      <div className={cn(SURFACE, 'px-5 py-6 sm:px-6')}>
        <Skeleton className="mb-4 h-10 w-48 rounded bg-[color:var(--s2)]" />
        <Skeleton className="h-24 w-full rounded bg-[color:var(--s2)]" />
      </div>
    );
  }

  return (
    <div className={cn(SURFACE, 'px-5 py-6 sm:px-6')}>
      <RepAnalyticsCardHeader
        icon={Zap}
        title="Rep streak map"
        subtitle={
          rangeLabel
            ? `Practice days in ${rangeLabel.toLowerCase()}. Darker blue means more sessions.`
            : 'Practice days in your selected range. Darker blue means more sessions.'
        }
        iconClass="bg-emerald-500/12 text-emerald-400"
      />
      {weeks.length > 0 ? (
        <div className="space-y-3">
          {hovered ? (
            <p className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2 text-[12px] text-[color:var(--t1)]">
              <span className="font-semibold">
                {hovered.date
                  ? new Date(`${hovered.date}T12:00:00`).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })
                  : 'Unknown day'}
              </span>
              {' · '}
              {hovered.count === 0
                ? 'No reps (rest day?)'
                : `${hovered.count} session${hovered.count === 1 ? '' : 's'}`}
            </p>
          ) : (
            <p className="text-[11px] text-[color:var(--t2)]">Hover any square for the day and session count.</p>
          )}
          <div className="flex gap-[3px] overflow-x-auto pb-1">
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-[3px]">
                {week.map((cell) => (
                  <button
                    key={`${wi}-${cell.di}`}
                    type="button"
                    className={cn(
                      'size-[11px] shrink-0 rounded-[2px] transition-transform hover:scale-125 focus:scale-125 focus:outline-none focus:ring-1 focus:ring-[color:var(--blue)]',
                      HEAT_LEVELS[Math.min(cell.count, 4)],
                    )}
                    onMouseEnter={() => setHovered({ date: cell.date, count: cell.count })}
                    onFocus={() => setHovered({ date: cell.date, count: cell.count })}
                    aria-label={`${cell.date}: ${cell.count} sessions`}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[color:var(--t2)]">
            <span>
              <span className="font-semibold text-[color:var(--t1)]">{totalSessions}</span> sessions ·{' '}
              <span className="font-semibold text-[color:var(--t1)]">{activeDays}</span> active days
            </span>
            <div className="flex items-center gap-1">
              <span>Less</span>
              {HEAT_LEVELS.map((cls, i) => (
                <div key={i} className={cn('size-[9px] rounded-[2px]', cls)} />
              ))}
              <span>More</span>
            </div>
          </div>
        </div>
      ) : (
        <RepAnalyticsEmptyState message="Your streak map fills in as you practice. Consistency beats hero days." />
      )}
    </div>
  );
}

// ─── Module breakdown ─────────────────────────────────────────────────────────

export function ModuleBreakdownCard({
  modules,
  loading,
}: {
  modules: ModuleScoreItem[] | null;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className={cn(SURFACE, 'px-5 py-6 sm:px-6')}>
        <Skeleton className="mb-4 h-10 w-48 rounded bg-[color:var(--s2)]" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg bg-[color:var(--s2)]" />
          ))}
        </div>
      </div>
    );
  }

  // Backend returns completed modules with an overall score even when quiz/activity/voice
  // breakdown columns are still null — include those so the board isn't empty.
  const withScores = (modules ?? []).filter((m) => {
    const hasBreakdown =
      m.breakdown.quiz_score != null ||
      m.breakdown.activity_score != null ||
      m.breakdown.voice_score != null;
    return hasBreakdown || (typeof m.score === 'number' && m.score > 0);
  });

  return (
    <div className={cn(SURFACE, 'px-5 py-6 sm:px-6')}>
      <RepAnalyticsCardHeader
        icon={BookOpen}
        title="Module scoreboard"
        subtitle="Quiz, activity, and voice marks per Hatch module. Real progress, no guesswork."
        iconClass="bg-sky-500/12 text-sky-300"
      />
      {withScores.length > 0 ? (
        <div className="space-y-3">
          {withScores.slice(0, 6).map((mod) => {
            const hasBreakdown =
              mod.breakdown.quiz_score != null ||
              mod.breakdown.activity_score != null ||
              mod.breakdown.voice_score != null;
            return (
              <div
                key={mod.label}
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[13px] font-semibold text-[color:var(--t1)]">{mod.label}</p>
                  <span className={cn('shrink-0 text-[13px] font-bold tabular-nums', scoreTextTone(mod.score))}>
                    {mod.score}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {mod.breakdown.quiz_score != null ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t2)]">
                      Quiz {mod.breakdown.quiz_score}
                    </span>
                  ) : null}
                  {mod.breakdown.activity_score != null ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t2)]">
                      Activity {mod.breakdown.activity_score}
                    </span>
                  ) : null}
                  {mod.breakdown.voice_score != null ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t2)]">
                      Voice {mod.breakdown.voice_score}
                    </span>
                  ) : null}
                  {!hasBreakdown ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t2)]">
                      Completed
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
          <Link
            href={REP_HOME_PROGRAMS_PATH}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
          >
            Open course
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      ) : (
        <RepAnalyticsEmptyState message="Enroll in a Hatch program and your quiz, activity, and voice marks land here as you go." />
      )}
    </div>
  );
}

// ─── Container with data fetching ─────────────────────────────────────────────

export function RepDeepAnalytics({
  userId,
  enabled,
  dateRange,
}: {
  userId: string | undefined;
  enabled: boolean;
  dateRange: AnalyticsDateRange;
}) {
  const { data: callProfile, isPending: callProfilePending } = useQuery({
    queryKey: repAnalyticsQueryKey('call-profile', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<CallProfileData>(repAnalyticsUrl('/api/analytics/call-profile', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(userId && enabled),
    staleTime: 60_000,
  });

  const { data: heatmap, isPending: heatmapPending } = useQuery({
    queryKey: repAnalyticsQueryKey('consistency-heatmap', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<ConsistencyHeatmapData>(
        repAnalyticsUrl('/api/analytics/consistency-heatmap', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(userId && enabled),
    staleTime: 60_000,
  });

  const { data: moduleScores, isPending: modulesPending } = useQuery({
    queryKey: ['module-scores', userId],
    queryFn: async () => {
      const r = await authFetch<{ modules: ModuleScoreItem[] }>('/api/analytics/module-scores');
      if (r.error || !r.data) return null;
      return r.data.modules ?? [];
    },
    enabled: Boolean(userId && enabled),
    staleTime: 60_000,
  });

  const { data: weeklyReport, isPending: weeklyPending } = useQuery({
    queryKey: ['weekly-intelligence', userId],
    queryFn: async () => {
      const r = await authFetch<WeeklyIntelligenceReport>('/api/analytics/weekly-intelligence');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(userId && enabled),
    staleTime: 5 * 60_000,
  });

  const { data: skillRadar } = useQuery({
    queryKey: repAnalyticsQueryKey('skill-radar', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>(repAnalyticsUrl('/api/analytics/skill-radar', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(userId && enabled),
    staleTime: 60_000,
  });

  const { data: frictionData } = useQuery({
    queryKey: repAnalyticsQueryKey('friction-objections', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ objections: { text: string; severity: string; frequency: number }[] }>(
        repAnalyticsUrl('/api/analytics/friction-objections', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data.objections ?? [];
    },
    enabled: Boolean(userId && enabled),
    staleTime: 60_000,
  });

  const { data: goldenData } = useQuery({
    queryKey: repAnalyticsQueryKey('golden-patterns', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ patterns: { title: string }[] }>(
        repAnalyticsUrl('/api/analytics/golden-patterns', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data.patterns ?? [];
    },
    enabled: Boolean(userId && enabled),
    staleTime: 60_000,
  });

  const rangeLabel = analyticsRangeLabel(dateRange);

  return (
    <div className="space-y-4">
      <RepLiveCoachStrip
        input={{
          skillRadar,
          weekly: weeklyReport,
          callProfile,
          objections: frictionData,
          strengths: goldenData,
        }}
      />
      <section aria-label="Call and voice profile">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CallDimensionsCard data={callProfile ?? null} loading={callProfilePending} />
          <VoiceProfileCard data={callProfile ?? null} loading={callProfilePending} />
        </div>
      </section>

      <section aria-label="Weekly performance">
        <RepWeeklyGlancePanel report={weeklyReport ?? null} loading={weeklyPending} />
      </section>

      <section aria-label="Learning progress and consistency">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ModuleBreakdownCard modules={moduleScores ?? null} loading={modulesPending} />
          <ConsistencyHeatmapCard data={heatmap ?? null} loading={heatmapPending} rangeLabel={rangeLabel} />
        </div>
      </section>
    </div>
  );
}
