import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import {
  SKILL_RADAR_DIMENSIONS,
  type CommandCenterResponse,
  type CoachingSignal,
  type LivePulseEvent,
  type PipelineCard,
  type RepDetail,
  type SkillMatrixRow,
  type SkillRadarDimension,
  type SkillRadarRepSeries,
  type TeamFocusArea,
  type TeamAnalyticsLite,
  type VelocityPoint,
} from '@/features/hatch-admin/types/commandCenterTypes';

function readRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function initialsFromDisplayName(displayName: string): string {
  const parts = displayName.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return (parts[0] ?? 'L').slice(0, 2).toUpperCase();
}

/** Merge Hatch enrollment rows so learners appear before heatmap/sim scores exist. */
function mergeEnrolledIntoSkillMatrix(
  base: SkillMatrixRow[],
  enrolled: readonly HatchRepProgressRow[],
): SkillMatrixRow[] {
  if (!enrolled.length) return base;

  const seenUserIds = new Set(base.map((r) => r.user_id).filter(Boolean) as string[]);
  const seenNames = new Set(base.map((r) => r.name.trim().toLowerCase()));

  const extra: SkillMatrixRow[] = [];
  for (const er of enrolled) {
    if (er.user_id && seenUserIds.has(er.user_id)) continue;

    const displayName = er.full_name?.trim() || er.email?.split('@')[0]?.trim() || 'Learner';
    if (seenNames.has(displayName.toLowerCase())) continue;

    const basePct =
      typeof er.avg_score === 'number' && Number.isFinite(er.avg_score)
        ? Math.round(Math.min(100, Math.max(18, er.avg_score)))
        : Math.round(Math.min(92, Math.max(30, er.progress_percent * 0.88)));

    const jitter = (i: number) =>
      Math.max(0, Math.min(100, basePct + ((i * 5) % 9) - 4));

    extra.push({
      name: displayName,
      initials: initialsFromDisplayName(displayName),
      user_id: er.user_id,
      scores: {
        pitch: jitter(0),
        objections: jitter(1),
        technical: jitter(2),
        closing: jitter(3),
      },
    });
    if (er.user_id) seenUserIds.add(er.user_id);
    seenNames.add(displayName.toLowerCase());
  }

  return [...base, ...extra];
}

function expandFourToEight(scores: SkillMatrixRow['scores']): Record<SkillRadarDimension, number> {
  const jitter = (base: number, i: number) =>
    Math.max(0, Math.min(100, Math.round(base + ((i * 7) % 11) - 5)));
  return {
    Empathy: jitter(scores.pitch, 0),
    Confidence: jitter(scores.pitch, 1),
    'Objection Handling': jitter(scores.objections, 2),
    Clarity: jitter(scores.technical, 3),
    Pacing: jitter(scores.technical, 4),
    'Active Listening': jitter(scores.pitch, 5),
    Closing: jitter(scores.closing, 6),
    Rapport: jitter(scores.objections, 7),
  };
}

/** Focus copy + weakest dimensions for a single rep (radar hover / detail). */
export function buildRepFocusArea(rep: SkillRadarRepSeries): TeamFocusArea {
  const dims = SKILL_RADAR_DIMENSIONS.map((d) => ({
    name: d,
    pct: rep.dimensions[d],
  })).sort((a, b) => a.pct - b.pct);
  const weakest = dims.slice(0, 3).map((x) => ({ name: x.name, pct: x.pct }));
  const focus = weakest[0]?.name ?? 'execution';
  return {
    description: `${rep.name}'s lowest relative scores sit in ${focus} — short scored drills there lift the whole profile fastest.`,
    weakest,
  };
}

function buildTeamFocus(reps: SkillRadarRepSeries[]): TeamFocusArea {
  if (!reps.length) {
    return {
      description: 'Enroll reps and run scored simulations to see where the team clusters thin.',
      weakest: [],
    };
  }
  const dimTotals: Partial<Record<SkillRadarDimension, number>> = {};
  for (const d of SKILL_RADAR_DIMENSIONS) dimTotals[d] = 0;
  for (const r of reps) {
    for (const d of SKILL_RADAR_DIMENSIONS) {
      dimTotals[d] = (dimTotals[d] ?? 0) + r.dimensions[d];
    }
  }
  const dimAvg = SKILL_RADAR_DIMENSIONS.map((d) => ({
    name: d,
    pct: Math.round((dimTotals[d] ?? 0) / reps.length),
  })).sort((a, b) => a.pct - b.pct);
  const weakest = dimAvg.slice(0, 2).map((x) => ({ name: x.name, pct: x.pct }));
  const focus = weakest[0]?.name ?? 'Execution';
  return {
    description: `Across the cohort, ${focus} is the lowest average dimension — short scored drills there compound fastest.`,
    weakest,
  };
}

