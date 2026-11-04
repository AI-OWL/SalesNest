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
  Info,
  Pause,
  Play,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { RepPerformanceDateRangeControl } from '@/features/analytics/rep/RepPerformanceDateRangeControl';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import { REP_ANALYTICS_PRIMARY_BTN_CLASS } from '@/features/analytics/rep/repAnalyticsUi';
import type { CallProfileData, VoiceSessionMetric } from '@/features/analytics/rep/RepVoiceAnalytics';
import { resolveImprovePracticeHref } from '@/features/home/resolveImprovePracticeHref';
import type { CallRecordingReplayPayload } from '@/features/training/hooks/useCallRecordingReplay';
import { authFetch, getAuthToken } from '@/lib/api/authFetch';
import {
  DEFAULT_ANALYTICS_DATE_RANGE,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

/** UI-side company target — no org skill-target API yet (same as Sessions metrics). */
const SKILL_TARGET = 80;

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
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4')} aria-hidden>
      <div className="h-3 w-24 sn-sk rounded" />
      <div className="mt-3 h-7 w-20 sn-sk rounded" />
      <div className="mt-3 h-5 w-28 sn-sk rounded-full" />
      <div className="mt-4 h-2.5 w-full sn-sk rounded-full" />
    </div>
  );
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
    <div className="flex items-center gap-3">
      <audio ref={audioRef} src={audioUrl} preload="metadata" />
      <button
        type="button"
        onClick={() => void toggle()}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-white transition-colors hover:bg-[color:var(--blue-h)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        aria-label={playing ? 'Pause recording' : 'Play recording'}
      >
        {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 pl-0.5" aria-hidden />}
      </button>
      <div className="min-w-0 flex-1">
        <div
          className="h-2 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div
            className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-150"
            style={{ width: `${Math.max(2, progress * 100)}%` }}
          />
        </div>
      </div>
      <span className="shrink-0 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
        {formatDuration(durationSec)}
      </span>
    </div>
  );
}

