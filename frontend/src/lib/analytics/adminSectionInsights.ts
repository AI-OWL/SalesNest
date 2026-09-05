import type { AnalyticsTone } from '@/components/analytics/analyticsUi';
import type {
  CrmIntegrationsAnalyticsPayload,
  HatchRepProgressRow,
  HatchTeamHeatmapCell,
  VoiceLiveAnalyticsPayload,
} from '@/features/hatch-admin/api';
import type { OrgTrainingReadiness } from '@/lib/api/orgReadiness';
import { DNA_AREA_ORDER, DNA_GAP_THRESHOLD } from '@/lib/analytics/onboardingAnalyticsDerived';
import type { ProfileStrengthGapsWire } from '@/types/companyDna';
import { buildManagerBrief } from '@/lib/analytics/buildManagerBrief';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { analyticsRangeMetricsCaption } from '@/lib/analytics/analyticsDateRange';
import { ADMIN_EMPTY } from '@/components/analytics/adminPage/adminAnalyticsShared';

export type AdminSectionInsight = {
  tone: AnalyticsTone;
  headline: string;
  summary: string;
  highlights: { label: string; value: string; tone?: AnalyticsTone }[];
  actions: string[];
};

function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

export function buildTeamInsights(
  reps: HatchRepProgressRow[],
  heatmap: HatchTeamHeatmapCell[],
  range: AnalyticsDateRange,
): AdminSectionInsight {
  const brief = buildManagerBrief(reps, heatmap);
  const period = analyticsRangeMetricsCaption(range);
  const weakest = brief.skillLeak?.weakest;
  const lacking = brief.lackingCourses[0];

  const highlights: AdminSectionInsight['highlights'] = [
    {
      label: 'Need attention',
      value: String(brief.tiles.find((t) => t.id === 'at_risk')?.value ?? '0'),
      tone: brief.tiles.find((t) => t.id === 'at_risk')?.tone === 'red' ? 'red' : 'amber',
    },
    {
      label: 'Certified',
      value: brief.tiles.find((t) => t.id === 'ready')?.value ?? '0',
      tone: 'green',
    },
    {
      label: 'Call score',
      value: brief.tiles.find((t) => t.id === 'live_score')?.value ?? ADMIN_EMPTY,
      tone: (brief.tiles.find((t) => t.id === 'live_score')?.tone ?? 'neutral') as AnalyticsTone,
    },
    {
      label: 'New hires on plan',
      value: brief.tiles.find((t) => t.id === 'ramp')?.value ?? ADMIN_EMPTY,
      tone: (brief.tiles.find((t) => t.id === 'ramp')?.tone ?? 'neutral') as AnalyticsTone,
    },
  ];

  const actions: string[] = [];
  if (brief.morningQueue[0]) {
    actions.push(`Start with ${brief.morningQueue[0].name}: ${brief.morningQueue[0].action}`);
  }
  if (weakest && weakest.score < 70) {
    actions.push(`Assign drills on ${weakest.name}, team avg ${weakest.score}`);
  }
  if (lacking) {
    actions.push(`Review ${lacking.moduleTitle}: ${lacking.behindCount} rep${lacking.behindCount === 1 ? '' : 's'} behind`);
  }
  if (actions.length === 0) {
    actions.push('Team is healthy. Spot check the roster or review skill profiles.');
  }

  const tone: AnalyticsTone =
    brief.tiles.find((t) => t.id === 'at_risk')?.tone === 'red'
      ? 'red'
      : brief.morningQueue.length > 0
        ? 'amber'
        : 'green';

  return {
    tone,
    headline: brief.headline,
    summary: `${period} · ${reps.length} enrolled · ${brief.morningQueue.length} in coaching queue`,
    highlights,
    actions: actions.slice(0, 3),
  };
}

