'use client';

import dynamic from 'next/dynamic';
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
import { IntelligenceFeed } from '@/components/dashboard/IntelligenceFeed';
import { IntegrationsOverview } from '@/components/dashboard/IntegrationsOverview';
import { LeaderboardOverview } from '@/components/dashboard/LeaderboardOverview';
import { SessionsOverview } from '@/components/dashboard/SessionsOverview';
import { MetricStrip } from '@/components/dashboard/MetricStrip';
import { PathCards } from '@/components/dashboard/PathCards';
import { SkillMatrixBarCell } from '@/components/dashboard/SkillMatrixBarCell';
import { TeamAnalysis } from '@/components/dashboard/TeamAnalysis';
import { buildCommandCenterResponse } from '@/features/hatch-admin/lib/commandCenterBuilder';
import type { CommandCenterResponse, RepDetail, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import type { UserRole } from '@/store/authStore';
import { useAuthStore } from '@/store/authStore';

const CommandCenterActivityCharts = dynamic(
  () =>
    import('@/components/dashboard/CommandCenterActivityCharts').then((mod) => ({
      default: mod.CommandCenterActivityCharts,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-busy aria-label="Loading charts">
        {[0, 1].map((i) => (
          <div key={i} className="h-[220px] animate-pulse rounded-2xl border border-border bg-muted/50" />
        ))}
      </div>
    ),
  },
);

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
   * `enterprise`: Phosphor metric strip under greeting, invite CTA inside empty radar, no duplicate KPI row.
   * `legacy`: original inline four KPI tiles.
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
  const [selectedRep, setSelectedRep] = useState<RepDetail | null>(null);

  const simHigh = cc.metrics.sim_mastery_pct > 80;
  const activeDelta = cc.metrics.active_reps_delta;
  const isEnterprise = layoutVariant === 'enterprise';
  const ts = dashboard.team_stats;
  const softCommandPanel = cn(
    HATCH_COMMAND_LIGHT_PANEL_CLASS,
    isEnterprise && 'border-border bg-card shadow-sm ring-0 dark:border-border',
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-page)]">
      <header className="border-b border-border/70 bg-[var(--bg-page)] px-8 pb-6 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary">{programRoleEyebrow(role)}</p>
            <h1 className="mt-1 truncate text-xl font-semibold tracking-tight text-foreground">
              {greeting}, {displayFirstName}
            </h1>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {dashboard.organization_name}
              {industryLine ? (
                <>
                  <span className="text-muted-foreground/80"> · </span>
                  <span>{industryLine}</span>
                </>
              ) : null}
            </p>
            <p className={cn('mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground', isEnterprise && 'line-clamp-2')}>
              Onboarding velocity, completion, and readiness in one surface—tighten modules so each cohort finishes
              the path you designed.
            </p>
            <div className="mt-4 flex items-center gap-1 rounded-[var(--r-md)] border border-border bg-muted p-0.5 sm:hidden">
              {RANGE_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onRangeDaysChange(d)}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-all duration-200',
                    rangeDays === d
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-background hover:text-foreground',
                  )}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>
          <div className="hidden shrink-0 items-center gap-1 rounded-[var(--r-md)] border border-border bg-muted p-0.5 sm:flex">
            {RANGE_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onRangeDaysChange(d)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-all duration-200',
                  rangeDays === d
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-background hover:text-foreground',
                )}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
      </header>

      {isEnterprise ? (
        <div className="shrink-0 px-8 pb-3">
          <MetricStrip
            enrolled={ts.total_enrolled}
            enrolledDelta={cc.metrics.active_reps_delta}
            avgProgressPct={ts.avg_progress_percent}
            sessionsThisWeek={cc.sessions_this_week}
            graduated={ts.graduated}
            loading={false}
            variant="flush"
          />
        </div>
      ) : null}

      {setupBanner ? <div className="shrink-0 px-8 pb-4">{setupBanner}</div> : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scroll-smooth no-scrollbar bg-[var(--bg-page)]">
        <div className="mx-auto w-full max-w-[1400px] space-y-5 bg-transparent px-8 py-6">
          {!isEnterprise ? (
            <AdminCoachingBrief
              coaching_brief={cc.coaching_brief}
              cohort_course_progress_pct={cc.metrics.sim_mastery_pct}
              sessions_this_week={cc.sessions_this_week}
              published_modules={cc.metrics.active_modules}
              signals={cc.signals}
            />
          ) : null}

          {isEnterprise ? (
            <PathCards />
          ) : (
            <QuickCourseCreate company_dna_ready={cc.company_dna_ready} panelClassName={softCommandPanel} />
          )}

          {!isEnterprise ? (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className={cn(HATCH_COMMAND_KPI_TILE_CLASS, 'border-l-[3px] border-l-emerald-400/65')}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-600 dark:text-zinc-400">
                In training courses
              </p>
              <div className="mt-1 flex items-end gap-2">
                {activeDelta != null && activeDelta > 0 ? (
                  <span className="mb-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">+{activeDelta}</span>
                ) : null}
                <p className="text-3xl font-bold tabular-nums tracking-tight text-zinc-950 dark:text-white dark:drop-shadow-sm">
                  {cc.metrics.active_reps}
                </p>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">Active learners in assigned paths</p>
            </div>
            <div className={cn(HATCH_COMMAND_KPI_TILE_CLASS, 'border-l-[3px] border-l-sky-400/65')}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-600 dark:text-zinc-400">
                Time to first sim
              </p>
              <div className="mt-1 flex items-end gap-2">
                <p className="text-3xl font-bold tabular-nums tracking-tight text-zinc-950 dark:text-white dark:drop-shadow-sm">
                  {cc.metrics.avg_days_to_ready}
                </p>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">
                Average days to first scored simulation
              </p>
            </div>
            <div className={cn(HATCH_COMMAND_KPI_TILE_CLASS, 'border-l-[3px] border-l-violet-400/60')}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-600 dark:text-zinc-400">
                Course completion
              </p>
              <div className="mt-1 flex items-end gap-2">
                {simHigh ? (
                  <span className="mb-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">Strong</span>
                ) : null}
                <p className="text-3xl font-bold tabular-nums tracking-tight text-zinc-950 dark:text-white dark:drop-shadow-sm">
                  {cc.metrics.sim_mastery_pct}%
                </p>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">Cohort progress across modules</p>
            </div>
            <div className={cn(HATCH_COMMAND_KPI_TILE_CLASS, 'border-l-[3px] border-l-rose-400/60')}>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-600 dark:text-zinc-400">
                Published modules
              </p>
              <div className="mt-1 flex items-end gap-2">
                <p className="text-3xl font-bold tabular-nums tracking-tight text-zinc-950 dark:text-white dark:drop-shadow-sm">
                  {cc.metrics.active_modules}
                </p>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">Live in your program</p>
            </div>
          </section>
          ) : null}

          {isEnterprise ? (
            <div className="space-y-4">
              <CommandCenterActivityCharts
                completion={teamAnalytics?.completion_over_time ?? []}
                velocity={cc.velocity_trend}
              />
              <IntelligenceFeed
                hasCompanyDna={cc.company_dna_ready}
                enrolledCount={ts.total_enrolled}
                setupComplete={dashboard.setup_completed}
              />
              <div className="space-y-4" aria-label="Program areas">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-stretch">
                  <LeaderboardOverview
                    totalEnrolled={ts.total_enrolled}
                    avgProgressPercent={ts.avg_progress_percent}
                    graduated={ts.graduated}
                    topSkills={cc.skill_matrix}
                    radarFallback={cc.skill_radar_reps}
                  />
                  <SessionsOverview
                    sessionsThisWeek={cc.sessions_this_week}
                    totalEnrolled={ts.total_enrolled}
                    inProgress={ts.in_progress}
                    pulsePreview={cc.live_pulse}
                  />
                </div>
                <IntegrationsOverview />
              </div>
            </div>
          ) : (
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
                      className="h-2 w-2 rounded-full bg-nestAccent shadow-[0_0_10px_rgba(45,212,191,0.45)]"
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
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-nestAccent shadow-[0_0_8px_rgba(45,212,191,0.5)]" />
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
                                <strong className="text-zinc-200">AI Simulation</strong> completed · {ev.time}
                              </p>
                              <div className="mt-2 rounded-xl border border-white/[0.07] bg-zinc-900/50 p-3 text-[11px] shadow-inner">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold uppercase text-zinc-200">{ev.rep_name}</span>
                                  <span className="font-bold text-emerald-400">{ev.score}</span>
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
                              <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.45)]" aria-hidden />
                              {!isLast ? <span className="w-px flex-1 bg-gradient-to-b from-emerald-500/30 via-emerald-500/10 to-transparent" /> : null}
                            </div>
                            <div className="min-w-0 flex-1 pb-6">
                              <p className="text-[11px] text-zinc-400">
                                <strong className="text-zinc-200">{ev.name}</strong> certified · {ev.time}
                              </p>
                              <div className="mt-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-[11px]">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-emerald-400">Certified</span>
                                  <span className="text-emerald-300/90">{ev.track}</span>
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
          )}

          <TeamSkillRadar
            skill_radar_reps={cc.skill_radar_reps}
            team_focus_area={cc.team_focus_area}
            inviteEmptyState={isEnterprise}
            flushSurface={isEnterprise}
          />

          {isEnterprise && cc.rep_details.length > 0 ? (
            <div className="pt-1">
              <TeamAnalysis reps={cc.rep_details} variant="flush" />
            </div>
          ) : null}

          <section className={cn(softCommandPanel, 'p-8')}>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Skill coverage</p>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground">Organization skill matrix</h2>
                <p className="mt-1 text-sm text-muted-foreground">Scores from simulations by competency</p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-amber-500/80" />
                  Gap
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-indigo-500/80" />
                  Developing
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm bg-primary/90" />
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
                <div className="flex justify-center">
                  <Link
                    href="/hatch/admin/invite"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-primary/30 bg-primary/10 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/15"
                  >
                    Invite reps
                  </Link>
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

        </div>
      </div>

      <RepDetailDrawer rep={selectedRep} onClose={() => setSelectedRep(null)} />
    </div>
  );
}