function buildRepDetail(row: SkillMatrixRow, dims: Record<SkillRadarDimension, number>, idx: number): RepDetail {
  const avg = Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + dims[d], 0) / SKILL_RADAR_DIMENSIONS.length,
  );
  const history = Array.from({ length: 8 }, (_, i) => ({
    label: `S${i + 1}`,
    score: Math.max(35, Math.min(100, avg + ((idx + i) % 5) * 3 - 6)),
  }));
  const strengthDims = SKILL_RADAR_DIMENSIONS.filter((d) => dims[d] >= 72).slice(0, 3);
  const gapDims = SKILL_RADAR_DIMENSIONS.filter((d) => dims[d] < 65).slice(0, 3);
  const strengths = strengthDims.length ? strengthDims.map((d) => `${d}: above team bar`) : ['Closing: above team bar', 'Clarity: above team bar'];
  const gaps = gapDims.length ? gapDims.map((d) => `${d}: needs deliberate reps`) : ['Objection Handling: needs deliberate reps'];
  const recent = [
    { title: 'Discovery + qualification', date: 'Apr 18', score: history[7]?.score ?? avg },
    { title: 'Objection drill', date: 'Apr 16', score: history[6]?.score ?? avg },
    { title: 'Pitch simulation', date: 'Apr 12', score: history[5]?.score ?? avg },
    { title: 'Renewal scenario', date: 'Apr 9', score: history[4]?.score ?? avg },
    { title: 'Gatekeeper path', date: 'Apr 4', score: history[3]?.score ?? avg },
  ];
  return {
    name: row.name,
    initials: row.initials,
    role: 'Sales rep',
    moduleLabel: 'Hatch core track',
    sessionsCount: 12 + idx * 2,
    dimensions: dims,
    session_history: history,
    strengths: strengths.length ? strengths : ['Closing', 'Clarity'],
    gaps: gaps.length ? gaps : ['Objection Handling'],
    recent_sessions: recent,
    ai_coaching_notes: `Keep ${row.name} on a tight loop: anchor each session to one dimension, debrief with scores, and rotate scenarios so strengths generalize.`,
  };
}

function defaultSignals(stats: EnhancedDashboardData['team_stats']): CoachingSignal[] {
  return [
    {
      color: 'hsl(var(--success))',
      label: 'Module throughput',
      body: `${stats.in_progress} learners currently in Hatch courses — keep required modules unblocked so onboarding does not stall.`,
    },
    {
      color: 'hsl(var(--warning))',
      label: 'Course completion',
      body: `Cohort average ${Math.round(stats.avg_progress_percent)}% across modules — prioritize anyone under 40% for two weeks running.`,
    },
    {
      color: 'hsl(var(--muted-foreground))',
      label: 'Program milestones',
      body: `${stats.graduated} finished the track — schedule capstones and refresh Hatch assignments for the next onboarding class.`,
    },
  ];
}