export function buildCoursesInsights(
  heatmap: HatchTeamHeatmapCell[],
  courseTitle?: string,
): AdminSectionInsight {
  const byModule = new Map<
    string,
    { title: string; order: number; assigned: number; started: number; passed: number; scores: number[] }
  >();

  for (const cell of heatmap) {
    const id = cell.module_id;
    if (!id) continue;
    const cur = byModule.get(id) ?? {
      title: cell.module_title || 'Module',
      order: typeof cell.order_index === 'number' ? cell.order_index : byModule.size,
      assigned: 0,
      started: 0,
      passed: 0,
      scores: [],
    };
    cur.assigned += 1;
    const st = (cell.status || '').toLowerCase();
    if (st === 'passed' || st === 'in_progress') cur.started += 1;
    if (st === 'passed') cur.passed += 1;
    if (cell.score != null && Number.isFinite(cell.score)) cur.scores.push(cell.score);
    byModule.set(id, cur);
  }

  const modules = [...byModule.values()].sort((a, b) => a.order - b.order);
  const passRates = modules
    .map((m) => (m.assigned ? Math.round((m.passed / m.assigned) * 100) : null))
    .filter((n): n is number => n != null);
  const avgPass = passRates.length
    ? Math.round(passRates.reduce((a, b) => a + b, 0) / passRates.length)
    : null;

  let biggestDrop: { title: string; drop: number } | null = null;
  const steps = modules.map((m) => ({
    title: m.title,
    startedPct: m.assigned ? Math.round((m.started / m.assigned) * 100) : 0,
  }));
  for (let i = 1; i < steps.length; i++) {
    const drop = steps[i - 1]!.startedPct - steps[i]!.startedPct;
    if (drop > 0 && (biggestDrop == null || drop > biggestDrop.drop)) {
      biggestDrop = { title: steps[i]!.title, drop };
    }
  }

  const weakModules = modules
    .map((m) => ({
      title: m.title,
      passRate: m.assigned ? Math.round((m.passed / m.assigned) * 100) : 0,
    }))
    .filter((m) => m.passRate < 70)
    .sort((a, b) => a.passRate - b.passRate);

  const program = courseTitle || heatmap.find((c) => c.course_title)?.course_title || 'Program';

  const headline =
    weakModules.length > 0
      ? `${weakModules.length} lesson${weakModules.length === 1 ? '' : 's'} below 70% pass. Start with ${truncate(weakModules[0]!.title, 32)}.`
      : biggestDrop
        ? `Biggest stall at ${truncate(biggestDrop.title, 32)} (−${biggestDrop.drop}% reach).`
        : modules.length > 0
          ? 'Path looks healthy. No major stalls or weak lessons flagged.'
          : 'No lesson data yet. Publish a course and enroll reps.';

  const actions: string[] = [];
  if (weakModules[0]) {
    actions.push(`Rewrite or coach on ${truncate(weakModules[0].title, 36)} (${weakModules[0].passRate}% pass)`);
  }
  if (biggestDrop && (!weakModules[0] || biggestDrop.title !== weakModules[0].title)) {
    actions.push(`Investigate drop off before ${truncate(biggestDrop.title, 36)}`);
  }
  if (actions.length === 0 && modules.length > 0) {
    actions.push('Review time in lesson for friction. Long dwell times may mean unclear content.');
  }
  if (actions.length === 0) {
    actions.push('Assign a course and enroll reps to populate the funnel.');
  }

  return {
    tone: weakModules.length > 0 ? 'red' : biggestDrop ? 'amber' : modules.length > 0 ? 'green' : 'neutral',
    headline,
    summary: `${program} · ${modules.length} lessons · avg pass ${avgPass ?? ADMIN_EMPTY}%`,
    highlights: [
      { label: 'Lessons', value: String(modules.length) },
      { label: 'Avg pass', value: avgPass == null ? ADMIN_EMPTY : `${avgPass}%`, tone: avgPass != null && avgPass < 70 ? 'amber' : 'green' },
      {
        label: 'Biggest stall',
        value: biggestDrop ? `−${biggestDrop.drop}%` : ADMIN_EMPTY,
        tone: biggestDrop ? 'amber' : 'neutral',
      },
      {
        label: 'Need rewrite',
        value: String(weakModules.length),
        tone: weakModules.length > 0 ? 'red' : 'green',
      },
    ],
    actions: actions.slice(0, 3),
  };
}

