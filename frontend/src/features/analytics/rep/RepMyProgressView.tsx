'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  MessageSquare,
  Pause,
  Play,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { RepMyProgressPageSkeleton } from '@/components/layout/rep-route-skeletons';
import { RepPerformanceDateRangeControl } from '@/features/analytics/rep/RepPerformanceDateRangeControl';
import { RepVoiceDeliveryPractice } from '@/features/analytics/rep/RepVoiceDeliveryPractice';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import { REP_ANALYTICS_PRIMARY_BTN_CLASS } from '@/features/analytics/rep/repAnalyticsUi';
import type { CallProfileData, VoiceSessionMetric } from '@/features/analytics/rep/RepVoiceAnalytics';
import { resolveImprovePracticeHref } from '@/features/home/resolveImprovePracticeHref';
import type { CallRecordingReplayPayload } from '@/features/training/hooks/useCallRecordingReplay';
import { authFetch, getAuthToken } from '@/lib/api/authFetch';
import {
  ALL_TIME_ANALYTICS_RANGE,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

/** UI-side company target — no org skill-target API yet (same as Sessions metrics). */
const SKILL_TARGET = 80;

const PROGRESS_CARD_PAD = 'p-4 sm:p-5';

/** Four Track-A dimensions from call-profile / session_scores (not soft-derived radar axes). */
const PROGRESS_SKILLS = [
  { key: 'talk_listen_ratio', label: 'Discovery' },
  { key: 'tonality', label: 'Tone & clarity' },
  { key: 'objection_handling', label: 'Objection handling' },
  { key: 'pacing', label: 'Pacing' },
] as const;

type ProgressSkillKey = (typeof PROGRESS_SKILLS)[number]['key'];

type DimMap = Partial<Record<ProgressSkillKey, number>>;

function dimScore(dims: DimMap | null | undefined, key: ProgressSkillKey): number | null {
  const v = dims?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : null;
}

function sessionTitle(session: VoiceSessionMetric): string {
  return session.title?.trim() || 'Practice session';
}

function formatShortDate(ms: number | null): string {
  if (ms == null) return '—';
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function spring(delay = 0, reduce = false) {
  if (reduce) return { duration: 0 };
  return { type: 'spring' as const, stiffness: 420, damping: 28, delay };
}

function SkillCardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="space-y-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4 sm:p-5"
        >
          <div className="h-4 w-28 sn-sk rounded" />
          <div className="h-9 w-20 sn-sk rounded" />
          <div className="h-2 w-full sn-sk rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Score bands for skill cards: &lt;40 red, 40–79 amber, ≥80 green. */
type SkillScoreBand = 'low' | 'mid' | 'high' | 'empty';

function skillScoreBand(score: number | null | undefined): SkillScoreBand {
  if (score == null || !Number.isFinite(score)) return 'empty';
  if (score < 40) return 'low';
  if (score < SKILL_TARGET) return 'mid';
  return 'high';
}

const SKILL_BAND_BAR: Record<Exclude<SkillScoreBand, 'empty'>, string> = {
  low: 'bg-[color:var(--r)]',
  mid: 'bg-[color:var(--a)]',
  high: 'bg-[color:var(--g)]',
};

const SKILL_BAND_PILL: Record<Exclude<SkillScoreBand, 'empty'>, string> = {
  low: 'bg-[color:var(--rt)] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_30%,transparent)]',
  mid: 'bg-[color:var(--at)] text-[color:var(--a)] ring-[color:var(--ab)]',
  high: 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]',
};

function SkillProgressBar({ score }: { score: number | null }) {
  const pct = Math.max(0, Math.min(100, score ?? 0));
  const band = skillScoreBand(score);
  return (
    <div className="mt-3">
      <div
        className="relative h-2 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_16%,transparent)]"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-700 ease-out',
            band === 'empty' ? 'bg-[color:var(--t3)]' : SKILL_BAND_BAR[band],
          )}
          style={{ width: `${pct}%` }}
        />
        <span
          className="pointer-events-none absolute top-1/2 z-[1] h-3.5 w-px -translate-y-1/2 bg-[color:var(--t2)]"
          style={{ left: `${SKILL_TARGET}%` }}
          aria-hidden
        />
      </div>
      <div className="relative mt-1 h-4 text-sn-xs font-normal text-[color:var(--t3)]">
        <span className="absolute left-0 top-0">0</span>
        <span className="absolute top-0 -translate-x-1/2" style={{ left: `${SKILL_TARGET}%` }}>
          {SKILL_TARGET}
        </span>
        <span className="absolute right-0 top-0">100</span>
      </div>
    </div>
  );
}

