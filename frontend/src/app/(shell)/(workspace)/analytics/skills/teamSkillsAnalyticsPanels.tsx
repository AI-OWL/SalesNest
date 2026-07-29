'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  BookOpen,
  Flag,
  Target,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import {
  SKILL_RADAR_DIMENSIONS,
  type SkillRadarRepSeries,
  type TeamFocusArea,
} from '@/features/hatch-admin/types/commandCenterTypes';
import { cn } from '@/lib/utils';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { RepStatus } from '@/features/team/getRepStatus';
import { REP_STATUS_LABELS, managerActionForStatus } from '@/features/team/getRepStatus';

export const PANEL_SURFACE =
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] shadow-[0_2px_12px_rgba(0,0,0,0.22)]';

import { analyticsRangeLabel, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

function repSkillAvg(rep: SkillRadarRepSeries): number {
  return Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) /
      SKILL_RADAR_DIMENSIONS.length,
  );
}

function scoreColor(v: number): string {
  if (v >= 70) return 'var(--blue)';
  if (v >= 40) return '#f59e0b';
  return '#ef4444';
}

function scoreBadgeClass(v: number): string {
  if (v >= 70) return 'bg-[color:color-mix(in_oklab,var(--blue)_15%,transparent)] text-[color:var(--blue)]';
  if (v >= 40) return 'bg-amber-500/10 text-amber-400';
  return 'bg-red-500/10 text-red-400';
}

export type RepSkillDrawerSession = { name: string; date: string; score: number };

export type RepSkillDrawerRec = {
  title: string;
  reason: string;
  course_id: string;
  iconShell: string;
};

/** Optional Team-page training payload — reuse table progress metrics, no new API. */
export type RepDrawerTrainingProgress = {
  percent: number;
  label: string;
  completedModules: number | null;
  totalModules: number | null;
  courseTitle?: string | null;
  enrollmentStatus?: string | null;
  graduatedAt?: string | null;
};

const REC_ICON_SHELLS = [
  WORKSPACE_KPI_ICON_SHELL.violet,
  WORKSPACE_KPI_ICON_SHELL.orange,
  WORKSPACE_KPI_ICON_SHELL.sky,
] as const;

function DrawerSection({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-3">
        <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{title}</h3>
        {subtitle ? (
          <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{subtitle}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function DrawerStatTile({
  label,
  value,
  accentClassName,
}: {
  label: string;
  value: string;
  accentClassName?: string;
}) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3 text-center">
      <p
        className={cn(
          'text-[1.35rem] font-semibold leading-none tracking-[-0.03em] tabular-nums',
          accentClassName ?? 'text-[color:var(--t1)]',
        )}
      >
        {value}
      </p>
      <p className="mt-1.5 text-[10px] font-medium text-[color:var(--t2)]">{label}</p>
    </div>
  );
}

function formatGraduatedLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return null;
  }
}

