'use client';

import { useMemo, useState, type ElementType } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Check,
  ChevronRight,
  ChevronDown,
  Clock,
  Calendar,
  Award,
  Eye,
  Map,
  PlayCircle,
  Globe,
} from 'lucide-react';
import { LB_PRIMARY_CTA_SHADOW } from '@/lib/hatchLearnDashboardChrome';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import type { ModuleSummary, MyEnrollmentSummary, ProgressOverview } from '@/features/hatch-learning/api';
import { AssignedCoursesPathPill } from '@/features/hatch-learning/components/AssignedCoursesPathPill';
import { HatchCourseManagerNote } from '@/features/hatch-learning/components/HatchCourseManagerNote';
import type { ManagerNote } from '@/features/hatch-learning/components/HatchCourseManagerNote';

const SURFACE = ENTERPRISE_SURFACE_PANEL;

// ─── Types ────────────────────────────────────────────────────────────────────

export type RepProgress = {
  id: string;
  name: string;
  initials: string;
  isYou?: boolean;
  percent: number;
  status: 'done' | 'in_progress' | 'not_started';
};

export type { ManagerNote } from '@/features/hatch-learning/components/HatchCourseManagerNote';

export type ModuleStep = {
  id: string;
  title: string;
  duration_min: number;
  completed?: boolean;
};

export type HatchCourseLandingPageProps = {
  courseId: string;
  progress: ProgressOverview;
  sortedModules: ModuleSummary[];
  assignedList: MyEnrollmentSummary[];
  resumeModuleId: string | null | undefined;
  dueDate?: string;
  managerNote?: ManagerNote;
  courseTag?: string;
  moduleSteps?: Record<string, ModuleStep[]>;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function estimateMinutes(modules: ModuleSummary[]) {
  const blocks = modules.reduce((s, m) => s + (m.blocks_total ?? 0), 0);
  return Math.max(blocks * 2, modules.length * 12);
}

function fmtMin(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r > 0 ? `~${h}h ${r}m` : `~${h}h`;
}

function hasStarted(progress: ProgressOverview, modules: ModuleSummary[]) {
  if ((progress.progress_percent ?? 0) > 0) return true;
  if (progress.completed_modules > 0) return true;
  return modules.some((m) => m.progress_status !== 'not_started' || (m.blocks_completed ?? 0) > 0);
}

function learnBullets(modules: ModuleSummary[]) {
  return modules.slice(0, 8).map((m) => {
    const d = (m.description ?? '').trim();
    return d.length > 12 ? d : `${m.title}: guided lessons and practice.`;
  });
}

// ─── Atoms ────────────────────────────────────────────────────────────────────

function Checkbox({ checked }: { checked?: boolean }) {
  return (
    <span
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border transition-colors',
        checked ? 'border-[color:var(--blue)] bg-[color:var(--blue)]' : 'border-[color:var(--line2)]',
      )}
    >
      {checked && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}
    </span>
  );
}

function ModPill({ children, variant }: { children: React.ReactNode; variant: 'green' | 'blue' | 'amber' }) {
  const styles = {
    green: 'bg-emerald-500/10 text-emerald-400',
    blue: 'bg-[color:var(--blue)]/12 text-[color:var(--blue)]',
    amber: 'bg-amber-500/10 text-amber-400',
  }[variant];
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em]', styles)}>
      {children}
    </span>
  );
}

// ─── About This Course ───────────────────────────────────────────────────────

function AboutSection({ body }: { body: string }) {
  const [expanded, setExpanded] = useState(false);
  const short = body.length > 220 ? body.slice(0, 220).trimEnd() + '…' : body;
  return (
    <section>
      <header className="mb-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Overview</p>
        <h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.025em] text-[color:var(--t1)]">About this course</h2>
      </header>
      <div className={cn(SURFACE, 'p-5 sm:p-6')}>
        <p className="text-[13.5px] leading-relaxed text-[color:var(--t2)]">
          {expanded ? body : short}
        </p>
        {body.length > 220 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[color:var(--blue)]/80 hover:text-[color:var(--blue)] transition-colors"
          >
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')} aria-hidden />
            {expanded ? 'Show less' : 'Show more'}
          </button>
        )}
      </div>
    </section>
  );
}