function SkillScoreDisplay({ value, muted }: { value: number | null; muted?: boolean }) {
  return (
    <span className="inline-flex items-baseline tabular-nums">
      <span
        className={cn(
          'text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold leading-none tracking-[-0.02em]',
          muted ? 'text-[color:var(--t3)]' : 'text-[color:var(--t1)]',
        )}
      >
        {value != null ? value : '—'}
      </span>
      {value != null ? (
        <span className="text-sn-sm font-normal text-[color:var(--t3)]">/100</span>
      ) : null}
    </span>
  );
}

const WAVEFORM_BARS = 56;

function waveformHeights(seed: string): number[] {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return Array.from({ length: WAVEFORM_BARS }, (_, i) => {
    const x = Math.sin((h + i * 17) * 0.31) * 0.5 + 0.5;
    return 0.25 + x * 0.75;
  });
}

function MiniAudioPlayer({
  sessionId,
  durationHintSec,
}: {
  sessionId: string;
  durationHintSec: number | null;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState<number | null>(durationHintSec);
  const [progress, setProgress] = useState(0);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setMissing(false);
      setAudioUrl(null);
      try {
        const token = await getAuthToken();
        const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        const res = await fetch(
          `${base}/api/training/sessions/${encodeURIComponent(sessionId)}/recording/audio`,
          { headers: token ? { Authorization: `Bearer ${token}` } : undefined },
        );
        if (cancelled) return;
        if (!res.ok) {
          setMissing(true);
          setLoading(false);
          return;
        }
        const blob = await res.blob();
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        revoked = url;
        setAudioUrl(url);
      } catch {
        if (!cancelled) setMissing(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [sessionId]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => {
      if (!el.duration || !Number.isFinite(el.duration)) return;
      setProgress(el.currentTime / el.duration);
      setDurationSec(el.duration);
    };
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);
    el.addEventListener('loadedmetadata', onTime);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('loadedmetadata', onTime);
    };
  }, [audioUrl]);

  const toggle = async () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    try {
      await el.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  if (loading) {
    return <div className="h-10 w-full sn-sk rounded-xl" aria-busy />;
  }
  if (missing || !audioUrl) {
    return (
      <p className="text-sn-xs text-[color:var(--t3)]">No recording available for this practice.</p>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2">
      <audio ref={audioRef} src={audioUrl} preload="metadata" />
      <button
        type="button"
        onClick={() => void toggle()}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-white transition-colors hover:bg-[color:var(--blue-h)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        aria-label={playing ? 'Pause recording' : 'Play recording'}
      >
        {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 pl-0.5" aria-hidden />}
      </button>
      <div className="flex min-w-0 flex-1 items-end gap-[2px]" aria-hidden>
        {waveformHeights(sessionId).map((h, i) => {
          const played = i / WAVEFORM_BARS <= progress;
          return (
            <span
              key={i}
              className={cn(
                'w-[2px] shrink-0 rounded-full transition-colors duration-150',
                played ? 'bg-[color:var(--blue)]' : 'bg-[color:color-mix(in_oklab,var(--blue)_22%,var(--s3))]',
              )}
              style={{ height: `${Math.round(6 + h * 18)}px` }}
            />
          );
        })}
      </div>
      <span className="shrink-0 text-sn-xs font-medium tabular-nums text-[color:var(--t2)]">
        {formatDuration(durationSec)}
      </span>
    </div>
  );
}

type ChartPoint = { ms: number; label: string; score: number };

function SkillTrendChart({
  points,
  skillLabel,
  emptyMessage,
}: {
  points: ChartPoint[];
  skillLabel: string;
  emptyMessage: string;
}) {
  const showTrend = points.length >= 2;
  const chartData = showTrend
    ? points
    : [
        { label: ' ', score: 45 },
        { label: '  ', score: 55 },
      ];

  return (
    <div className="relative mt-3 h-[200px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="myProgressFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.2} />
              <stop offset="100%" stopColor="var(--blue)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: 'var(--t3)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            hide={!showTrend}
          />
          <YAxis
            domain={[0, 100]}
            width={28}
            tick={{ fill: 'var(--t3)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: '1px solid var(--line2)',
              background: 'var(--s1)',
              fontSize: 12,
            }}
            formatter={(v) => [`${v}/100`, skillLabel]}
          />
          <ReferenceLine
            y={SKILL_TARGET}
            stroke="var(--t3)"
            strokeDasharray="4 4"
            label={{
              value: `Target ${SKILL_TARGET}`,
              position: 'insideTopRight',
              fill: 'var(--t2)',
              fontSize: 11,
            }}
          />
          {showTrend ? (
            <Area
              type="monotone"
              dataKey="score"
              stroke="var(--blue)"
              fill="url(#myProgressFill)"
              strokeWidth={2.25}
              dot={{ r: 3.5, strokeWidth: 2, stroke: 'var(--blue)', fill: 'var(--s1)' }}
              activeDot={{ r: 5 }}
            />
          ) : null}
        </AreaChart>
      </ResponsiveContainer>
      {!showTrend ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 pt-4">
          <p className="max-w-xs text-center text-sn-sm leading-snug text-[color:var(--t2)]">{emptyMessage}</p>
        </div>
      ) : null}
    </div>
  );
}

export function RepMyProgressView() {
  const reduceMotion = useReducedMotion();
  const userId = useAuthStore((s) => s.user?.id);
  const getToken = useAuthStore((s) => s.getToken);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(ALL_TIME_ANALYTICS_RANGE);
  const [selectedKey, setSelectedKey] = useState<ProgressSkillKey | null>(null);
  const [relatedPracticePage, setRelatedPracticePage] = useState(0);

  const RELATED_PRACTICE_PAGE_SIZE = 4;
  const RELATED_PRACTICE_TABLE_HEIGHT =
    'flex h-[15.5rem] min-h-[15.5rem] max-h-[15.5rem] flex-col overflow-hidden';

  const profileQuery = useQuery({
    queryKey: repAnalyticsQueryKey('call-profile', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<CallProfileData>(
        repAnalyticsUrl('/api/analytics/call-profile', dateRange),
      );
      if (r.error) throw new Error(r.error);
      return (
        r.data ?? {
          calls_analyzed: 0,
          dimensions: null,
          voice: null,
          sessions: [],
        }
      );
    },
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const weeklyQuery = useQuery({
    queryKey: repAnalyticsQueryKey('weekly-intelligence', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<WeeklyIntelligenceReport>(
        repAnalyticsUrl('/api/analytics/weekly-intelligence', dateRange),
        { timeoutMs: 60_000 },
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    retry: 0,
  });

  const profileSessions = useMemo(() => {
    return [...(profileQuery.data?.sessions ?? [])].sort((a, b) => {
      const am = a.completed_at ? Date.parse(a.completed_at) : 0;
      const bm = b.completed_at ? Date.parse(b.completed_at) : 0;
      return bm - am;
    });
  }, [profileQuery.data?.sessions]);

  const skills = useMemo(() => {
    const dims = profileQuery.data?.dimensions;
    // sessions are newest-first: recent = front half, prior = back half
    const split = Math.max(1, Math.floor(profileSessions.length / 2));
    const recentHalf = profileSessions.slice(0, split);
    const priorHalf = profileSessions.slice(split);
    const avgDim = (list: VoiceSessionMetric[], key: ProgressSkillKey) => {
      const vals = list
        .map((s) => dimScore(s.dimensions, key))
        .filter((n): n is number => n != null);
      if (!vals.length) return null;
      return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    };
    return PROGRESS_SKILLS.map((s) => {
      const score = dimScore(dims ?? undefined, s.key) ?? avgDim(profileSessions, s.key);
      const prev = priorHalf.length >= 2 ? avgDim(priorHalf, s.key) : null;
      const recent = recentHalf.length ? avgDim(recentHalf, s.key) : null;
      const gap = score == null ? null : Math.max(0, SKILL_TARGET - score);
      return {
        ...s,
        score,
        prev,
        gap,
        meeting: score != null && score >= SKILL_TARGET,
        delta: score != null && recent != null && prev != null ? recent - prev : null,
      };
    });
  }, [profileQuery.data?.dimensions, profileSessions]);

  const autoFocusKey = useMemo(() => {
    const ranked = [...skills]
      .filter((s) => s.score != null)
      .sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
    return ranked[0]?.key ?? 'objection_handling';
  }, [skills]);

  const focusKey = selectedKey ?? autoFocusKey;
  const focusSkill = skills.find((s) => s.key === focusKey) ?? skills[2]!;

  const bannerDelta = useMemo(() => {
    const weekly = weeklyQuery.data?.score_delta;
    if (typeof weekly === 'number' && Number.isFinite(weekly) && weekly !== 0) {
      return Math.round(weekly);
    }
    if (profileSessions.length < 2) return null;
    const chronological = [...profileSessions].reverse();
    const mid = Math.floor(chronological.length / 2);
    if (mid < 1) return null;
    const avg = (xs: VoiceSessionMetric[]) =>
      xs.reduce((a, b) => a + (Number.isFinite(b.overall_score) ? b.overall_score : 0), 0) /
      Math.max(1, xs.length);
    return Math.round(avg(chronological.slice(mid)) - avg(chronological.slice(0, mid)));
  }, [weeklyQuery.data?.score_delta, profileSessions]);

  const coaching = useMemo(() => {
    const narrative = weeklyQuery.data?.narrative;
    const weekWorking = (narrative?.what_went_well ?? []).map((s) => s.trim()).filter(Boolean)[0] ?? null;
    const weekImprove =
      (narrative?.what_needs_work ?? []).map((s) => s.trim()).filter(Boolean)[0] ??
      (narrative?.one_thing_to_do?.trim() || null);
    const last = profileSessions[0];
    const sessionWorking = last?.strengths?.[0]?.trim() || profileQuery.data?.voice?.top_strengths?.[0] || null;
    const sessionImprove =
      last?.improvements?.[0]?.trim() || profileQuery.data?.voice?.top_improvements?.[0] || null;
    return {
      working: weekWorking ?? sessionWorking,
      improve: weekImprove ?? sessionImprove,
      practices: profileSessions.length || profileQuery.data?.calls_analyzed || 0,
    };
  }, [weeklyQuery.data, profileSessions, profileQuery.data]);

  const practiceHrefQuery = useQuery({
    queryKey: ['my-progress', 'practice-href', userId, focusKey, coaching.improve],
    queryFn: () =>
      resolveImprovePracticeHref(
        getToken,
        coaching.improve || focusSkill.label,
      ),
    enabled: Boolean(userId),
    staleTime: 10 * 60_000,
  });

  const chartPoints = useMemo(() => {
    return [...profileSessions]
      .reverse()
      .map((s) => {
        const ms = s.completed_at ? Date.parse(s.completed_at) : NaN;
        const score = dimScore(s.dimensions, focusKey);
        if (!Number.isFinite(ms) || score == null) return null;
        return {
          ms,
          label: new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          score,
        };
      })
      .filter((p): p is { ms: number; label: string; score: number } => p != null);
  }, [profileSessions, focusKey]);

  const chartDelta = useMemo(() => {
    if (chartPoints.length < 2) return null;
    return chartPoints[chartPoints.length - 1]!.score - chartPoints[0]!.score;
  }, [chartPoints]);

  const latest = profileSessions[0] ?? null;
  const latestId = latest?.id ?? '';

  const latestDetailQuery = useQuery({
    queryKey: ['my-progress', 'latest-recording', latestId],
    queryFn: async () => {
      const res = await authFetch<CallRecordingReplayPayload>(
        `/api/training/sessions/${encodeURIComponent(latestId)}/recording`,
      );
      if (res.error || !res.data) {
        return { status: 'missing' as const, recording: null, timeline: [], moments: [] };
      }
      return res.data;
    },
    enabled: Boolean(latestId),
    staleTime: 60_000,
  });

  const transcriptSnippet = useMemo(() => {
    const lines = latestDetailQuery.data?.timeline ?? [];
    const prospect = lines.find((l) => l.speaker === 'ai');
    const you = lines.find((l) => l.speaker === 'user');
    return {
      prospect: prospect?.text?.trim() || null,
      you: you?.text?.trim() || null,
    };
  }, [latestDetailQuery.data?.timeline]);

  const suggestedApproach = useMemo(() => {
    const fromSession = latest?.better_lines?.find((l) => l.trim())?.trim();
    if (fromSession) return fromSession;
    const moments = latestDetailQuery.data?.moments ?? [];
    const withBetter = moments.find((m) => m.better_line?.trim());
    if (withBetter?.better_line?.trim()) return withBetter.better_line.trim();
    return latest?.improvements?.[0]?.trim() || latest?.next_steps?.[0]?.trim() || null;
  }, [latest, latestDetailQuery.data?.moments]);

  const related = profileSessions;
  const relatedPracticePages = Math.max(
    1,
    Math.ceil(related.length / RELATED_PRACTICE_PAGE_SIZE),
  );
  const safeRelatedPage = Math.min(relatedPracticePage, relatedPracticePages - 1);
  const pagedRelated = useMemo(() => {
    const start = safeRelatedPage * RELATED_PRACTICE_PAGE_SIZE;
    return related.slice(start, start + RELATED_PRACTICE_PAGE_SIZE);
  }, [related, safeRelatedPage]);

  useEffect(() => {
    setRelatedPracticePage(0);
  }, [dateRange]);
  const loadingSkills = profileQuery.isPending;
  const initialLoading = profileQuery.isPending && !profileQuery.isFetched;
  const durationHint =
    latestDetailQuery.data?.recording?.duration_ms != null
      ? latestDetailQuery.data.recording.duration_ms / 1000
      : latest?.duration_seconds ?? null;

  if (initialLoading) {
    return <RepMyProgressPageSkeleton />;
  }

  return (
    <div className="page-enter sn-dashboard-readable flex min-w-0 flex-col space-y-8 pb-24">
      <RepPageHeader
        roleLabel="Analytics"
        pageTitle="My Progress"
        subtitle="See your strengths. Know what to improve next."
        actions={
          <RepPerformanceDateRangeControl value={dateRange} onChange={setDateRange} />
        }
      />

      {bannerDelta != null && bannerDelta !== 0 ? (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring(0, Boolean(reduceMotion))}
          className="flex items-center gap-2.5 rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] px-4 py-2.5"
        >
          <TrendingUp className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <p className="text-sn-sm leading-snug text-[color:var(--t1)]">
            Your practice score {bannerDelta > 0 ? 'improved' : 'changed by'}{' '}
            <span className="font-bold tabular-nums">{Math.abs(bannerDelta)} points</span> this period.
          </p>
        </motion.div>
      ) : null}

      <section aria-label="Your sales skills">
        {loadingSkills ? (
          <SkillCardSkeleton />
        ) : skills.every((s) => s.score == null) ? (
          <div className={cn(ENTERPRISE_SURFACE_STATIC, PROGRESS_CARD_PAD, 'text-center')}>
            <p className="text-sn-base font-semibold text-[color:var(--t1)]">No scored practice yet</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              Complete a few roleplays and your skill scores show up here.
            </p>
            <Link
              href="/training#training-hub-practice"
              className="mt-3 inline-flex items-center gap-1 text-sn-sm font-semibold text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
            >
              Start practice
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 px-0.5">
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Your sales skills</h2>
              <p className="text-sn-sm text-[color:var(--t2)]">
                Company target:{' '}
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                  {SKILL_TARGET}/100
                </span>
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
              {skills.map((skill, idx) => {
                const isActive = skill.key === focusKey;
                const band = skillScoreBand(skill.score);
                return (
                  <motion.button
                    key={skill.key}
                    type="button"
                    onClick={() => setSelectedKey(skill.key)}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={spring(idx * 0.03, Boolean(reduceMotion))}
                    className={cn(
                      ENTERPRISE_SURFACE_STATIC,
                      'p-4 text-left transition-[border-color,box-shadow,background-color] duration-200 sm:p-5',
                      'hover:border-[color:var(--bb)] hover:shadow-[0_2px_6px_rgba(15,23,42,0.05),0_8px_22px_rgba(15,23,42,0.06)]',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
                      isActive &&
                        'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_22%,transparent)]',
                    )}
                    aria-pressed={isActive}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{skill.label}</p>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <SkillScoreDisplay value={skill.score} muted={skill.score == null} />
                      {band === 'empty' ? (
                        <span className="text-sn-xs font-medium text-[color:var(--t3)]">No data</span>
                      ) : band === 'high' ? (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sn-xs font-semibold ring-1 ring-inset',
                            SKILL_BAND_PILL.high,
                          )}
                        >
                          <CheckCircle2 className="size-3" aria-hidden />
                          Meeting target
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'inline-flex rounded-full px-2 py-0.5 text-sn-xs font-semibold ring-1 ring-inset',
                            SKILL_BAND_PILL[band],
                          )}
                        >
                          {skill.gap} point{skill.gap === 1 ? '' : 's'} to target
                        </span>
                      )}
                    </div>
                    <SkillProgressBar score={skill.score} />
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section aria-label={`Coaching for ${focusSkill.label}`}>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">
            Coaching for {focusSkill.label}
          </h2>
          <span className="text-sn-sm text-[color:var(--t2)]">
            · Based on {coaching.practices} relevant practice
            {coaching.practices === 1 ? '' : 's'}
          </span>
        </div>
        <div className="grid grid-cols-1 items-stretch gap-4 sm:gap-6 lg:grid-cols-2">
          <div
            className={cn(
              'rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--gt)]',
              PROGRESS_CARD_PAD,
            )}
          >
            <div className="flex gap-4">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--g)_18%,var(--s1))] text-[color:var(--g)]"
                aria-hidden
              >
                <CheckCircle2 className="size-5" strokeWidth={2.25} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sn-base font-semibold leading-snug text-[color:var(--t1)]">
                  What you&apos;re doing well
                </h3>
                <p className="mt-2 text-sn-sm leading-snug text-[color:var(--t1)]">
                  {coaching.working ??
                    'Finish a scored practice to surface a concrete strength for this skill.'}
                </p>
              </div>
            </div>
          </div>
          <div
            className={cn(
              'flex flex-col rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--at)]',
              PROGRESS_CARD_PAD,
            )}
          >
            <div className="flex gap-4">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--a)_16%,var(--s1))] text-[color:var(--a)]"
                aria-hidden
              >
                <Target className="size-5" strokeWidth={2.25} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sn-base font-semibold leading-snug text-[color:var(--t1)]">
                  What to improve
                </h3>
                <p className="mt-2 text-sn-sm leading-snug text-[color:var(--t1)]">
                  {coaching.improve ??
                    'Not enough scored practice yet to recommend a focused drill.'}
                </p>
                <Link
                  href={practiceHrefQuery.data ?? '/training#training-hub-practice'}
                  className={cn(
                    REP_ANALYTICS_PRIMARY_BTN_CLASS,
                    'mt-3 inline-flex w-auto items-center justify-center gap-2 self-start px-4',
                  )}
                >
                  <Play className="size-3.5 fill-current" aria-hidden />
                  Practice {focusSkill.label}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 sm:gap-6 lg:grid-cols-2">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col', PROGRESS_CARD_PAD)}>
          <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">{focusSkill.label} progress</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sn-sm text-[color:var(--t2)]">
            <span className="text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
              {focusSkill.score != null ? `${focusSkill.score}/100` : '—'}
            </span>
            <span aria-hidden>·</span>
            <span>Target {SKILL_TARGET}</span>
            {chartDelta != null && chartDelta > 0 ? (
              <span className="inline-flex items-center rounded-full bg-[color:var(--gt)] px-2.5 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--g)] ring-1 ring-inset ring-[color:var(--gb)]">
                ↑ {chartDelta} points
              </span>
            ) : chartDelta != null && chartDelta < 0 ? (
              <span className="inline-flex items-center rounded-full bg-[color:var(--at)] px-2.5 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--a)] ring-1 ring-inset ring-[color:var(--ab)]">
                ↓ {Math.abs(chartDelta)} points
              </span>
            ) : null}
          </div>
          {profileQuery.isPending ? (
            <div className="mt-3 h-[200px] w-full sn-sk rounded-xl" aria-busy />
          ) : (
            <SkillTrendChart
              points={chartPoints}
              skillLabel={focusSkill.label}
              emptyMessage="Need at least two scored practices to draw a trend for this skill."
            />
          )}
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col', PROGRESS_CARD_PAD)}>
          <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">From your latest practice</h3>
          {!latest ? (
            <p className="mt-3 text-sn-sm text-[color:var(--t2)]">
              No scored practice in this date range yet.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                {sessionTitle(latest)} ·{' '}
                {formatShortDate(latest.completed_at ? Date.parse(latest.completed_at) : null)}
                {latest.has_audio ? ' · Recording available' : ''}
              </p>
              <div className="mt-3">
                <MiniAudioPlayer sessionId={latestId} durationHintSec={durationHint} />
              </div>
              <div className="mt-3 space-y-2">
                {transcriptSnippet.prospect ? (
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0 rounded-md bg-[color:var(--s4)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]">
                      Prospect
                    </span>
                    <p className="min-w-0 text-sn-sm leading-snug text-[color:var(--t1)]">
                      {transcriptSnippet.prospect}
                    </p>
                  </div>
                ) : null}
                {transcriptSnippet.you ? (
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0 rounded-md bg-[color:var(--s4)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]">
                      You
                    </span>
                    <p className="min-w-0 text-sn-sm leading-snug text-[color:var(--t1)]">
                      {transcriptSnippet.you}
                    </p>
                  </div>
                ) : null}
                {!transcriptSnippet.prospect && !transcriptSnippet.you && !latestDetailQuery.isPending ? (
                  <p className="text-sn-xs text-[color:var(--t3)]">
                    Transcript snippet not available for this session.
                  </p>
                ) : null}
                {latestDetailQuery.isPending ? (
                  <div className="h-12 sn-sk rounded-lg" aria-busy />
                ) : null}
              </div>
              {suggestedApproach ? (
                <div className="mt-3 rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] px-3.5 py-3 ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_18%,var(--line2))]">
                  <p className="flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--blue)]">
                    <MessageSquare className="size-4 shrink-0" aria-hidden />
                    Suggested approach
                  </p>
                  <p className="mt-1.5 text-sn-sm leading-snug text-[color:var(--t1)]">
                    &ldquo;{suggestedApproach}&rdquo;
                  </p>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      <section aria-label="Related practice">
        <div className={cn(ENTERPRISE_SURFACE_STATIC, RELATED_PRACTICE_TABLE_HEIGHT, 'p-0')}>
          <div className={cn(PROGRESS_CARD_PAD, 'shrink-0 border-b border-[color:var(--line2)] pb-3')}>
            <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">Related practice</h3>
          </div>
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto px-3 sm:px-4">
              <table className="w-full min-w-[28rem] border-collapse text-left">
                <thead className="sticky top-0 z-[1] bg-[color:var(--s1)]">
                  <tr className="border-b border-[color:var(--line2)] text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                    <th className="px-2 py-2">Scenario</th>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">Score</th>
                    <th className="px-2 py-2 text-right"> </th>
                  </tr>
                </thead>
                <tbody>
                  {profileQuery.isPending ? (
                    <tr>
                      <td colSpan={4} className="px-2 py-4">
                        <div className="h-8 sn-sk rounded-lg" aria-busy />
                      </td>
                    </tr>
                  ) : related.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-2 py-6 text-center text-sn-sm text-[color:var(--t2)]">
                        No related practice in this range.
                      </td>
                    </tr>
                  ) : (
                    pagedRelated.map((session) => {
                      const id = session.id;
                      const ms = session.completed_at ? Date.parse(session.completed_at) : null;
                      const score = Number.isFinite(session.overall_score)
                        ? Math.round(session.overall_score)
                        : null;
                      return (
                        <tr
                          key={id || `${sessionTitle(session)}-${ms}`}
                          className="border-b border-[color:var(--line2)] last:border-0 transition-colors hover:bg-[color:var(--s3)]/40"
                        >
                          <td className="px-2 py-2.5 text-sn-sm font-normal text-[color:var(--t1)]">
                            {sessionTitle(session)}
                          </td>
                          <td className="px-2 py-2.5 text-sn-sm text-[color:var(--t2)]">
                            {formatShortDate(ms)}
                          </td>
                          <td className="px-2 py-2.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                            {score ?? '—'}
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            {id ? (
                              <Link
                                href={`/hatch/learn/history/${encodeURIComponent(id)}`}
                                className="inline-flex items-center gap-0.5 text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
                              >
                                Review
                                <span aria-hidden>→</span>
                              </Link>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {related.length > 0 && relatedPracticePages > 1 ? (
              <div className="flex shrink-0 items-center justify-between border-t border-[color:var(--line2)] px-4 py-2 sm:px-5">
                <button
                  type="button"
                  disabled={safeRelatedPage <= 0}
                  onClick={() => setRelatedPracticePage((p) => Math.max(0, p - 1))}
                  className="text-sn-xs font-semibold text-[color:var(--blue)] disabled:cursor-not-allowed disabled:text-[color:var(--t3)]"
                >
                  Previous
                </button>
                <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                  {safeRelatedPage + 1} / {relatedPracticePages}
                </span>
                <button
                  type="button"
                  disabled={safeRelatedPage >= relatedPracticePages - 1}
                  onClick={() =>
                    setRelatedPracticePage((p) => Math.min(relatedPracticePages - 1, p + 1))
                  }
                  className="text-sn-xs font-semibold text-[color:var(--blue)] disabled:cursor-not-allowed disabled:text-[color:var(--t3)]"
                >
                  Next
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <p className="mt-2 text-right text-sn-xs text-[color:var(--t3)]">
          Practice results only · scores from your completed roleplays
        </p>
      </section>

      <section aria-label="Voice skill focus">
        <RepVoiceDeliveryPractice
          profile={profileQuery.data}
          loading={profileQuery.isPending}
          skillsOnly
        />
      </section>
    </div>
  );
}
