'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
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

export const PANEL_SURFACE =
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] shadow-[0_2px_12px_rgba(0,0,0,0.22)]';

type RangeDays = 7 | 30 | 90;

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

const REC_ICON_SHELLS = [
  'bg-violet-500/10 text-violet-300 ring-violet-500/25',
  'bg-orange-500/10 text-orange-300 ring-orange-400/30',
  'bg-sky-500/10 text-sky-400 ring-sky-500/25',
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

export function TeamInsightBanner({
  focus,
  rangeDays,
}: {
  focus: TeamFocusArea;
  rangeDays: RangeDays;
}) {
  if (!focus.description) return null;

  const rangeLabel = rangeDays === 7 ? '7 days' : rangeDays === 90 ? '90 days' : '30 days';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className={cn(PANEL_SURFACE, 'relative overflow-hidden')}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] via-transparent to-transparent"
      />
      <div className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-400 ring-1 ring-inset ring-sky-500/25">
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
}) {
  const avg = rep ? repSkillAvg(rep) : 0;
  const dims = rep
    ? [...SKILL_RADAR_DIMENSIONS].map((d) => ({ d, v: rep.dimensions[d] })).sort((a, b) => b.v - a.v)
    : [];
  const trendDisplay = trend > 0 ? `+${trend}` : trend < 0 ? String(trend) : '0';
  const recs = courseRecs.length
    ? courseRecs
    : dims.slice(-3).map((d, i) => ({
        title: i === 0 ? `Mastering ${d.d}` : `${d.d} Fundamentals`,
        reason: `Scored ${d.v} — below team average`,
        course_id: '',
        iconShell: REC_ICON_SHELLS[i] ?? REC_ICON_SHELLS[0],
      }));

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
                  <h2 className="truncate text-[16px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                    {rep.name}
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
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
                  {sessions.map((s) => (
                    <div
                      key={s.name}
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
                  ))}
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