// ─── What You'll Learn ───────────────────────────────────────────────────────

function WhatYoullLearnSection({ bullets }: { bullets: string[] }) {
  if (!bullets.length) return null;
  return (
    <section>
      <header className="mb-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Outcomes</p>
        <h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.025em] text-[color:var(--t1)]">What you'll learn</h2>
      </header>
      <div className={cn(SURFACE, 'p-5 sm:p-6')}>
        <ul className="grid gap-3 sm:grid-cols-2">
          {bullets.map((line, i) => (
            <li key={i} className="flex items-start gap-3 text-[13px] leading-snug text-[color:var(--t2)]">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/12">
                <Check className="h-3 w-3 text-[color:var(--blue)]" strokeWidth={2.5} aria-hidden />
              </span>
              {line}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export function HatchCourseLandingPage({
  courseId,
  progress,
  sortedModules,
  assignedList,
  resumeModuleId,
  dueDate,
  managerNote,
  courseTag = 'Required course',
  moduleSteps = {},
}: HatchCourseLandingPageProps) {
  const router = useRouter();
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});

  const blurb = (progress.course_description ?? '').trim();
  const aboutBody =
    blurb ||
    'Work through structured modules with practice checkpoints. Your progress is saved as you go, and your manager can follow completion and time on course.';

  const pct = Math.round(progress.progress_percent ?? 0);
  const estMin = estimateMinutes(sortedModules);
  const started = hasStarted(progress, sortedModules);
  const firstIncomplete = sortedModules.find((m) => m.progress_status !== 'completed');
  const nextModuleId = resumeModuleId ?? firstIncomplete?.id ?? null;
  const bullets = learnBullets(sortedModules);
  const totalSteps = sortedModules.reduce((s, m) => s + (m.blocks_total ?? 0), 0);

  const primaryLabel = started ? 'Continue' : 'Get started';
  const learnHubMapHref = `/hatch/learn?course_id=${encodeURIComponent(courseId)}`;

  const onPrimary = () => {
    if (nextModuleId) { router.push(`/hatch/learn/modules/${nextModuleId}`); return; }
    router.push(learnHubMapHref);
  };

  const scrollToCurriculum = () => {
    document.getElementById('course-curriculum')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const checklist: { icon: ElementType; text: string }[] = useMemo(
    () => [
      { icon: Award, text: 'Certificate on completion' },
      { icon: Eye, text: 'Manager can view your progress' },
    ],
    [],
  );

  const lastUpdatedLabel = useMemo(() => {
    const times = sortedModules
      .map((m) => m.last_touched_at)
      .filter((t): t is string => Boolean(t))
      .map((t) => new Date(t).getTime())
      .filter((n) => !Number.isNaN(n));
    if (!times.length) return null;
    const d = new Date(Math.max(...times));
    return d.toLocaleDateString('en-US', { month: 'numeric', year: 'numeric' });
  }, [sortedModules]);

  function toggleModule(id: string, defaultOpen: boolean) {
    setOpenModules((prev) => ({ ...prev, [id]: id in prev ? !prev[id] : !defaultOpen }));
  }
  function isModuleOpen(id: string, defaultOpen: boolean) {
    return id in openModules ? openModules[id] : defaultOpen;
  }

  return (
    <div className="sn-dashboard-readable w-full space-y-8 pb-10">

      {/* ── 1. HERO CARD ─────────────────────────────────────────────────── */}
      <div
        className={cn(
          'relative overflow-hidden rounded-2xl border border-white/[0.09]',
          'bg-gradient-to-b from-[#252830] via-[#1b1d23] to-[#12141a]',
          'shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset,0_8px_32px_-8px_rgba(0,0,0,0.55),0_24px_64px_-16px_rgba(0,0,0,0.45)]',
        )}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
          aria-hidden
        />
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[color:var(--blue)]/[0.09] blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-72 w-72 rounded-full bg-[color:var(--blue)]/[0.05] blur-3xl" aria-hidden />

        <div className="relative px-6 py-9 sm:px-10 sm:py-11">
          <h1 className="max-w-[min(100%,40rem)] text-balance text-[clamp(1.9rem,4vw,2.6rem)] font-bold leading-[1.1] tracking-[-0.045em] text-white [text-shadow:0_1px_32px_rgba(0,0,0,0.35)]">
            {progress.course_title}
          </h1>

          <p
            className="mt-3 max-w-[min(100%,38rem)] text-[15px] leading-snug text-zinc-300/95 line-clamp-1 sm:text-[16px]"
            title={aboutBody}
          >
            {aboutBody}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2 sm:gap-2.5">
            {courseTag ? (
              <span className="inline-flex items-center rounded-full bg-[color:var(--blue)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-white shadow-[0_0_24px_-4px_rgba(59,130,246,0.45)]">
                {courseTag}
              </span>
            ) : null}
            {dueDate ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 text-[12px] font-semibold text-white/90 backdrop-blur-sm">
                <Clock className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
                Due {dueDate}
              </span>
            ) : null}
            {lastUpdatedLabel ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-[12px] text-zinc-400">
                <Calendar className="h-3.5 w-3.5 text-[color:var(--blue)]/80" aria-hidden />
                Updated {lastUpdatedLabel}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-[12px] text-zinc-400">
              <Globe className="h-3.5 w-3.5 text-[color:var(--blue)]/80" aria-hidden />
              English
            </span>
          </div>

          <div className="my-8 h-px w-full bg-gradient-to-r from-transparent via-white/[0.12] to-transparent" />

          <div className="flex flex-col gap-8 lg:flex-row lg:items-stretch lg:justify-between lg:gap-10">
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onPrimary}
                  className={cn(
                    'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-6 py-2.5 text-[14px] font-bold text-white transition-[transform,box-shadow,opacity] hover:opacity-95 active:scale-[0.99]',
                    LB_PRIMARY_CTA_SHADOW,
                  )}
                >
                  <PlayCircle className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
                  {primaryLabel}
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-90" aria-hidden />
                </button>
                {started && (
                  <button
                    type="button"
                    onClick={scrollToCurriculum}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.07] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:border-white/25 hover:bg-white/[0.11]"
                  >
                    Get started
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => router.push(learnHubMapHref)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/12 bg-transparent px-4 py-2.5 text-[13px] font-semibold text-zinc-300 transition-colors hover:border-white/20 hover:bg-white/[0.05] hover:text-white"
                >
                  <Map className="h-3.5 w-3.5 shrink-0 text-[color:var(--blue)]" strokeWidth={1.8} aria-hidden />
                  Preview course map
                </button>
              </div>
            </div>

            <div className="shrink-0 rounded-xl border border-white/[0.08] bg-black/25 p-4 sm:min-w-[220px] lg:border-l lg:border-white/[0.08] lg:bg-white/[0.03]">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-500">This course includes</p>
              <ul className="space-y-2.5">
                {checklist.map((row, i) => {
                  const RowIcon = row.icon;
                  return (
                    <li key={i} className="flex items-start gap-2.5 text-[13px] leading-snug text-zinc-300">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[color:var(--blue)]/15 text-[color:var(--blue)]">
                        <RowIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
                      </span>
                      <span>{row.text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {started && pct > 0 && (
            <>
              <div className="my-8 h-px w-full bg-gradient-to-r from-transparent via-white/[0.12] to-transparent" />
              <div className="rounded-xl border border-white/[0.07] bg-black/30 p-4 sm:p-5">
                <div className="mb-2 flex items-center justify-between gap-3 text-[12px]">
                  <span className="font-semibold tracking-wide text-zinc-300">Your progress</span>
                  <span className="font-mono text-[13px] tabular-nums font-semibold text-[color:var(--blue)]">{pct}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.08] ring-1 ring-inset ring-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[color:var(--blue)] to-sky-400 transition-[width] duration-700"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {firstIncomplete ? (
                  <p className="mt-2.5 text-[12.5px] leading-snug text-zinc-400">
                    Next: <span className="font-medium text-zinc-200">{firstIncomplete.title}</span>
                  </p>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Path pill */}
      {assignedList.length > 1 && (
        <AssignedCoursesPathPill courses={assignedList} currentCourseId={courseId} />
      )}

      {/* ── 2. ABOUT THIS COURSE ─────────────────────────────────────────── */}
      <AboutSection body={aboutBody} />

      {/* ── 3. WHAT YOU'LL LEARN ─────────────────────────────────────────── */}
      <WhatYoullLearnSection bullets={bullets} />

      {/* ── 4. CURRICULUM ────────────────────────────────────────────────── */}
      <section id="course-curriculum">
        <header className="mb-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Syllabus</p>
          <h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.025em] text-[color:var(--t1)]">Course curriculum</h2>
          <p className="mt-0.5 text-[12px] tabular-nums text-[color:var(--t3)]">
            {sortedModules.length} modules · {totalSteps} steps · {fmtMin(estMin)}
          </p>
        </header>
        <div className={cn(SURFACE, 'overflow-hidden p-0')}>
          <div className="divide-y divide-[color:var(--line2)]">
            {sortedModules.length ? (
              sortedModules.map((m, idx) => {
                const isCompleted = m.progress_status === 'completed';
                const isActive =
                  m.progress_status === 'in_progress' ||
                  (!isCompleted && m.id === firstIncomplete?.id);
                const steps = moduleSteps[m.id] ?? [];
                const defaultOpen = isCompleted || isActive || idx === 0;
                const open = isModuleOpen(m.id, defaultOpen);

                return (
                  <div key={m.id}>
                    <button
                      type="button"
                      onClick={() => toggleModule(m.id, defaultOpen)}
                      className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[color:var(--s2)]/50"
                    >
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold',
                          isCompleted
                            ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-400'
                            : isActive
                              ? 'border-[color:var(--blue)]/45 bg-[color:var(--blue)]/12 text-[color:var(--blue)]'
                              : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t3)]',
                        )}
                      >
                        {isCompleted ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : idx + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className={cn('text-[13.5px] font-semibold', isCompleted ? 'text-[color:var(--t2)]' : 'text-[color:var(--t1)]')}>
                            {m.title}
                          </p>
                          {isCompleted && <ModPill variant="green">Completed</ModPill>}
                          {m.has_milestone_call && <ModPill variant="blue">Call</ModPill>}
                          {m.has_assessment_quiz && <ModPill variant="amber">Quiz</ModPill>}
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[color:var(--t3)]">
                          {m.blocks_total ?? 0} steps
                          {m.has_milestone_call ? ' · call' : ''}
                          {m.has_assessment_quiz ? ' · quiz' : ''}
                        </p>
                      </div>

                      <ChevronDown
                        className={cn('h-4 w-4 shrink-0 text-[color:var(--t3)] transition-transform duration-200', open && 'rotate-180')}
                        aria-hidden
                      />
                    </button>

                    {open && (
                      <div className="border-t border-[color:var(--line2)] bg-[color:var(--s2)]/25">
                        {(m.description ?? '').trim() && (
                          <p className="px-5 py-3 pl-[4.5rem] text-[13px] leading-relaxed text-[color:var(--t2)]">
                            {m.description}
                          </p>
                        )}
                        {steps.length > 0 ? (
                          <ul className="divide-y divide-[color:var(--line2)]">
                            {steps.map((step) => (
                              <li key={step.id} className="flex items-center gap-3.5 px-5 py-2.5 transition-colors hover:bg-[color:var(--s2)]/40">
                                <span className="w-7 shrink-0" />
                                <Checkbox checked={step.completed} />
                                <span className="flex-1 text-[12.5px] text-[color:var(--t2)]">{step.title}</span>
                                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[color:var(--t3)]">
                                  {step.duration_min} min
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="px-5 py-3 pl-[4.5rem] text-[12px] text-[color:var(--t3)]">
                            Content will appear here when you open the module.
                          </p>
                        )}
                        <div className="border-t border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-5 py-2.5">
                          <button
                            type="button"
                            onClick={() => router.push(`/hatch/learn/modules/${m.id}`)}
                            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[color:var(--blue)] transition-colors hover:opacity-90"
                          >
                            {isCompleted ? 'Review module' : isActive ? 'Continue module' : 'Open module'}
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="px-5 py-10 text-center text-[13px] text-[color:var(--t3)]">No modules published yet.</p>
            )}
          </div>
        </div>
      </section>

      {/* ── 5. MANAGER NOTE ──────────────────────────────────────────────── */}
      {managerNote && <HatchCourseManagerNote manager={managerNote} />}

    </div>
  );
}