export function TeamInsightBanner({
  focus,
  dateRange,
}: {
  focus: TeamFocusArea;
  dateRange: AnalyticsDateRange;
}) {
  if (!focus.description) return null;

  const rangeLabel = analyticsRangeLabel(dateRange);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className={PANEL_SURFACE}
    >
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.sky)}>
            <Zap className="size-[18px]" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Team insight · last {rangeLabel}
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed tracking-[-0.01em] text-[color:var(--t1)]">
              {focus.description}
            </p>
          </div>
        </div>

        {focus.weakest.length > 0 ? (
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Focus dimensions
            </p>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              {focus.weakest.map((item) => (
                <span
                  key={item.name}
                  className="inline-flex items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[11px] font-medium text-[color:var(--t1)]"
                >
                  <Target className="size-3 text-orange-400" aria-hidden />
                  <span className="max-w-[140px] truncate">{item.name}</span>
                  <span className="rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-orange-300">
                    {item.pct}
                  </span>
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}

export function RepProfileDrawer({
  rep,
  sessions,
  deltas,
  trend,
  courseRecs,
  onClose,
  onAssignCourse,
  onFlagRep,
  isFlagged = false,
  status,
  managerAction,
  trainingProgress,
}: {
  rep: SkillRadarRepSeries | null;
  sessions: RepSkillDrawerSession[];
  deltas: Record<string, number>;
  trend: number;
  courseRecs: RepSkillDrawerRec[];
  onClose: () => void;
  onAssignCourse: (rep: SkillRadarRepSeries, courseId?: string) => void;
  onFlagRep: (rep: SkillRadarRepSeries) => void;
  isFlagged?: boolean;
  /** When set (Team page), show status badge + manager action in the header. */
  status?: RepStatus;
  /** Override manager-action copy; defaults from status when omitted. */
  managerAction?: string;
  /** Assigned training + module progress from Team roster metrics. */
  trainingProgress?: RepDrawerTrainingProgress | null;
}) {
  const avg = rep ? repSkillAvg(rep) : 0;
  const dims = rep
    ? [...SKILL_RADAR_DIMENSIONS].map((d) => ({ d, v: rep.dimensions[d] })).sort((a, b) => b.v - a.v)
    : [];
  const strengths = dims.slice(0, 2).filter((d) => d.v > 0);
  const skillGaps = dims.slice(-2).filter((d) => d.v < 70).reverse();
  const trendDisplay = trend > 0 ? `+${trend}` : trend < 0 ? String(trend) : '0';
  const recs = courseRecs.length
    ? courseRecs
    : dims.slice(-3).map((d, i) => ({
        title: i === 0 ? `Mastering ${d.d}` : `${d.d} Fundamentals`,
        reason: `Scored ${d.v} — below team average`,
        course_id: '',
        iconShell: REC_ICON_SHELLS[i] ?? REC_ICON_SHELLS[0],
      }));

  const resolvedAction =
    managerAction ?? (status ? managerActionForStatus(status) : null);
  const enrollment = (trainingProgress?.enrollmentStatus ?? '').toLowerCase();
  const isCertified = status === 'certified' || enrollment === 'graduated' || enrollment === 'completed';
  const graduatedLabel = formatGraduatedLabel(trainingProgress?.graduatedAt);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!rep) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [rep, onClose]);

  if (!mounted) return null;

  return createPortal(
    <>
      <AnimatePresence>
        {rep ? (
          <motion.div
            key="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-[4px]"
            onClick={onClose}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {rep ? (
          <motion.aside
            key="drawer"
            role="dialog"
            aria-modal="true"
            aria-label={`${rep.name} skill profile`}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed bottom-0 right-0 top-0 z-[210] flex w-full max-w-[440px] flex-col border-l border-[color:var(--line2)] bg-[color:var(--bg)] shadow-[-8px_0_32px_rgba(0,0,0,0.35)]"
          >
            <div className="relative flex-shrink-0 overflow-hidden border-b border-[color:var(--line2)] px-5 py-4">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] to-transparent"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close profile"
                className="absolute right-4 top-4 z-10 flex size-10 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
              >
                <X className="size-5" />
              </button>
              <div className="relative flex items-center gap-3 pr-12">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[14px] font-bold text-[color:var(--blue)] ring-2 ring-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]">
                  {rep.initials}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-[16px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                      {rep.name}
                    </h2>
                    {status ? (
                      <span
                        className="inline-flex shrink-0 items-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-1.5 py-0.5 text-[10px] font-semibold text-[color:var(--t2)]"
                        title={resolvedAction ?? undefined}
                      >
                        {REP_STATUS_LABELS[status]}
                      </span>
                    ) : null}
                  </div>
                  {rep.email ? (
                    <p className="mt-0.5 truncate text-[12px] text-[color:var(--t2)]">{rep.email}</p>
                  ) : null}
                  {resolvedAction ? (
                    <p className="mt-1 text-[12px] font-medium text-[color:var(--blue)]">
                      {resolvedAction}
                    </p>
                  ) : null}
                  <p className={cn('text-[12px] text-[color:var(--t2)]', resolvedAction || rep.email ? 'mt-1' : 'mt-0.5')}>
                    {sessions.length} sessions · avg{' '}
                    <span className="font-semibold tabular-nums" style={{ color: scoreColor(avg) }}>
                      {avg}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
              <div className="grid grid-cols-3 gap-2.5">
                <DrawerStatTile label="Avg score" value={String(avg)} accentClassName="text-[color:var(--blue)]" />
                <DrawerStatTile
                  label="30D trend"
                  value={trendDisplay}
                  accentClassName={trend >= 0 ? 'text-emerald-400' : 'text-red-400'}
                />
                <DrawerStatTile label="Sessions" value={String(sessions.length)} />
              </div>

              {trainingProgress ? (
                <DrawerSection
                  title="Assigned training"
                  subtitle={
                    trainingProgress.courseTitle
                      ? trainingProgress.courseTitle
                      : 'Module completion on the preferred enrollment'
                  }
                >
                  <div className={cn(PANEL_SURFACE, 'space-y-3 p-4')}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[18px] font-semibold tabular-nums text-[color:var(--t1)]">
                        {trainingProgress.label}
                      </span>
                      {trainingProgress.completedModules != null &&
                      trainingProgress.totalModules != null &&
                      trainingProgress.totalModules > 0 ? (
                        <span className="text-[11px] text-[color:var(--t3)]">
                          {trainingProgress.completedModules}/{trainingProgress.totalModules} modules
                        </span>
                      ) : null}
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s2)]"
                      role="progressbar"
                      aria-valuenow={trainingProgress.percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Training progress ${trainingProgress.label}`}
                    >
                      <div
                        className="h-full rounded-full bg-[color:var(--blue)]"
                        style={{ width: `${trainingProgress.percent}%` }}
                      />
                    </div>
                  </div>
                </DrawerSection>
              ) : null}

              {isCertified ? (
                <DrawerSection title="Certification" subtitle="Hatch enrollment graduation">
                  <div className={cn(PANEL_SURFACE, 'flex items-center gap-3 p-4')}>
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                        WORKSPACE_KPI_ICON_SHELL.sky,
                      )}
                    >
                      <Award className="size-[18px]" strokeWidth={2} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-[color:var(--t1)]">Certified</p>
                      <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">
                        {graduatedLabel
                          ? `Graduated ${graduatedLabel}`
                          : 'Graduation date unavailable'}
                      </p>
                    </div>
                  </div>
                </DrawerSection>
              ) : null}

              {/*
                FLAG: discrete objection-category taxonomy is not on the skill-analytics
                payload — "Objection Handling" surfaces only as a skill-radar dimension.
              */}
              {(strengths.length > 0 || skillGaps.length > 0) ? (
                <DrawerSection
                  title="Strengths & skill gaps"
                  subtitle="Top and lowest skill radar dimensions"
                >
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={cn(PANEL_SURFACE, 'space-y-2 p-3.5')}>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                        Strengths
                      </p>
                      {strengths.length > 0 ? (
                        strengths.map(({ d, v }) => (
                          <div key={d} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[12px] text-[color:var(--t1)]">{d}</span>
                            <span className="text-[11px] font-semibold tabular-nums text-[color:var(--blue)]">
                              {v}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-[11px] text-[color:var(--t3)]">No scored strengths yet</p>
                      )}
                    </div>
                    <div className={cn(PANEL_SURFACE, 'space-y-2 p-3.5')}>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                        Gaps
                      </p>
                      {skillGaps.length > 0 ? (
                        skillGaps.map(({ d, v }) => (
                          <div key={d} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[12px] text-[color:var(--t1)]">{d}</span>
                            <span className="text-[11px] font-semibold tabular-nums text-amber-400">
                              {v}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-[11px] text-[color:var(--t3)]">No gaps flagged</p>
                      )}
                    </div>
                  </div>
                </DrawerSection>
              ) : null}

              <DrawerSection title="Dimension breakdown" subtitle="Scores and change vs prior period">
                <div className={cn(PANEL_SURFACE, 'space-y-3 p-4')}>
                  {dims.map(({ d, v }, i) => {
                    const delta = deltas[d] ?? 0;
                    return (
                      <div key={d} className="grid grid-cols-[minmax(0,1fr)_1fr_auto_auto] items-center gap-3">
                        <span className="truncate text-[11px] font-medium text-[color:var(--t2)]">{d}</span>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s2)]">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${v}%` }}
                            transition={{ delay: i * 0.03, duration: 0.45, ease: 'easeOut' }}
                            className="h-full rounded-full"
                            style={{ background: scoreColor(v) }}
                          />
                        </div>
                        <span className="w-7 text-right text-[11px] font-semibold tabular-nums text-[color:var(--t1)]">
                          {v}
                        </span>
                        <span
                          className={cn(
                            'w-8 text-right text-[10px] font-semibold tabular-nums',
                            delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-red-400' : 'text-[color:var(--t3)]',
                          )}
                        >
                          {delta > 0 ? `+${delta}` : delta < 0 ? String(delta) : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </DrawerSection>

              <DrawerSection title="Recent sessions" subtitle="Latest scored practice runs">
                <div className="space-y-2">
                  {sessions.length > 0 ? (
                    sessions.map((s) => (
                      <div
                        key={`${s.name}-${s.date}`}
                        className="flex items-center justify-between gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-3 transition-colors hover:border-[color:rgba(255,255,255,0.12)] hover:bg-[color:var(--s3)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-semibold text-[color:var(--t1)]">{s.name}</p>
                          <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">{s.date}</p>
                        </div>
                        <span
                          className={cn(
                            'inline-flex h-7 min-w-[2rem] shrink-0 items-center justify-center rounded-[8px] px-2 text-[12px] font-bold tabular-nums',
                            scoreBadgeClass(s.score),
                          )}
                        >
                          {s.score}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="rounded-[10px] border border-dashed border-[color:var(--line2)] px-3.5 py-4 text-[12px] text-[color:var(--t3)]">
                      No scored practice sessions in this range.
                    </p>
                  )}
                </div>
              </DrawerSection>

              <DrawerSection title="Recommended courses" subtitle="Target gaps from lowest dimensions">
                <div className="space-y-2">
                  {recs.map((r) => (
                    <div
                      key={r.title}
                      className="flex items-center gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-3.5"
                    >
                      <span
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                          r.iconShell,
                        )}
                      >
                        <BookOpen className="size-[18px]" strokeWidth={2} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-semibold text-[color:var(--t1)]">{r.title}</p>
                        <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">{r.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAssignCourse(rep, r.course_id || undefined)}
                        className="shrink-0 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]"
                      >
                        Assign
                      </button>
                    </div>
                  ))}
                </div>
              </DrawerSection>

              {/*
                FLAG — Manager notes / documented coaching actions:
                - Call-capture sessions have `manager_coaching_notes` per session, not a team-profile feed.
                - Gamification report cards expose AI `coaching_actions`, not manager-authored notes.
                - RepFlag stores only flagged_rep_ids + reason, not a notes timeline.
                Do not stub a notes UI until a roster-level notes API exists.
              */}
            </div>

            <div className="flex flex-shrink-0 gap-2.5 border-t border-[color:var(--line2)] bg-[color:var(--s3)] px-5 py-4">
              <button
                type="button"
                onClick={() => onAssignCourse(rep, recs[0]?.course_id || undefined)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-[8px] bg-[color:var(--blue)] py-2.5 text-[13px] font-semibold text-white shadow-sm transition-[filter,transform] hover:brightness-110 active:scale-[0.98]"
              >
                <UserPlus className="size-4" />
                Assign course
              </button>
              <button
                type="button"
                onClick={() => onFlagRep(rep)}
                className={cn(
                  'inline-flex flex-1 items-center justify-center gap-2 rounded-[8px] border py-2.5 text-[13px] font-semibold transition-colors',
                  isFlagged
                    ? 'border-red-500/35 bg-red-500/10 text-red-400 hover:bg-red-500/15'
                    : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:bg-[color:var(--s4)]',
                )}
              >
                <Flag className={cn('size-4', isFlagged && 'fill-current')} />
                {isFlagged ? 'Flagged' : 'Flag for coaching'}
              </button>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>
    </>,
    document.body,
  );
}
