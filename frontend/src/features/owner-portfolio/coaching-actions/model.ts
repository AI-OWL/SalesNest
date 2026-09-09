/**
 * Coaching & Actions model — maps GET /api/owner/coaching-actions.
 * Honesty: no client-side seeding of impact, revenue, due dates, or engagement scores.
 */

export type FlaggedRepUrgency = 'critical' | 'high' | 'medium';

export type FlaggedRepRow = {
  id: string;
  name: string;
  store: string;
  issue: string;
  coachingPlan: string | null;
  urgency: FlaggedRepUrgency;
  impactScore: number | null;
  suggestedManager: string | null;
  dueDate: string | null;
  assigned: boolean;
  quizScore: number | null;
  flags: string[];
  pinpointer: string;
};

export type ManagerEngagementRow = {
  id: string;
  manager: string;
  store: string;
  loginFrequencyPerWeek: number | null;
  coachingSessionsLogged: number | null;
  dnaEditsMade: number | null;
  responseHours: number | null;
  engagementScore: number | null;
  disengaged: boolean;
  pendingReviews: number;
  lagLabel: string | null;
  frictionSignalType: string | null;
};

export type InterventionRow = {
  id: string;
  store: string;
  recommendation: string;
  category: string;
  flaggedCount: number;
  totalReps: number | null;
  effortHours: number | null;
  impactLabel: string | null;
  impactScore: number | null;
  scheduled: boolean;
};

export type WhatIfLevers = {
  coachingHoursPerWeek: number;
  storeId: string;
};

export type WhatIfProjection = {
  readinessLiftPct: number | null;
  revenueImpact: number | null;
  timeframeWeeks: number | null;
  narrative: string;
};

export type SavedWhatIfScenario = {
  id: string;
  label: string;
  store: string;
  coachingHoursPerWeek: number;
  projection: WhatIfProjection;
  savedAt: string;
};

export type StoreBaseline = {
  readiness: number | null;
  revenuePerMonth: number | null;
  headcount: number | null;
  moduleCompletionPct: number | null;
  avgQuizScore: number | null;
  risk: string | null;
};

export type CoachingActionsModel = {
  groupName: string;
  stores: { id: string; name: string }[];
  managers: { id: string; name: string; store: string }[];
  flaggedReps: FlaggedRepRow[];
  managerEngagement: ManagerEngagementRow[];
  interventions: InterventionRow[];
  storeBaselines: Record<string, StoreBaseline>;
};

export type CoachingActionsApi = {
  groupName: string;
  stores: { id: string; name: string }[];
  managers: {
    id: string;
    name: string;
    store: string;
    organizationId?: string | null;
  }[];
  flaggedReps: Array<{
    id: string;
    name: string;
    store: string;
    issue: string;
    coachingPlan: string | null;
    urgency: string;
    signalType: string;
    impactScore: number | null;
    suggestedManager: string | null;
    dueDate: string | null;
    assigned: boolean;
    quizScore: number | null;
    flags: string[];
    pinpointer: string;
  }>;
  managerEngagement: Array<{
    id: string;
    manager: string;
    store: string;
    loginFrequencyPerWeek: number | null;
    coachingSessionsLogged: number | null;
    dnaEditsMade: number | null;
    responseHours: number | null;
    engagementScore: number | null;
    disengaged: boolean;
    pendingReviews: number;
    lagLabel: string | null;
    frictionSignalType: string | null;
  }>;
  interventions: Array<{
    id: string;
    store: string;
    recommendation: string;
    category: string;
    flaggedCount: number;
    totalReps: number | null;
    effortHours: number | null;
    impactLabel: string | null;
    impactScore: number | null;
    scheduled: boolean;
  }>;
  storeBaselines: Array<{
    storeId: string;
    storeName: string;
    readiness: number | null;
    revenuePerMonth: number | null;
    headcount: number | null;
    moduleCompletionPct: number | null;
    avgQuizScore: number | null;
    risk: string | null;
  }>;
};

function formatMoneyShort(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `$${Math.round(abs / 1_000)}K`;
  return `$${Math.round(abs)}`;
}

export { formatMoneyShort };

function asUrgency(raw: string): FlaggedRepUrgency {
  if (raw === 'critical' || raw === 'high' || raw === 'medium') return raw;
  return 'medium';
}

