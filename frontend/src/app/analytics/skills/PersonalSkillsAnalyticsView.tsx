'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Award,
  BarChart2,
  ChevronRight,
  FileText,
  RefreshCw,
  Star,
  TrendingDown,
  TrendingUp,
  Zap,
  Target,
  Phone,
} from 'lucide-react';
import { authFetch } from '@/lib/api/authFetch';
import { AppShell } from '@/components/layout/AppShell';
import { SkillRadar, SkillHistoryChart } from '@/components/analytics/SkillRadar';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';

// ── Constants ──────────────────────────────────────────────────────────────

const SKILL_KEYS = [
  'empathy', 'confidence', 'objection_handling', 'clarity',
  'pacing', 'active_listening', 'closing', 'rapport',
] as const;

type SkillKey = typeof SKILL_KEYS[number];

const SKILL_LABELS_SHORT: Record<SkillKey, string> = {
  empathy: 'Empathy',
  confidence: 'Confidence',
  objection_handling: 'Objections',
  clarity: 'Clarity',
  pacing: 'Pacing',
  active_listening: 'Listening',
  closing: 'Closing',
  rapport: 'Rapport',
};

// ── Helpers ────────────────────────────────────────────────────────────────

function scoreColor(_v: number): string {
  return 'var(--blue)';
}

function scoreGradient(v: number): string {
  const c = scoreColor(v);
  return `linear-gradient(90deg, color-mix(in oklab, ${c} 40%, transparent), ${c})`;
}

function tierLabel(v: number): { text: string; tier: 'strong' | 'good' | 'low' | 'none' } {
  if (v >= 75) return { text: 'Strong', tier: 'strong' };
  if (v >= 50) return { text: 'Good', tier: 'good' };
  if (v > 0) return { text: 'Needs work', tier: 'low' };
  return { text: 'No data', tier: 'none' };
}

function getSkillScore(snapshot: unknown, key: string): number {
  return ((snapshot as Record<string, number>)?.[key] ?? 0);
}

// ── KPI Tile ───────────────────────────────────────────────────────────────

function KpiTile({
  label,
  value,
  sub,
  icon: Icon,
  delay,
  suffix,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ElementType;
  delay: number;
  suffix?: string;
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, ease: 'easeOut' }}
      className={cn(
        ENTERPRISE_SURFACE_PANEL,
        'relative overflow-hidden p-5',
      )}
    >
      {/* Top accent bar */}
      <div
        className="absolute inset-x-0 top-0 h-[2px] rounded-t-[12px]"
        style={{ background: 'var(--blue)' }}
      />

      <div className="mb-4 flex items-center justify-between">
        <p className="text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
          {label}
        </p>
        <span
          className="flex size-7 items-center justify-center rounded-[8px]"
          style={{
            background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
            outline: '1px solid color-mix(in oklab, var(--blue) 28%, transparent)',
          }}
        >
          <Icon className="size-3.5" style={{ color: 'var(--blue)' }} />
        </span>
      </div>

      <div className="flex items-end gap-1">
        <p
          className="text-[clamp(1.875rem,3.6vw,2.35rem)] font-semibold leading-[1.05] tracking-[-0.045em] tabular-nums text-[color:var(--t1)] [font-variant-numeric:tabular-nums]"
        >
          {value}
        </p>
        {suffix && (
          <span className="mb-0.5 text-[13px] font-semibold text-[color:var(--t1)]">{suffix}</span>
        )}
      </div>

      {sub && (
        <p className="mt-2 text-[12px] text-[color:var(--t1)]">{sub}</p>
      )}
    </motion.article>
  );
}

// ── Skill Card ─────────────────────────────────────────────────────────────

