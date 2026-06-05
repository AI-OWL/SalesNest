'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import {
  HATCH_COMMAND_KPI_TILE_CLASS,
  HATCH_COMMAND_LIGHT_PANEL_CLASS,
} from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import { AdminCoachingBrief } from '@/features/hatch-admin/components/AdminCoachingBrief';
import { OnboardingVelocityChart } from '@/features/hatch-admin/components/OnboardingVelocityChart';
import { QuickCourseCreate } from '@/features/hatch-admin/components/QuickCourseCreate';
import { RepDetailDrawer } from '@/features/hatch-admin/components/RepDetailDrawer';
import { TeamSkillRadar } from '@/features/hatch-admin/components/TeamSkillRadar';
import { WorkspaceDashboard } from '@/components/workspace/WorkspaceDashboard';
import { SkillMatrixBarCell } from '@/components/dashboard/SkillMatrixBarCell';
import { buildCommandCenterResponse } from '@/features/hatch-admin/lib/commandCenterBuilder';
import type { CommandCenterResponse, RepDetail, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import type { UserRole } from '@/store/authStore';
import { useAuthStore } from '@/store/authStore';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { workspaceEmptyStateCopy } from '@/lib/workspace/workspaceOnboardingCta';

function programRoleEyebrow(role: UserRole): string {
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  if (role === 'manager') return 'Manager';
  return 'Rep';
}

const SKILL_MATRIX_COLS = [
  { key: 'pitch' as const, label: 'Pitch flow' },
  { key: 'objections' as const, label: 'Objections' },
  { key: 'technical' as const, label: 'Technical' },
  { key: 'closing' as const, label: 'Closing' },
];

export type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';

export type HatchManagerCommandCenterProps = {
  dashboard: EnhancedDashboardData;
  displayFirstName: string;
  industryLine?: string | null;
  rangeDays: number;
  onRangeDaysChange: (days: number) => void;
  teamAnalytics: TeamAnalyticsLite;
  /** Hatch admin progress — merged into skill matrix / radar when heatmap has no row yet */
  enrolledProgressReps?: HatchRepProgressRow[];
  /**
   * `enterprise`: metric strip under greeting (both scroll with the main column); invite CTA inside empty radar.
   * `legacy`: greeting + original inline four KPI tiles.
   */
  layoutVariant?: 'legacy' | 'enterprise';
  /** Owner setup checklist — rendered under greeting (enterprise) so it sits above the overview body. */
  setupBanner?: ReactNode;
};

function WeeklyInsightText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p className="text-[11px] leading-relaxed text-muted-foreground">
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          const inner = part.slice(2, -2);
          return (
            <strong key={i} className="font-semibold text-foreground">
              {inner}
            </strong>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

const RANGE_OPTIONS = [7, 30, 90] as const;

export function HatchManagerCommandCenter({
  dashboard,
  displayFirstName,
  industryLine,
  rangeDays,
  onRangeDaysChange,
  teamAnalytics,
  enrolledProgressReps = [],
  layoutVariant = 'legacy',
  setupBanner,
}: HatchManagerCommandCenterProps) {
  const { role } = useAuthStore();
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const cc = useMemo(
    () => buildCommandCenterResponse(dashboard, teamAnalytics, enrolledProgressReps),
    [dashboard, teamAnalytics, enrolledProgressReps],
  );
  const { phase: onboardingPhase, onboardingReady } = useWorkspaceOnboardingPhase({
    totalEnrolled: dashboard.team_stats?.total_enrolled,
    moduleCount: dashboard.course_summary?.module_count,
    hasRepAnalyticsData:
      (cc.skill_radar_reps?.length ?? 0) > 0 ||
      (cc.skill_matrix?.length ?? 0) > 0 ||
      (teamAnalytics?.heatmap?.length ?? 0) > 0,
  });
  const skillMatrixEmptyCopy =
    onboardingReady && onboardingPhase
      ? workspaceEmptyStateCopy(onboardingPhase)
      : { title: '', description: 'Invite reps and assign courses to populate skill scores.' };
  const [selectedRep, setSelectedRep] = useState<RepDetail | null>(null);

  const simHigh = cc.metrics.sim_mastery_pct > 80;
  const activeDelta = cc.metrics.active_reps_delta;
  const isEnterprise = layoutVariant === 'enterprise';
  const softCommandPanel = HATCH_COMMAND_LIGHT_PANEL_CLASS;

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        isEnterprise ? 'overflow-hidden bg-[var(--bg)]' : 'bg-[var(--bg-page)]',
      )}
    >
      {isEnterprise ? (
        <>
          <WorkspaceDashboard
            dashboard={dashboard}
            displayFirstName={displayFirstName}
            industryLine={industryLine}
            rangeDays={rangeDays}
            onRangeDaysChange={onRangeDaysChange}
            cc={cc}
            teamAnalytics={teamAnalytics}
            compactToLog
          />
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scroll-smooth no-scrollbar bg-[var(--bg-page)]">
          <div className="mx-auto w-full max-w-[1400px] space-y-8 bg-transparent px-6 py-8 sm:px-8">
          {!isEnterprise ? (
            <header className="bg-[var(--bg-page)] pb-2 pt-1">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[color:var(--blue)]">
                    {programRoleEyebrow(role)}
                  </p>
                  <h1 className="mt-1.5 truncate text-2xl font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-[1.65rem] sm:leading-snug">
                    {greeting}, {displayFirstName}
                  </h1>
                  <p className="mt-2 truncate text-sm text-[color:var(--t2)] sm:text-[15px]">
                    {dashboard.organization_name}
                    {industryLine ? (
                      <>
                        <span className="text-[color:var(--t3)]"> · </span>
                        <span>{industryLine}</span>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[color:var(--t3)] sm:text-[15px] sm:leading-[1.55] sm:text-[color:var(--t2)]">
                    Onboarding velocity, completion, and readiness in one surface—tighten modules so each cohort finishes
                    the path you designed.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2 sm:hidden">
                    <div className="flex min-w-0 flex-1 items-center gap-1 rounded-[var(--r-md)] border border-[color:var(--line)] bg-[color:var(--s1)] p-0.5">
                      {RANGE_OPTIONS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => onRangeDaysChange(d)}
                          className={cn(
                            'rounded-full px-3.5 py-2 text-xs font-semibold uppercase tracking-wide transition-colors duration-200',
                            rangeDays === d
                              ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                              : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                          )}
                        >
                          {d}d
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="hidden shrink-0 items-center gap-2 sm:flex">
                  <div className="flex items-center gap-1 rounded-[var(--r-md)] border border-[color:var(--line)] bg-[color:var(--s1)] p-0.5">
                    {RANGE_OPTIONS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onRangeDaysChange(d)}
                        className={cn(
                          'rounded-full px-3.5 py-2 text-xs font-semibold uppercase tracking-wide transition-colors duration-200',
                          rangeDays === d
                            ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                            : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </header>
          ) : null}

          {setupBanner && !isEnterprise ? <div>{setupBanner}</div> : null}

          {!isEnterprise ? (
            <AdminCoachingBrief
              coaching_brief={cc.coaching_brief}
              cohort_course_progress_pct={cc.metrics.sim_mastery_pct}
              sessions_this_week={cc.sessions_this_week}
              published_modules={cc.metrics.active_modules}
              signals={cc.signals}
            />
          ) : null}

          {!isEnterprise ? (
            <QuickCourseCreate company_dna_ready={cc.company_dna_ready} panelClassName={softCommandPanel} />
          ) : null}

          {!isEnterprise ? (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className={cn(HATCH_COMMAND_KPI_TILE_CLASS, 'border-l-[3px] border-l-[color:var(--blue)]/65')}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--t2)]">
                In training courses
              </p>
              <div className="mt-1 flex items-end gap-2">
                {activeDelta != null && activeDelta > 0 ? (
                  <span className="mb-1 text-xs font-bold text-[color:var(--blue)]">+{activeDelta}</span>
                ) : null}
                <p className="text-3xl font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                  {cc.metrics.active_reps}
                </p>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[color:var(--t1)]">Active learners in assigned paths</p>
            </div>
            <div className={cn(HATCH_COMMAND_KPI_TILE_CLASS, 'border-l-[3px] border-l-sky-400/65')}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--t2)]">
                Time to first sim
              </p>
              <div className="mt-1 flex items-end gap-2">
                <p className="text-3xl font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                  {cc.metrics.avg_days_to_ready}
                </p>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[color:var(--t1)]">
                Average days to first scored simulation
              </p>
            </div>
            <div className={cn(HATCH_COMMAND_KPI_TILE_CLASS, 'border-l-[3px] border-l-violet-400/60')}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--t2)]">
                Course completion
              </p>
              <div className="mt-1 flex items-end gap-2">
                {simHigh ? (
                  <span className="mb-1 text-xs font-bold text-[color:var(--blue)]">Strong</span>
                ) : null}
                <p className="text-3xl font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                  {cc.metrics.sim_mastery_pct}%
                </p>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[color:var(--t1)]">Cohort progress across modules</p>
            </div>
            <div className={cn(HATCH_COMMAND_KPI_TILE_CLASS, 'border-l-[3px] border-l-rose-400/60')}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--t2)]">
                Published modules
              </p>
              <div className="mt-1 flex items-end gap-2">
                <p className="text-3xl font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                  {cc.metrics.active_modules}
                </p>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[color:var(--t1)]">Live in your program</p>
            </div>
          </section>
          ) : null}

          {!isEnterprise ? (
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
              <div
                className={cn(
                  softCommandPanel,
                  'flex min-h-0 flex-col lg:h-full lg:min-h-[420px]',
                )}
              >
                <div className="mb-5 flex shrink-0 items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold tracking-tight text-zinc-50">Onboarding velocity</h2>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                      Days to first pitch simulation by period — hover the chart for cohort context
                    </p>
                  </div>
                  <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-black/25 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    <span
                      className="h-2 w-2 rounded-full bg-nestAccent shadow-[0_0_10px_rgba(79,142,247,0.45)]"
                      aria-hidden
                    />
                    Over time
                  </div>
                </div>
                <div className="min-h-[248px] flex-1">
                  <OnboardingVelocityChart points={cc.velocity_trend} />
                </div>
              </div>

              <div
                className={cn(
                  softCommandPanel,
                  'flex min-h-0 flex-col lg:h-full lg:min-h-[420px]',
                )}
              >
                <div className="mb-5 flex shrink-0 items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold tracking-tight text-zinc-50">Live pulse</h2>
                    <p className="mt-1 text-xs text-zinc-500">Training modules and simulations</p>
                  </div>
                  <div className="flex items-center gap-2 rounded-full border border-nestAccent/25 bg-nestAccent/10 px-2.5 py-1 text-[10px] font-bold text-nestAccent">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-nestAccent opacity-50" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-nestAccent shadow-[0_0_8px_rgba(79,142,247,0.5)]" />
                    </span>
                    Live
                  </div>
                </div>
                <div className="mb-4 shrink-0 rounded-xl border border-nestAccent/25 bg-gradient-to-br from-nestAccent/[0.12] via-nestAccent/[0.04] to-transparent p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-nestAccent">Weekly insight</p>
                  <WeeklyInsightText text={cc.weekly_insight} />
                </div>
                <div className="min-h-0 flex-1 space-y-0 overflow-y-auto pr-0.5">
                  {cc.live_pulse.length === 0 ? (
                    <p className="text-xs text-zinc-500">Activity will stream here as learners move through the program.</p>
                  ) : (
                    cc.live_pulse.map((ev, idx) => {
                      const isLast = idx === cc.live_pulse.length - 1;
                      if (ev.type === 'simulation_completed') {
                        return (
                          <div
                            key={`${ev.type}-${idx}`}
                            className="flex gap-3 transition-colors duration-150"
                          >
                            <div className="flex flex-col items-center gap-1">
                              <span
                                className="h-2 w-2 rounded-full bg-nestAccent ring-2 ring-nestAccent/50"
                                aria-hidden
                              />
                              {!isLast ? <span className="w-px flex-1 bg-gradient-to-b from-white/20 via-white/10 to-transparent" /> : null}
                            </div>
                            <div className="min-w-0 flex-1 pb-6">
                              <p className="text-[11px] text-zinc-400">
                                <strong className="text-zinc-200">Hatch Simulation</strong> completed · {ev.time}
                              </p>
                              <div className="mt-2 rounded-xl border border-white/[0.07] bg-zinc-900/50 p-3 text-[11px] shadow-inner">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold uppercase text-zinc-200">{ev.rep_name}</span>
                                  <span className="font-bold text-[color:var(--blue)]">{ev.score}</span>
                                </div>
                                <p className="mt-1 italic text-zinc-500">&ldquo;{ev.quote}&rdquo;</p>
                              </div>
                            </div>
                          </div>
                        );
                      }
                      if (ev.type === 'rep_certified') {
                        return (
                          <div key={`${ev.type}-${idx}`} className="flex gap-3">
                            <div className="flex flex-col items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-[color:var(--blue)] shadow-[0_0_8px_color-mix(in_oklab,var(--blue)_45%,transparent)]" aria-hidden />
                              {!isLast ? <span className="w-px flex-1 bg-gradient-to-b from-[color:var(--blue)]/30 via-[color:var(--blue)]/10 to-transparent" /> : null}
                            </div>
                            <div className="min-w-0 flex-1 pb-6">
                              <p className="text-[11px] text-zinc-400">
                                <strong className="text-zinc-200">{ev.name}</strong> certified · {ev.time}
                              </p>
                              <div className="mt-2 rounded-xl border border-[color:var(--blue)]/20 bg-[color:var(--blue)]/[0.06] p-3 text-[11px]">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-[color:var(--blue)]">Certified</span>
                                  <span className="text-[color:var(--blue)]/90">{ev.track}</span>
                                </div>
                                <p className="mt-1 text-zinc-500">{ev.note}</p>
                              </div>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={`${ev.type}-${idx}`}
                          className="flex gap-3 opacity-55 transition-colors duration-150"
                        >
                          <div className="flex flex-col items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-zinc-700" aria-hidden />
                            {!isLast ? <span className="w-px flex-1 bg-gradient-to-b from-zinc-600/40 to-transparent" /> : null}
                          </div>
                          <div className="min-w-0 flex-1 pb-6">
                            <p className="text-[11px] text-zinc-400">
                              <strong className="text-zinc-200">Training module</strong> generated · {ev.time}
                            </p>
                            <p className="mt-2 text-[11px] text-zinc-300">{ev.course_name}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </section>
          ) : null}

          {!isEnterprise ? (
          <TeamSkillRadar
            skill_radar_reps={cc.skill_radar_reps}
            team_focus_area={cc.team_focus_area}
            onboardingEmptyPhase={onboardingReady ? onboardingPhase ?? undefined : undefined}
            onboardingEmptyLoading={!onboardingReady}
            flushSurface={false}
          />
          ) : null}

          {!isEnterprise ? (
          <section className={cn(softCommandPanel, 'p-8')}>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4F8EF7]">Skill coverage</p>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground">Organization skill matrix</h2>
                <p className="mt-1 text-sm text-muted-foreground">Scores from simulations by competency</p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-[#FF9F0A]" />
                  Gap
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-indigo-500/80" />
                  Developing
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-[color:var(--blue)]" />
                  Mastery
                </div>
              </div>
            </div>
            <div
              className="mb-1 grid border-b border-border pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground"
              style={{ gridTemplateColumns: '1.4fr 1fr 1fr 1fr 1fr' }}
            >
              <span className="text-left">Rep Name</span>
              <span className="text-center">Pitch Flow</span>
              <span className="text-center">Objections</span>
              <span className="text-center">Technical</span>
              <span className="text-center">Closing</span>
            </div>
            {cc.skill_matrix.length === 0 ? (
              <div className="space-y-4 py-4">
                <p className="text-center text-sm text-muted-foreground">
                  Skill scores will populate as reps complete simulations. Below is a preview of how bars appear.
                </p>
                <div className="space-y-1 opacity-70">
                  {[0, 1].map((ghostIdx) => (
                    <div
                      key={ghostIdx}
                      className="grid w-full items-center gap-2 rounded-xl py-2.5"
                      style={{ gridTemplateColumns: '1.4fr 1fr 1fr 1fr 1fr' }}
                    >
                      <div className="flex min-w-0 items-center gap-2 px-1">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-[10px] font-bold text-muted-foreground">
                          —
                        </div>
                        <span className="truncate text-sm text-muted-foreground">Awaiting data</span>
                      </div>
                      {SKILL_MATRIX_COLS.map((col) => (
                        <SkillMatrixBarCell
                          key={`${ghostIdx}-${col.key}`}
                          score={0}
                          repName="Your team"
                          category={col.label}
                        />
                      ))}
                    </div>
                  ))}
                </div>
                <div className="flex flex-col items-center justify-center gap-3 text-center">
                  <p className="max-w-sm text-sm text-muted-foreground">
                    {skillMatrixEmptyCopy.description}
                  </p>
                  <WorkspaceOnboardingEmptyActions
                    phase={onboardingPhase}
                    loading={!onboardingReady}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                {cc.skill_matrix.map((row, rowIdx) => (
                  <button
                    key={row.name}
                    type="button"
                    onClick={() => setSelectedRep(cc.rep_details[rowIdx] ?? null)}
                    className="grid w-full cursor-pointer items-center gap-2 rounded-xl py-2.5 text-left transition-colors duration-150 hover:bg-muted/50"
                    style={{ gridTemplateColumns: '1.4fr 1fr 1fr 1fr 1fr' }}
                  >
                    <div className="flex min-w-0 items-center gap-2 px-1">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary ring-1 ring-primary/20">
                        {row.initials}
                      </div>
                      <span className="truncate text-sm text-foreground">{row.name}</span>
                    </div>
                    {SKILL_MATRIX_COLS.map((col) => (
                      <SkillMatrixBarCell
                        key={col.key}
                        score={row.scores[col.key]}
                        repName={row.name}
                        category={col.label}
                      />
                    ))}
                  </button>
                ))}
              </div>
            )}
          </section>
          ) : null}
        </div>
      </div>
      )}

      <RepDetailDrawer rep={selectedRep} onClose={() => setSelectedRep(null)} />
    </div>
  );
}