export function RepMyProgressView() {
  const reduceMotion = useReducedMotion();
  const userId = useAuthStore((s) => s.user?.id);
  const getToken = useAuthStore((s) => s.getToken);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const [selectedKey, setSelectedKey] = useState<ProgressSkillKey | null>(null);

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

  const related = profileSessions.slice(0, 6);
  const loadingSkills = profileQuery.isPending;
  const durationHint =
    latestDetailQuery.data?.recording?.duration_ms != null
      ? latestDetailQuery.data.recording.duration_ms / 1000
      : latest?.duration_seconds ?? null;

  return (
    <div className="flex min-w-0 flex-col gap-5 pb-8 pt-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-bold tracking-tight text-[color:var(--t1)] sm:text-[2rem]">
            My Progress
          </h1>
          <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t2)]">
            See your strengths. Know what to improve next.
          </p>
        </div>
        <RepPerformanceDateRangeControl value={dateRange} onChange={setDateRange} />
      </header>

      {bannerDelta != null && bannerDelta !== 0 ? (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring(0, Boolean(reduceMotion))}
          className="flex items-start gap-3 rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] px-4 py-3.5"
        >
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_16%,transparent)] text-[color:var(--blue)]">
            <TrendingUp className="size-4" aria-hidden />
          </span>
          <p className="text-sn-sm leading-snug text-[color:var(--t1)]">
            Your practice score {bannerDelta > 0 ? 'improved' : 'changed by'}{' '}
            <span className="font-bold tabular-nums">
              {bannerDelta > 0 ? `${bannerDelta} points` : `${bannerDelta} points`}
            </span>{' '}
            this period.
          </p>
        </motion.div>
      ) : null}

      <section aria-label="Your sales skills">
        <h2 className="mb-3 text-base font-bold tracking-tight text-[color:var(--t1)]">
          Your sales skills
        </h2>
        {loadingSkills ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkillCardSkeleton key={i} />
            ))}
          </div>
        ) : skills.every((s) => s.score == null) ? (
          <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-5 py-8 text-center')}>
            <p className="text-[15px] font-bold text-[color:var(--t1)]">No scored practice yet</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              Complete a few roleplays and your skill scores show up here.
            </p>
            <Link
              href="/training#training-hub-practice"
              className="mt-3 inline-flex items-center gap-1 text-sn-sm font-bold text-[color:var(--blue)] hover:opacity-80"
            >
              Start practice
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {skills.map((skill, idx) => {
              const selected = skill.key === focusKey;
              const toneOk = skill.meeting;
              return (
                <motion.button
                  key={skill.key}
                  type="button"
                  onClick={() => setSelectedKey(skill.key)}
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={spring(idx * 0.04, Boolean(reduceMotion))}
                  className={cn(
                    ENTERPRISE_SURFACE_STATIC,
                    'relative p-4 text-left transition-[border-color,background-color,box-shadow] duration-200',
                    'hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)]',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                    selected &&
                      'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_7%,var(--s1))] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_35%,transparent)]',
                  )}
                  aria-pressed={selected}
                >
                  {selected ? (
                    <span className="absolute inset-x-0 top-0 h-[3px] rounded-t-[14px] bg-[color:var(--blue)]" />
                  ) : null}
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sn-sm font-semibold text-[color:var(--t2)]">{skill.label}</p>
                    {selected ? (
                      <span className="rounded-full bg-[color:var(--blue)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                        Start here
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-[1.5rem] font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                    {skill.score != null ? skill.score : '—'}
                    <span className="text-sn-sm font-semibold text-[color:var(--t3)]">/100</span>
                  </p>
                  <div className="mt-2">
                    {skill.score == null ? (
                      <span className="text-[11px] font-medium text-[color:var(--t3)]">No data</span>
                    ) : toneOk ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--gt)] px-1.5 py-0.5 text-[11px] font-semibold text-[color:var(--g)]">
                        <CheckCircle2 className="size-3" aria-hidden />
                        Meeting target
                      </span>
                    ) : (
                      <span className="inline-flex rounded-md bg-[color:var(--at)] px-1.5 py-0.5 text-[11px] font-semibold text-[color:var(--a)]">
                        {skill.gap} point{skill.gap === 1 ? '' : 's'} to target
                      </span>
                    )}
                  </div>
                  <div className="relative mt-4">
                    <div
                      className="h-2.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_22%,transparent)]"
                      role="progressbar"
                      aria-valuenow={skill.score ?? 0}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={cn(
                          'h-full rounded-full transition-[width] duration-700 ease-out',
                          toneOk ? 'bg-[color:var(--g)]' : 'bg-[color:var(--a)]',
                        )}
                        style={{ width: `${skill.score ?? 0}%` }}
                      />
                    </div>
                    <span
                      className="pointer-events-none absolute top-1/2 h-3.5 w-px -translate-y-1/2 bg-[color:var(--t2)]"
                      style={{ left: `${SKILL_TARGET}%` }}
                      title={`Company target: ${SKILL_TARGET}/100`}
                      aria-hidden
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] font-medium text-[color:var(--t3)]">
                    Company target: {SKILL_TARGET}/100
                  </p>
                </motion.button>
              );
            })}
          </div>
        )}
      </section>

      <section aria-label={`Coaching for ${focusSkill.label}`}>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h2 className="text-base font-bold tracking-tight text-[color:var(--t1)]">
            Coaching for {focusSkill.label}
          </h2>
          <span className="text-sn-sm text-[color:var(--t3)]">
            · Based on {coaching.practices} relevant practice
            {coaching.practices === 1 ? '' : 's'}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="rounded-[14px] border border-[color:color-mix(in_oklab,var(--g)_28%,var(--line2))] bg-[color:var(--gt)] p-5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[color:var(--g)]">
              <CheckCircle2 className="size-3.5" aria-hidden />
              What you&apos;re doing well
            </p>
            <p className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">
              {coaching.working ??
                'Finish a scored practice to surface a concrete strength for this skill.'}
            </p>
          </div>
          <div className="flex flex-col rounded-[14px] border border-[color:color-mix(in_oklab,var(--a)_30%,var(--line2))] bg-[color:var(--at)] p-5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] text-[color:var(--a)]">
              <Target className="size-3.5" strokeWidth={2.25} aria-hidden />
              What to improve
            </p>
            <p className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">
              {coaching.improve ??
                'Not enough scored practice yet to recommend a focused drill.'}
            </p>
            <Link
              href={practiceHrefQuery.data ?? '/training#training-hub-practice'}
              className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'mt-4 inline-flex w-full items-center justify-center gap-2 sm:w-auto')}
            >
              <Play className="size-3.5 fill-current" aria-hidden />
              Practice {focusSkill.label}
            </Link>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col p-5 sm:p-6')}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold tracking-tight text-[color:var(--t1)]">
                {focusSkill.label} progress
              </h3>
              <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                <span className="font-bold tabular-nums text-[color:var(--t1)]">
                  {focusSkill.score != null ? `${focusSkill.score}/100` : '—'}
                </span>
                {' · '}
                Target {SKILL_TARGET}
                {chartDelta != null && chartDelta !== 0 ? (
                  <>
                    {' · '}
                    <span
                      className={cn(
                        'font-bold tabular-nums',
                        chartDelta > 0 ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]',
                      )}
                    >
                      {chartDelta > 0 ? '↑' : '↓'} {Math.abs(chartDelta)} points
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </div>
          <div className="mt-4 h-[220px] w-full">
            {profileQuery.isPending ? (
              <div className="h-full w-full sn-sk rounded-xl" aria-busy />
            ) : chartPoints.length < 2 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] px-4 text-center">
                <p className="text-sn-sm text-[color:var(--t2)]">
                  Need at least two scored practices to draw a trend for this skill.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPoints} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="myProgressFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="var(--blue)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--t3)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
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
                    formatter={(v) => [`${v}/100`, focusSkill.label]}
                  />
                  <ReferenceLine
                    y={SKILL_TARGET}
                    stroke="var(--t3)"
                    strokeDasharray="4 4"
                    label={{
                      value: `Target ${SKILL_TARGET}`,
                      position: 'insideTopRight',
                      fill: 'var(--t3)',
                      fontSize: 11,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="var(--blue)"
                    fill="url(#myProgressFill)"
                    strokeWidth={2.25}
                    dot={{ r: 3.5, strokeWidth: 2, stroke: 'var(--blue)', fill: 'var(--s1)' }}
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col p-5 sm:p-6')}>
          <h3 className="text-base font-bold tracking-tight text-[color:var(--t1)]">
            From your latest practice
          </h3>
          {!latest ? (
            <p className="mt-4 text-sn-sm text-[color:var(--t2)]">
              No scored practice in this date range yet.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                {sessionTitle(latest)} ·{' '}
                {formatShortDate(latest.completed_at ? Date.parse(latest.completed_at) : null)}
                {latest.has_audio ? ' · Recording available' : ''}
              </p>
              <div className="mt-4">
                <MiniAudioPlayer sessionId={latestId} durationHintSec={durationHint} />
              </div>
              <div className="mt-4 space-y-2.5">
                {transcriptSnippet.prospect ? (
                  <div className="rounded-lg bg-[color:var(--s3)]/80 px-3 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                      Prospect
                    </p>
                    <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t1)]">
                      {transcriptSnippet.prospect}
                    </p>
                  </div>
                ) : null}
                {transcriptSnippet.you ? (
                  <div className="rounded-lg bg-[color:var(--s3)]/80 px-3 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                      You
                    </p>
                    <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t1)]">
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
                  <div className="h-16 sn-sk rounded-lg" aria-busy />
                ) : null}
              </div>
              {suggestedApproach ? (
                <div className="mt-4 rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_7%,var(--s1))] px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[color:var(--blue)]">
                    <Info className="size-3.5" aria-hidden />
                    Suggested approach
                  </p>
                  <p className="mt-1.5 text-sn-sm italic leading-relaxed text-[color:var(--t1)]">
                    “{suggestedApproach}”
                  </p>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
        <div className="px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
          <h3 className="text-base font-bold tracking-tight text-[color:var(--t1)]">Related practice</h3>
        </div>
        <div className="overflow-x-auto px-3 pb-2 sm:px-5">
          <table className="w-full min-w-[28rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-[color:var(--line2)] text-[11px] font-bold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                <th className="px-2 pb-2.5">Scenario</th>
                <th className="px-2 pb-2.5">Date</th>
                <th className="px-2 pb-2.5">Score</th>
                <th className="px-2 pb-2.5 text-right"> </th>
              </tr>
            </thead>
            <tbody>
              {profileQuery.isPending ? (
                <tr>
                  <td colSpan={4} className="px-2 py-6">
                    <div className="h-10 sn-sk rounded-lg" aria-busy />
                  </td>
                </tr>
              ) : related.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-2 py-8 text-center text-sn-sm text-[color:var(--t2)]">
                    No related practice in this range.
                  </td>
                </tr>
              ) : (
                related.map((session) => {
                  const id = session.id;
                  const ms = session.completed_at ? Date.parse(session.completed_at) : null;
                  const score = Number.isFinite(session.overall_score)
                    ? Math.round(session.overall_score)
                    : null;
                  return (
                    <tr
                      key={id || `${sessionTitle(session)}-${ms}`}
                      className="border-b border-[color:var(--line2)]/70 last:border-0 transition-colors hover:bg-[color:var(--s3)]/50"
                    >
                      <td className="px-2 py-3 text-sn-sm font-bold text-[color:var(--t1)]">
                        {sessionTitle(session)}
                      </td>
                      <td className="px-2 py-3 text-sn-sm text-[color:var(--t2)]">
                        {formatShortDate(ms)}
                      </td>
                      <td className="px-2 py-3 text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">
                        {score ?? '—'}
                      </td>
                      <td className="px-2 py-3 text-right">
                        {id ? (
                          <Link
                            href={`/hatch/learn/history/${encodeURIComponent(id)}`}
                            className="inline-flex items-center gap-1 text-sn-sm font-bold text-[color:var(--blue)] transition-opacity hover:opacity-80"
                          >
                            Review
                            <ArrowRight className="size-3.5" aria-hidden />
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
        <div className="border-t border-[color:var(--line2)] px-5 py-3 sm:px-6">
          <p className="text-right text-[11px] text-[color:var(--t3)]">
            Practice results only · scores from your completed roleplays
          </p>
        </div>
      </section>
    </div>
  );
}