function SkillCard({
  label,
  score,
  prev,
  delay,
}: {
  label: string;
  score: number;
  prev: number | null;
  delay: number;
}) {
  const delta = prev != null ? score - prev : null;
  const tier = tierLabel(score);

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, ease: 'easeOut' }}
      className={cn(ENTERPRISE_SURFACE_PANEL, 'relative overflow-hidden p-4 pl-[20px]')}
    >
      {/* Left accent stripe */}
      <div
        className="absolute inset-y-0 left-0 w-[4px] rounded-l-[12px]"
        style={{ background: 'var(--blue)' }}
        aria-hidden
      />

      {/* Header: label + delta */}
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[color:var(--t2)]">
          {label}
        </p>
        {delta != null && Math.abs(delta) >= 0.5 && (
          <span
            className="flex shrink-0 items-center gap-0.5 rounded-[4px] px-1.5 py-0.5 text-[9px] font-bold"
            style={{
              background: 'color-mix(in oklab, var(--blue) 12%, transparent)',
              color: 'var(--blue)',
            }}
          >
            {delta > 0 ? <TrendingUp className="size-2.5" /> : <TrendingDown className="size-2.5" />}
            {Math.abs(delta).toFixed(1)}
          </span>
        )}
      </div>

      {/* Score + out of 100 */}
      <div className="mt-2 flex items-end gap-1">
        <p className="text-[32px] font-black leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
          {score > 0 ? score.toFixed(0) : '—'}
        </p>
        {score > 0 && (
          <span className="mb-0.5 text-[11px] font-semibold text-[color:var(--t1)]">/100</span>
        )}
      </div>

      {/* Progress bar */}
      <div className="mt-3 h-[5px] overflow-hidden rounded-full bg-[color:var(--s1)]">
        <motion.div
          className="h-full rounded-full"
          style={{ background: scoreGradient(score) }}
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ delay: delay + 0.12, duration: 0.7, ease: 'easeOut' }}
        />
      </div>

      {/* Tier pill */}
      <div className="mt-2.5">
        <span
          className="inline-flex items-center rounded-[4px] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em]"
          style={{
            background: 'color-mix(in oklab, var(--blue) 10%, transparent)',
            color: 'var(--blue)',
          }}
        >
          {tier.text}
        </span>
      </div>
    </motion.article>
  );
}

// ── Section Header ─────────────────────────────────────────────────────────