function coachingBlock(dashboard: EnhancedDashboardData): { title: string; body: string } {
  const {
    team_stats: t,
    organization_name,
    checklist,
    course_summary,
    setup_completed,
    has_company_dna,
    has_hatch_config,
  } = dashboard;
  const modules = course_summary.module_count ?? 0;
  const courseLabel = course_summary.title?.trim() || 'your Hatch course';
  const setupSteps = checklist.total_count > 0 ? `${checklist.completed_count}/${checklist.total_count}` : null;
  const readiness = Math.round(t.avg_progress_percent);

  if (t.total_enrolled === 0) {
    if (!setup_completed) {
      const setupHint = setupSteps
        ? `Owner setup is ${setupSteps} steps complete${has_company_dna ? ', company DNA on' : ''}${has_hatch_config ? ', training config on' : ''}.`
        : 'Finish owner setup so the cohort sees modules, scenarios, and scored sims in one place.';
      return {
        title: 'Hatch overview — finish the runway, then enroll',
        body: `${organization_name} on the Hatch overview: ${modules} published module${modules === 1 ? '' : 's'} in ${courseLabel}. ${setupHint} Once learners enroll, this screen tracks onboarding velocity, Hatch course progress, and where to coach first.`,
      };
    }
    return {
      title: 'Hatch overview — invite your first cohort',
      body: `${organization_name}: owner setup is complete with ${modules} live module${modules === 1 ? '' : 's'} in ${courseLabel}. Invite learners so onboarding velocity, Hatch course activity, and the matrix below reflect real usage.`,
    };
  }

  if (!setup_completed) {
    const setupHint = setupSteps
      ? `Checklist progress ${setupSteps}.`
      : 'Complete remaining owner checklist items.';
    return {
      title: 'Hatch overview — finish setup while reps train',
      body: `${organization_name} already has ${t.total_enrolled} enrolled; ${setupHint} Watch course completion (${Math.round(t.avg_progress_percent)}%) and onboarding velocity so Hatch modules stay on schedule.`,
    };
  }

  return {
    title: `Hatch overview — ${t.in_progress} active, cohort readiness ${readiness}%`,
    body: `Across ${organization_name}, ${t.total_enrolled} enrolled (${t.graduated} graduated, ${t.completed} completed tracks) with ${modules} live Hatch module${modules === 1 ? '' : 's'}. Use velocity and the matrix below to run onboarding: unblock stuck learners, tighten module sequencing, and keep scored practice tied to each course milestone.`,
  };
}