export function buildVoiceInsights(
  data: VoiceLiveAnalyticsPayload,
  range: AnalyticsDateRange,
): AdminSectionInsight {
  const period = analyticsRangeMetricsCaption(range);
  const completionPct =
    data.practice_sessions > 0
      ? Math.round((data.completed_sessions / data.practice_sessions) * 100)
      : null;
  const needsCoaching = data.needs_coaching_reps ?? 0;
  const topGap = data.skill_gaps?.[0];
  const topTheme = data.focus_themes?.[0];

  const headline =
    data.practice_sessions === 0
      ? 'No practice sessions in this window. Reps have not started training hub drills.'
      : needsCoaching > 0
        ? `${needsCoaching} rep${needsCoaching === 1 ? '' : 's'} averaging below 60. Prioritize coaching before live calls.`
        : data.weakest_skill
          ? `Team weakest on ${data.weakest_skill}${data.weakest_skill_score != null ? ` (${data.weakest_skill_score} avg)` : ''}.`
          : 'Practice volume is healthy and scores look solid across the team.';

  const actions: string[] = [];
  if (needsCoaching > 0 && data.per_rep.length > 0) {
    const lowest = [...data.per_rep]
      .filter((r) => r.avg_score != null)
      .sort((a, b) => (a.avg_score ?? 0) - (b.avg_score ?? 0))[0];
    if (lowest) {
      actions.push(`Coach ${lowest.full_name?.trim() || 'lowest scorer'}, avg ${lowest.avg_score}, ${lowest.session_count} sessions`);
    }
  }
  if (topGap?.label) {
    actions.push(`Run team drill on ${topGap.label} (avg ${topGap.avg_score ?? ADMIN_EMPTY})`);
  }
  if (topTheme?.label) {
    actions.push(`Address "${topTheme.label}", mentioned on ${topTheme.count} report cards`);
  }
  if (completionPct != null && completionPct < 70) {
    const bits: string[] = [];
    if (data.abandoned_sessions > 0) bits.push(`${data.abandoned_sessions} abandoned`);
    if ((data.dropped_sessions ?? 0) > 0) {
      const rate =
        data.dropped_rate_pct != null ? ` (${data.dropped_rate_pct}%)` : '';
      bits.push(`${data.dropped_sessions} dropped${rate}`);
    }
    actions.push(
      `Completion is ${completionPct}%. Follow up on ${bits.length ? bits.join(', ') : 'incomplete sessions'}`,
    );
  }
  if (actions.length === 0) {
    actions.push(data.practice_sessions === 0 ? 'Assign voice or text practice from the training hub.' : 'Keep momentum. Review rep performance table for outliers.');
  }

  return {
    tone:
      data.practice_sessions === 0
        ? 'neutral'
        : needsCoaching > 0
          ? 'red'
          : (data.avg_session_score ?? 0) < 70
            ? 'amber'
            : 'green',
    headline,
    summary: `${period} · ${data.practice_sessions.toLocaleString()} sessions · ${data.voice_sessions} voice · ${data.text_sessions} text`,
    highlights: [
      { label: 'Sessions', value: data.practice_sessions.toLocaleString() },
      {
        label: 'Avg score',
        value: data.avg_session_score == null ? ADMIN_EMPTY : String(data.avg_session_score),
        tone: data.avg_session_score != null && data.avg_session_score < 60 ? 'red' : data.avg_session_score != null && data.avg_session_score < 80 ? 'amber' : 'green',
      },
      { label: 'Needs coaching', value: String(needsCoaching), tone: needsCoaching > 0 ? 'red' : 'green' },
      {
        label: 'Completion',
        value: completionPct == null ? ADMIN_EMPTY : `${completionPct}%`,
        tone: completionPct != null && completionPct < 70 ? 'amber' : 'neutral',
      },
    ],
    actions: actions.slice(0, 3),
  };
}