function SectionTitle({ children, meta }: { children: React.ReactNode; meta?: string }) {
  return (
    <div className="flex items-center justify-between">
      <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[color:var(--t2)]">
        {children}
      </p>
      {meta && (
        <span className="text-[11px] text-[color:var(--t2)]">{meta}</span>
      )}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function PersonalSkillsAnalyticsView() {
  const router = useRouter();
  const [activeSkills, setActiveSkills] = useState<string[]>(
    SKILL_KEYS.slice(0, 4) as unknown as string[],
  );

  const { data, isLoading, error, refetch, isRefetching } = useQuery<SkillRadarData>({
    queryKey: ['skill-radar'],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar');
      if (r.error || !r.data) throw new Error(r.error ?? 'Failed');
      return r.data;
    },
    staleTime: 60_000,
  });

  const toggleSkill = (key: string) => {
    setActiveSkills((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key],
    );
  };

  const callsAnalyzed = data?.current?.calls_analyzed ?? 0;

  const stats = useMemo(() => {
    if (!data?.current) return null;
    const scores = SKILL_KEYS.map((key) => ({
      key,
      score: getSkillScore(data.current, key),
      delta: data.previous
        ? getSkillScore(data.current, key) - getSkillScore(data.previous, key)
        : null,
    }));
    const valid = scores.filter((s) => s.score > 0);
    const avgScore = valid.length
      ? valid.reduce((sum, s) => sum + s.score, 0) / valid.length
      : 0;
    const best = scores.reduce((b, s) => (s.score > b.score ? s : b), scores[0]!);
    const worst = valid.length > 1
      ? valid.reduce((w, s) => (s.score < w.score ? s : w), valid[0]!)
      : null;
    const avgDelta = data.previous
      ? scores.reduce((sum, s) => sum + (s.delta ?? 0), 0) / scores.length
      : null;
    return { scores, avgScore, best, worst, avgDelta };
  }, [data]);

  const sortedKeys = useMemo(() => {
    if (!data?.current) return [...SKILL_KEYS] as SkillKey[];
    return [...SKILL_KEYS].sort(
      (a, b) => getSkillScore(data.current, b) - getSkillScore(data.current, a),
    );
  }, [data]);

  return (
    <AppShell enterpriseFrame>
      <div className={cn('flex min-h-0 flex-1 flex-col', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>

          {/* ── Header ── */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line2)] pb-6">
            <div>
              <div className="mb-3 flex items-center gap-1.5">
                <Link
                  href="/analytics"
                  className="flex items-center gap-1 text-[11px] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
                >
                  Analytics
                </Link>
                <ChevronRight className="size-3 text-[color:var(--t2)]" />
                <span className="text-[11px] font-medium text-[color:var(--t2)]">Skills</span>
              </div>
              <h1 className="text-[clamp(1.5rem,3vw,2rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                Skill Analytics
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                Your 8-axis performance profile and growth over time.
                {!isLoading && callsAnalyzed > 0 && (
                  <span className="ml-1.5 inline-flex items-center gap-1 text-[color:var(--t2)]">
                    <span className="inline-block size-1 rounded-full bg-[color:var(--blue)] opacity-70" />
                    {callsAnalyzed} call{callsAnalyzed !== 1 ? 's' : ''} analyzed
                  </span>
                )}
              </p>
            </div>
            <button
              onClick={() => refetch()}
              disabled={isRefetching}
              className="inline-flex items-center gap-2 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-2 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:rgba(255,255,255,0.12)] hover:text-[color:var(--t1)] disabled:opacity-40"
            >
              <RefreshCw className={cn('size-3.5', isRefetching && 'animate-spin')} />
              Refresh
            </button>
          </div>

          {/* ── Error banner ── */}
          {error && (
            <div className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--blue)_30%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)] px-4 py-3 text-[13px] text-[color:var(--blue)]">
              Failed to load skill data.{' '}
              <button onClick={() => refetch()} className="font-semibold underline underline-offset-2">
                Retry
              </button>
            </div>
          )}

          {/* ── Zero state ── */}
          {!isLoading && callsAnalyzed === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(ENTERPRISE_SURFACE_PANEL, 'flex flex-col items-center px-8 py-20 text-center')}
            >
              <div
                className="mb-6 flex size-18 items-center justify-center rounded-[16px]"
                style={{
                  background: 'color-mix(in oklab, var(--blue) 10%, transparent)',
                  outline: '1px solid color-mix(in oklab, var(--blue) 28%, transparent)',
                }}
              >
                <BarChart2 className="size-9 text-[color:var(--blue)]" />
              </div>
              <h3 className="text-[17px] font-bold text-[color:var(--t1)]">
                Your Skill Profile is waiting
              </h3>
              <p className="mx-auto mt-2.5 max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
                Complete 3 practice calls to unlock your personalised 8-axis skill breakdown and
                track your progress over time.
              </p>
              <button
                onClick={() => router.push('/training')}
                className="mt-7 inline-flex items-center gap-2 rounded-[9px] px-6 py-2.5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: 'var(--blue)' }}
              >
                <Zap className="size-4" />
                Start a Practice Session
              </button>
            </motion.div>
          )}

          {/* ── Main content ── */}
          {(isLoading || callsAnalyzed > 0) && (
            <div className="space-y-8">

              {/* ── KPI strip ── */}
              {stats && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <KpiTile
                    label="Avg Score"
                    value={stats.avgScore.toFixed(0)}
                    suffix="/100"
                    sub={tierLabel(stats.avgScore).text}
                    icon={BarChart2}
                    delay={0}
                  />
                  <KpiTile
                    label="Calls Analyzed"
                    value={callsAnalyzed}
                    sub="practice sessions"
                    icon={Phone}
                    delay={0.04}
                  />
                  <KpiTile
                    label="Best Skill"
                    value={SKILL_LABELS_SHORT[stats.best.key]}
                    sub={`${stats.best.score.toFixed(0)} / 100`}
                    icon={Star}
                    delay={0.08}
                  />
                  <KpiTile
                    label="Week Change"
                    value={
                      stats.avgDelta != null
                        ? `${stats.avgDelta >= 0 ? '+' : ''}${stats.avgDelta.toFixed(1)}`
                        : '—'
                    }
                    sub={stats.avgDelta != null ? 'avg across all skills' : 'complete more calls'}
                    icon={stats.avgDelta != null && stats.avgDelta < 0 ? TrendingDown : TrendingUp}
                    delay={0.12}
                  />
                </div>
              )}

              {/* ── Radar + Ranked skills table ── */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1fr]">

                {/* Radar panel */}
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'p-6')}>
                  <div className="mb-1 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex size-6 items-center justify-center rounded-[6px]"
                        style={{
                          background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                          outline: '1px solid color-mix(in oklab, var(--blue) 26%, transparent)',
                        }}
                      >
                        <Target className="size-3.5 text-[color:var(--blue)]" />
                      </span>
                      <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">
                        Skill Radar
                      </h2>
                    </div>
                    {data?.previous && (
                      <span className="rounded-[4px] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] text-[color:var(--t2)]">
                        vs last session
                      </span>
                    )}
                  </div>
                  <p className="mb-5 ml-8 text-[12px] text-[color:var(--t2)]">
                    8-axis performance snapshot
                  </p>
                  <SkillRadar data={data} loading={isLoading} compact />
                </div>

                {/* All-skills ranked table */}
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'overflow-hidden')}>
                  <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex size-6 items-center justify-center rounded-[6px]"
                        style={{
                          background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                          outline: '1px solid color-mix(in oklab, var(--blue) 26%, transparent)',
                        }}
                      >
                        <BarChart2 className="size-3.5 text-[color:var(--blue)]" />
                      </span>
                      <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">All Skills</h2>
                    </div>
                    <span className="text-[11px] text-[color:var(--t2)]">ranked by score</span>
                  </div>

                  {sortedKeys.map((key, i) => {
                    const score = data?.current ? getSkillScore(data.current, key) : 0;
                    const prevScore = data?.previous ? getSkillScore(data.previous, key) : null;
                    const delta = prevScore != null ? score - prevScore : null;
                    return (
                      <motion.div
                        key={key}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.045, ease: 'easeOut' }}
                        className={cn(
                          'group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[color:var(--s2)]',
                          i < sortedKeys.length - 1 && 'border-b border-[color:var(--line2)]',
                        )}
                      >
                        {/* Rank circle */}
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-[9px] font-bold text-[color:var(--t2)]">
                          {i + 1}
                        </span>

                        <span className="w-[76px] shrink-0 text-[12px] font-medium text-[color:var(--t2)]">
                          {SKILL_LABELS_SHORT[key]}
                        </span>

                        {/* Progress bar */}
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--s1)]">
                          <motion.div
                            className="h-full rounded-full"
                            style={{ background: scoreGradient(score) }}
                            initial={{ width: 0 }}
                            animate={{ width: `${score}%` }}
                            transition={{ delay: i * 0.045 + 0.18, duration: 0.55, ease: 'easeOut' }}
                          />
                        </div>

                        {/* Score */}
                        <span
                          className="w-8 shrink-0 text-right text-[13px] font-black tabular-nums text-[color:var(--t1)]"
                        >
                          {score > 0 ? score.toFixed(0) : '—'}
                        </span>

                        {/* Delta */}
                        {delta != null && Math.abs(delta) >= 0.5 ? (
                          <span
                            className="w-9 shrink-0 text-right text-[10px] font-semibold tabular-nums"
                            style={{ color: 'var(--blue)' }}
                          >
                            {delta > 0 ? '+' : ''}{delta.toFixed(1)}
                          </span>
                        ) : (
                          <span className="w-9 shrink-0 text-right text-[10px] text-[color:var(--t3)]">—</span>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </div>

              {/* ── 8-card skill breakdown grid ── */}
              {!isLoading && data?.current && (
                <div>
                  <div className="mb-3.5">
                    <SectionTitle>Skill breakdown</SectionTitle>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {SKILL_KEYS.map((key, i) => {
                      const score = getSkillScore(data.current, key);
                      const prevScore = data.previous ? getSkillScore(data.previous, key) : null;
                      return (
                        <SkillCard
                          key={key}
                          label={SKILL_LABELS_SHORT[key]}
                          score={score}
                          prev={prevScore}
                          delay={i * 0.04}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ── Coaching tips ── */}
              {!isLoading && data?.tips && data.tips.length > 0 && (
                <div>
                  <div className="mb-3.5">
                    <SectionTitle>Top growth areas</SectionTitle>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {data.tips.slice(0, 3).map((tip, i) => (
                      <motion.div
                        key={tip.skill}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.07, ease: 'easeOut' }}
                        className={cn(ENTERPRISE_SURFACE_STATIC, 'relative overflow-hidden p-4 pl-[20px]')}
                      >
                        <div
                          className="absolute inset-y-0 left-0 w-[4px] rounded-l-[12px]"
                          style={{ background: 'var(--blue)' }}
                          aria-hidden
                        />
                        <div className="mb-3 flex items-center gap-2.5">
                          <span
                            className="flex size-8 shrink-0 items-center justify-center rounded-[8px] text-[13px] font-black"
                            style={{
                              background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                              color: 'var(--blue)',
                              outline: '1px solid color-mix(in oklab, var(--blue) 26%, transparent)',
                            }}
                          >
                            {tip.score.toFixed(0)}
                          </span>
                          <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                            {tip.label}
                          </p>
                        </div>
                        <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
                          {tip.tip}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Skill history trend ── */}
              {!isLoading && data?.history && data.history.length > 1 && (
                <div className={cn(ENTERPRISE_SURFACE_PANEL, 'p-6')}>
                  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="mb-1 flex items-center gap-2">
                        <span
                          className="flex size-6 items-center justify-center rounded-[6px]"
                          style={{
                            background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                            outline: '1px solid color-mix(in oklab, var(--blue) 26%, transparent)',
                          }}
                        >
                          <TrendingUp className="size-3.5 text-[color:var(--blue)]" />
                        </span>
                        <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">
                          Skill History
                        </h2>
                      </div>
                      <p className="ml-8 text-[12px] text-[color:var(--t2)]">
                        {data.history.length} session{data.history.length !== 1 ? 's' : ''} tracked
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SKILL_KEYS.map((key) => {
                        const isActive = activeSkills.includes(key);
                        return (
                          <button
                            key={key}
                            onClick={() => toggleSkill(key)}
                            className="rounded-[5px] border px-2.5 py-1 text-[10px] font-semibold transition-all"
                            style={
                              isActive
                                ? {
                                    borderColor: 'color-mix(in oklab, var(--blue) 40%, transparent)',
                                    background: 'color-mix(in oklab, var(--blue) 12%, transparent)',
                                    color: 'var(--blue)',
                                  }
                                : {
                                    borderColor: 'var(--line2)',
                                    background: 'transparent',
                                    color: 'var(--t3)',
                                  }
                            }
                          >
                            {SKILL_LABELS_SHORT[key]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <SkillHistoryChart history={data.history} activeSkills={activeSkills} />
                </div>
              )}

            </div>
          )}

          {/* ── More insights ── */}
          <div>
            <div className="mb-3.5">
              <SectionTitle>More insights</SectionTitle>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                {
                  icon: FileText,
                  title: 'Weekly Performance Report',
                  desc: 'Your CCS trend, top win, and one thing to fix this week.',
                  href: '/reports/weekly',
                },
                {
                  icon: Award,
                  title: 'Certifications',
                  desc: 'Earn badges that prove your sales skills to managers and teams.',
                  href: '/certifications',
                },
              ].map(({ icon: Icon, title, desc, href }) => (
                <button
                  key={href}
                  onClick={() => router.push(href)}
                  className={cn(
                    ENTERPRISE_SURFACE_PANEL,
                    'group flex items-center gap-4 p-4 text-left',
                  )}
                >
                  <div
                    className="flex size-10 shrink-0 items-center justify-center rounded-[10px]"
                    style={{
                      background: 'color-mix(in oklab, var(--blue) 10%, transparent)',
                      outline: '1px solid color-mix(in oklab, var(--blue) 24%, transparent)',
                    }}
                  >
                    <Icon className="size-5 text-[color:var(--blue)]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</p>
                    <p className="mt-0.5 text-[12px] leading-snug text-[color:var(--t2)]">{desc}</p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-[color:var(--t2)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[color:var(--t1)]" />
                </button>
              ))}
            </div>
          </div>

        </div>
      </div>
    </AppShell>
  );
}