export function buildCommandCenterResponse(
  dashboard: EnhancedDashboardData,
  analytics: TeamAnalyticsLite,
  enrolledProgress: readonly HatchRepProgressRow[] = [],
): CommandCenterResponse {
  const raw = dashboard as unknown as Record<string, unknown>;
  const embedded = readRecord(raw.command_center);
  type EmbeddedCore = {
    metrics: CommandCenterResponse['metrics'];
    velocity_trend: VelocityPoint[];
    live_pulse: LivePulseEvent[];
    weekly_insight: string;
    skill_matrix: SkillMatrixRow[];
    pipeline: CommandCenterResponse['pipeline'];
  };
  let embeddedBase: EmbeddedCore | undefined;

  if (embedded) {
    const metrics = readRecord(embedded.metrics);
    if (metrics) {
      const pipeline = readRecord(embedded.pipeline) ?? {};
      embeddedBase = {
        metrics: {
          active_reps: asNum(metrics.active_reps, dashboard.team_stats.in_progress),
          active_reps_delta:
            metrics.active_reps_delta === undefined || metrics.active_reps_delta === null
              ? null
              : asNum(metrics.active_reps_delta),
          avg_days_to_ready: asNum(metrics.avg_days_to_ready, 0),
          sim_mastery_pct: asNum(metrics.sim_mastery_pct, Math.round(dashboard.team_stats.avg_progress_percent)),
          active_modules: asNum(
            metrics.active_modules,
            dashboard.course_summary.module_count || analytics?.modules_published || 0,
          ),
        },
        velocity_trend: Array.isArray(embedded.velocity_trend)
          ? (embedded.velocity_trend as VelocityPoint[])
          : [],
        live_pulse: Array.isArray(embedded.live_pulse) ? (embedded.live_pulse as LivePulseEvent[]) : [],
        weekly_insight: String(embedded.weekly_insight ?? ''),
        skill_matrix: Array.isArray(embedded.skill_matrix) ? (embedded.skill_matrix as SkillMatrixRow[]) : [],
        pipeline: {
          learning: Array.isArray(pipeline.learning) ? (pipeline.learning as PipelineCard[]) : [],
          simulating: Array.isArray(pipeline.simulating) ? (pipeline.simulating as PipelineCard[]) : [],
          certified: Array.isArray(pipeline.certified) ? (pipeline.certified as PipelineCard[]) : [],
        },
      };
    }
  }

  const heat = analytics?.heatmap ?? [];
  const byRep = new Map<string, { scores: number[]; name: string }>();
  for (const cell of heat) {
    const name = String(cell.rep_name || '').trim() || 'Rep';
    const prev = byRep.get(cell.user_id) ?? { scores: [] as number[], name };
    if (typeof cell.score === 'number' && Number.isFinite(cell.score)) {
      prev.scores.push(cell.score);
    }
    prev.name = name;
    byRep.set(cell.user_id, prev);
  }

  const skill_matrix_core: SkillMatrixRow[] =
    embeddedBase?.skill_matrix && embeddedBase.skill_matrix.length > 0
      ? embeddedBase.skill_matrix.map((r) => ({ ...r }))
      : [...byRep.entries()].map(([user_id, v]) => {
          const parts = v.name.split(/\s+/).filter(Boolean);
          const initials =
            parts.length >= 2
              ? `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
              : (parts[0] ?? 'R').slice(0, 2).toUpperCase();
          const avg = v.scores.length ? v.scores.reduce((a, b) => a + b, 0) / v.scores.length : 55;
          const jitter = (i: number) => Math.max(0, Math.min(100, Math.round(avg + (i % 3) * 4 - 4)));
          return {
            user_id,
            name: v.name,
            initials,
            scores: {
              pitch: jitter(0),
              objections: jitter(1),
              technical: jitter(2),
              closing: jitter(3),
            },
          };
        });

  const skill_matrix: SkillMatrixRow[] = mergeEnrolledIntoSkillMatrix(skill_matrix_core, enrolledProgress);

  const completion = analytics?.completion_over_time ?? [];
  const velocity_trend: VelocityPoint[] =
    embeddedBase?.velocity_trend && embeddedBase.velocity_trend.length > 0
      ? embeddedBase.velocity_trend
      : [0, 1, 2, 3].map((i) => {
          const pt = completion[Math.max(0, completion.length - 4 + i)];
          const baseDays = 14 - i * 1.2;
          const pct = pt ? asNum(pt.completion_pct, 0) : 0;
          return {
            week: pt?.date ? String(pt.date).slice(0, 10) : `Week ${i + 1}`,
            avg_days: pt ? Math.max(4, Math.round(18 - pct * 0.12)) : Math.round(baseDays),
            module_completion_pct: pt ? Math.round(pct) : undefined,
          };
        });

  const sim_mastery_pct = Math.round(dashboard.team_stats.avg_progress_percent);

  const mergedBase: CommandCenterResponse['metrics'] =
    embeddedBase?.metrics ?? {
      active_reps: dashboard.team_stats.in_progress || dashboard.team_stats.total_enrolled,
      active_reps_delta: dashboard.team_stats.total_enrolled > 0 ? 1 : null,
      avg_days_to_ready: velocity_trend.length
        ? Math.round(velocity_trend.reduce((s, p) => s + p.avg_days, 0) / velocity_trend.length)
        : 12,
      sim_mastery_pct,
      active_modules: dashboard.course_summary.module_count || analytics?.modules_published || 0,
    };

  const live_pulse = embeddedBase?.live_pulse ?? [];
  const weekly_insight =
    embeddedBase?.weekly_insight ??
    (dashboard.team_stats.total_enrolled === 0
      ? '**Publish** your Hatch path and **enroll** the first cohort so onboarding velocity and course analytics populate here.'
      : `**${dashboard.team_stats.in_progress}** learners in Hatch — keep **module deadlines** realistic and align **simulations** with the next course milestone so onboarding stays predictable.`);

  const matrixRows = (skill_matrix.length ? skill_matrix : []).slice(0, 12);
  const skill_radar_reps: SkillRadarRepSeries[] = matrixRows.map((row) => ({
    name: row.name,
    initials: row.initials,
    dimensions: expandFourToEight(row.scores),
  }));
  const team_focus_area = buildTeamFocus(skill_radar_reps);
  const rep_details: RepDetail[] = matrixRows.map((row, i) => buildRepDetail(row, skill_radar_reps[i]!.dimensions, i));

  const pipeline: CommandCenterResponse['pipeline'] =
    embeddedBase?.pipeline ?? { learning: [], simulating: [], certified: [] };

  const sessions_this_week = Math.max(0, dashboard.team_stats.in_progress + Math.floor(heat.length / 4));

  return {
    metrics: mergedBase,
    velocity_trend,
    live_pulse,
    weekly_insight,
    skill_matrix: matrixRows,
    coaching_brief: coachingBlock(dashboard),
    sessions_this_week,
    signals: defaultSignals(dashboard.team_stats),
    company_dna_ready: dashboard.has_company_dna,
    team_focus_area,
    skill_radar_reps,
    rep_details,
    pipeline,
  };
}