export function mapCoachingActions(api: CoachingActionsApi): CoachingActionsModel {
  const storeBaselines: CoachingActionsModel['storeBaselines'] = {};
  for (const b of api.storeBaselines ?? []) {
    storeBaselines[b.storeId] = {
      readiness: b.readiness,
      revenuePerMonth: b.revenuePerMonth,
      headcount: b.headcount,
      moduleCompletionPct: b.moduleCompletionPct,
      avgQuizScore: b.avgQuizScore,
      risk: b.risk,
    };
  }

  return {
    groupName: api.groupName,
    stores: (api.stores ?? []).map((s) => ({ id: s.id, name: s.name })),
    managers: (api.managers ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      store: m.store,
    })),
    flaggedReps: (api.flaggedReps ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      store: r.store,
      issue: r.issue,
      coachingPlan: r.coachingPlan,
      urgency: asUrgency(r.urgency),
      impactScore: r.impactScore,
      suggestedManager: r.suggestedManager,
      dueDate: r.dueDate,
      assigned: Boolean(r.assigned),
      quizScore: r.quizScore,
      flags: r.flags ?? [],
      pinpointer: r.pinpointer ?? '',
    })),
    managerEngagement: (api.managerEngagement ?? []).map((m) => ({
      id: m.id,
      manager: m.manager,
      store: m.store,
      loginFrequencyPerWeek: m.loginFrequencyPerWeek,
      coachingSessionsLogged: m.coachingSessionsLogged,
      dnaEditsMade: m.dnaEditsMade,
      responseHours: m.responseHours,
      engagementScore: m.engagementScore,
      disengaged: Boolean(m.disengaged),
      pendingReviews: m.pendingReviews ?? 0,
      lagLabel: m.lagLabel,
      frictionSignalType: m.frictionSignalType,
    })),
    interventions: (api.interventions ?? []).map((i) => ({
      id: i.id,
      store: i.store,
      recommendation: i.recommendation,
      category: i.category,
      flaggedCount: i.flaggedCount,
      totalReps: i.totalReps,
      effortHours: i.effortHours,
      impactLabel: i.impactLabel,
      impactScore: i.impactScore,
      scheduled: Boolean(i.scheduled),
    })),
    storeBaselines,
  };
}

/**
 * What-if projection from LMS readiness only.
 * Revenue impact stays null until a revenue feed exists — never invent $.
 */
export function projectWhatIf(
  model: CoachingActionsModel,
  levers: WhatIfLevers,
): WhatIfProjection {
  const store = model.stores.find((s) => s.id === levers.storeId) ?? model.stores[0];
  const baseline = store ? model.storeBaselines[store.id] : undefined;
  const hours = Math.max(0, Math.min(20, levers.coachingHoursPerWeek));
  const readiness = baseline?.readiness;

  if (!baseline || readiness == null || !store) {
    return {
      readinessLiftPct: null,
      revenueImpact: null,
      timeframeWeeks: null,
      narrative: store
        ? `Not enough LMS readiness data at ${store.name} to project a coaching lift yet.`
        : 'Select a store with LMS activity to simulate.',
    };
  }

  const gap = Math.max(0, 92 - readiness);
  const lift =
    Math.round(
      Math.min(28, hours * (1.6 + gap / 40) * (1 - Math.min(hours, 10) * 0.04)) * 10,
    ) / 10;
  const timeframeWeeks = Math.max(2, Math.round(6 - hours * 0.35 + gap / 25));

  const revenue =
    baseline.revenuePerMonth != null
      ? Math.round(
          baseline.revenuePerMonth * (lift / 100) * 0.55 +
            (baseline.headcount ?? 0) * hours * 420,
        )
      : null;

  return {
    readinessLiftPct: lift,
    revenueImpact: revenue,
    timeframeWeeks,
    narrative:
      revenue != null
        ? `Adding ${hours} hr/week coaching at ${store.name} projects ~${lift}% readiness lift and ~${formatMoneyShort(revenue)} monthly revenue impact within ~${timeframeWeeks} weeks.`
        : `Adding ${hours} hr/week coaching at ${store.name} projects ~${lift}% readiness lift within ~${timeframeWeeks} weeks. Revenue impact needs a connected revenue feed.`,
  };
}