export function buildCrmInsights(
  data: CrmIntegrationsAnalyticsPayload,
  range: AnalyticsDateRange,
): AdminSectionInsight {
  const period = analyticsRangeMetricsCaption(range);
  const errorConnections = data.connections.filter((c) => {
    const st = (c.status || '').toLowerCase();
    return st === 'error' || st === 'failed' || Boolean(c.last_sync_error?.trim());
  });

  const hasIntegrations = data.connected_crms > 0 || data.connected_workspaces > 0;
  const hasDna = data.deals_in_dna > 0 || data.objections_in_dna > 0;
  const fieldObjs = data.field_intelligence?.objections ?? [];
  const hasFieldObjs = fieldObjs.length > 0;

  const headline =
    !hasIntegrations
      ? 'No integrations connected. Connect a CRM for Company DNA or workspace tools for knowledge sync.'
      : data.sync_errors > 0
        ? `${data.sync_errors} sync error${data.sync_errors === 1 ? '' : 's'} in ${period.toLowerCase()}. Check the connection strip.`
        : data.connected_crms > 0 && !hasDna && !hasFieldObjs
          ? 'CRM is connected but Company DNA is empty. Run a deal sync from Settings → Integrations.'
          : hasFieldObjs
            ? `${fieldObjs.length} field objection${fieldObjs.length === 1 ? '' : 's'} in DNA — check Training Hub coverage gaps below.`
            : hasDna
              ? `Company DNA enriched with ${data.deals_in_dna.toLocaleString()} deals and ${data.objections_in_dna.toLocaleString()} objections from CRM.`
              : 'Workspace integrations are connected. Sync activity looks healthy.';

  const actions: string[] = [];
  if (errorConnections[0]) {
    actions.push(
      `Fix ${errorConnections[0].provider}: ${truncate(errorConnections[0].last_sync_error || errorConnections[0].status, 48)}`,
    );
  }
  if (data.connected_crms > 0 && !hasFieldObjs && !hasDna) {
    actions.push(
      'No field objections mapped — run a CRM deal sync from Settings → Integrations',
    );
  } else if (data.connected_crms > 0 && !hasFieldObjs && hasDna) {
    actions.push('Deal counters exist but objection texts are missing — re-run CRM enrichment');
  }
  const uncovered = fieldObjs.find((o) => !o.scenario_exists);
  if (uncovered) {
    actions.push(`Create a Training Hub scenario for “${truncate(uncovered.text, 36)}”`);
  }
  if (data.sync_errors > 0 && !errorConnections[0]) {
    actions.push('Review failed workspace sync runs in the connection status strip');
  }
  if (data.connected_crms === 0) {
    actions.push(
      'Connect HubSpot or Salesforce to identify real-world training gaps from deals',
    );
  }
  if (actions.length === 0 && hasDna) {
    actions.push(
      'Open Field intelligence below — match CRM objections to Training Hub drills',
    );
  }
  if (actions.length === 0) {
    actions.push('Connect Slack or Google Drive to ingest team knowledge into training');
  }

  return {
    tone:
      !hasIntegrations
        ? 'neutral'
        : data.sync_errors > 0
          ? 'red'
          : data.connected_crms > 0 && !hasDna && !hasFieldObjs
            ? 'amber'
            : 'green',
    headline,
    summary: `${period} · ${data.connected_crms} CRM · ${data.connected_workspaces} workspace · ${data.deals_in_dna.toLocaleString()} deals in DNA`,
    highlights: [
      { label: 'CRM', value: String(data.connected_crms), tone: data.connected_crms > 0 ? 'green' : 'neutral' },
      { label: 'Deals in DNA', value: data.deals_in_dna.toLocaleString() },
      {
        label: 'Field objections',
        value: String(hasFieldObjs ? fieldObjs.length : data.objections_in_dna),
      },
      { label: 'Sync errors', value: String(data.sync_errors), tone: data.sync_errors > 0 ? 'red' : 'green' },
    ],
    actions: actions.slice(0, 3),
  };
}

export function buildOnboardingInsights(
  gaps: ProfileStrengthGapsWire | null,
  readiness: OrgTrainingReadiness | null,
): AdminSectionInsight {
  const overall = gaps?.overall ?? readiness?.dna_pct ?? 0;
  const gapItems = gaps?.gaps ?? [];
  const ready = readiness?.ready ?? false;
  const remaining = gaps?.remaining ?? 0;
  const onTrack = gaps
    ? DNA_AREA_ORDER.filter((k) => Math.round(Number(gaps.health_scores?.[k] ?? 0)) >= DNA_GAP_THRESHOLD).length
    : 0;
  const worstGap = gapItems.sort((a, b) => a.score - b.score)[0];

  const headline = !gaps
    ? 'Complete Company DNA to unlock area scores and gap analysis.'
    : !ready
      ? `Org not training ready. DNA at ${Math.round(overall)}%, needs ≥ ${readiness?.thresholds.dna_pct_min ?? 80}% plus a published course.`
      : gapItems.length > 0
        ? `${gapItems.length} DNA gap${gapItems.length === 1 ? '' : 's'}. ${worstGap ? `${worstGap.label} is weakest at ${worstGap.score}%` : 'Review areas below'}.`
        : `DNA health is strong at ${Math.round(overall)}%. Org is ready for training.`;

  const actions: string[] = [];
  if (worstGap) {
    actions.push(`Fill ${worstGap.label} gaps: ${(worstGap.missing ?? []).slice(0, 2).join(', ') || 'see table below'}`);
  }
  if (!ready) {
    actions.push('Publish a course and raise DNA completeness in Company DNA settings');
  }
  if (actions.length === 0) {
    actions.push('Snapshot only. Recheck after major DNA or content updates.');
  }

  return {
    tone: !gaps ? 'neutral' : !ready ? 'amber' : gapItems.length > 0 ? 'amber' : 'green',
    headline,
    summary: `Snapshot · ${Math.round(overall)}% overall · ${onTrack}/5 areas on track`,
    highlights: [
      { label: 'DNA health', value: `${Math.round(overall)}%`, tone: overall >= 80 ? 'green' : 'amber' },
      { label: 'Gap areas', value: String(gapItems.length), tone: gapItems.length > 0 ? 'amber' : 'green' },
      { label: 'Org ready', value: ready ? 'Yes' : 'No', tone: ready ? 'green' : 'red' },
      { label: 'Potential gain', value: `+${remaining}%` },
    ],
    actions: actions.slice(0, 3),
  };
}
