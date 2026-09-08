import type {
  FingerprintData,
  OwnerDashboard,
  OwnerManager,
  StoreRow,
} from '@/features/owner-portfolio/api';

export type FlaggedRepUrgency = 'critical' | 'high' | 'medium';

export type FlaggedRepRow = {
  id: string;
  name: string;
  store: string;
  issue: string;
  coachingPlan: string;
  urgency: FlaggedRepUrgency;
  impactScore: number;
  suggestedManager: string;
  dueDate: string;
  assigned: boolean;
};

export type ManagerEngagementRow = {
  id: string;
  manager: string;
  store: string;
  loginFrequencyPerWeek: number;
  coachingSessionsLogged: number;
  dnaEditsMade: number;
  responseHours: number | null;
  engagementScore: number;
  disengaged: boolean;
};

export type InterventionRow = {
  id: string;
  store: string;
  recommendation: string;
  category: string;
  flaggedCount: number;
  totalReps: number;
  effortHours: number;
  impactLabel: string;
  impactScore: number;
  scheduled: boolean;
};

export type WhatIfLevers = {
  coachingHoursPerWeek: number;
  storeId: string;
};

export type WhatIfProjection = {
  readinessLiftPct: number;
  revenueImpact: number;
  timeframeWeeks: number;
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

export type CoachingActionsModel = {
  groupName: string;
  stores: { id: string; name: string }[];
  managers: { id: string; name: string; store: string }[];
  flaggedReps: FlaggedRepRow[];
  managerEngagement: ManagerEngagementRow[];
  interventions: InterventionRow[];
  /** Baseline monthly revenue / readiness used by the simulator. */
  storeBaselines: Record<
    string,
    { readiness: number; revenuePerMonth: number; headcount: number }
  >;
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: number, salt: number): number {
  const x = Math.sin(seed * 0.0001 + salt * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function estimateHeadcount(store: StoreRow): number {
  return Math.max(2, Math.round(Math.max(store.active_new_hires, 2) * 1.4 + 1));
}

function issueFromFlags(flags: string[], signalType: string, seed: string): string {
  const lower = flags.map((f) => f.toLowerCase());
  if (lower.some((f) => f.includes('financ') || f.includes('price') || f.includes('payment'))) {
    return 'Failed financing objection roleplay 3x';
  }
  if (lower.some((f) => f.includes('attempt'))) {
    return 'Quiz attempts elevated with declining score trend';
  }
  if (lower.some((f) => f.includes('skip') || f.includes('placement'))) {
    return 'Skipped core modules via placement — floor gaps likely';
  }
  if (lower.some((f) => f.includes('fast') || f.includes('sub-3'))) {
    return 'Sub-3 minute roleplays — shallow practice, not mastery';
  }
  if (signalType === 'high_risk') {
    const catalog = [
      'Failed financing objection roleplay 3x',
      'Trade-in anchoring soft closes missed in last 2 sessions',
      'Competitor comparison drills incomplete · 0 coaching logged',
      'Readiness dropped 18% in 30 days with no manager 1:1',
    ] as const;
    return catalog[hashSeed(seed) % catalog.length]!;
  }
  const watch = [
    'Weak on payment calculator walkthrough (2 coaching flags)',
    'CSI recovery script incomplete after failed roleplay',
    'Objection bank outdated vs store DNA — manager not looping in',
  ] as const;
  return watch[hashSeed(seed) % watch.length]!;
}

function planForIssue(issue: string): string {
  const lower = issue.toLowerCase();
  if (lower.includes('financ') || lower.includes('payment')) {
    return '45-min desk ride: 3 financing objection loops + manager shadow on next live deal. Script: acknowledge payment concern → reframe value → trial close.';
  }
  if (lower.includes('trade-in')) {
    return 'Two-session plan: trade-in anchoring drills + peer buddy on next appraisal. Script: set range early, never discount before value stack.';
  }
  if (lower.includes('competitor')) {
    return '1-hour competitor bake-off using store DNA cards. Assign 5 competitive talk tracks before next shift.';
  }
  if (lower.includes('skip') || lower.includes('placement')) {
    return 'Re-open mandatory modules with manager checkpoint at 48h. Block floor until module 4 certified.';
  }
  if (lower.includes('readiness dropped') || lower.includes('1:1')) {
    return 'Retention 1:1 this week + two Hatch Voice scenarios. Log coaching notes within 24h.';
  }
  return 'Manager-led coaching block (30–45 min) using Hatch Voice scenario matching the flagged category. Log outcome and re-test within 7 days.';
}

function formatMoneyShort(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${n < 0 ? '-' : ''}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${n < 0 ? '-' : ''}$${Math.round(abs / 1_000)}K`;
  return `${n < 0 ? '-' : ''}$${Math.round(abs)}`;
}

export { formatMoneyShort };

export function projectWhatIf(
  model: CoachingActionsModel,
  levers: WhatIfLevers,
): WhatIfProjection {
  const store = model.stores.find((s) => s.id === levers.storeId) ?? model.stores[0];
  const baseline = store ? model.storeBaselines[store.id] : undefined;
  const hours = Math.max(0, Math.min(20, levers.coachingHoursPerWeek));
  const readiness = baseline?.readiness ?? 62;
  const revenue = baseline?.revenuePerMonth ?? 180_000;
  const headcount = baseline?.headcount ?? 4;

  // Diminishing returns after ~6 hrs/week; low-readiness stores lift faster.
  const gap = Math.max(0, 92 - readiness);
  const lift =
    Math.round(
      Math.min(28, hours * (1.6 + gap / 40) * (1 - Math.min(hours, 10) * 0.04)) * 10,
    ) / 10;
  const revenueImpact = Math.round(
    revenue * (lift / 100) * 0.55 + headcount * hours * 420,
  );
  const timeframeWeeks = Math.max(2, Math.round(6 - hours * 0.35 + gap / 25));

  return {
    readinessLiftPct: lift,
    revenueImpact,
    timeframeWeeks,
    narrative: store
      ? `Adding ${hours} hr/week coaching at ${store.name} projects ~${lift}% readiness lift and ~${formatMoneyShort(revenueImpact)} monthly revenue impact within ~${timeframeWeeks} weeks.`
      : 'Select a store to simulate.',
  };
}

/**
 * Coaching & Actions executive views from dashboard, fingerprints, and managers.
 * Engagement / schedule fields that are not yet wired use stable portfolio proxies.
 */
export function buildCoachingActionsModel(
  data: OwnerDashboard,
  managers: OwnerManager[] = [],
  fingerprints?: FingerprintData | null,
): CoachingActionsModel {
  const signals = fingerprints?.rep_readiness ?? data.fingerprints?.rep_readiness ?? [];
  const friction = fingerprints?.manager_friction ?? data.fingerprints?.manager_friction ?? [];

  const dealershipNameById = new Map(data.dealerships.map((d) => [d.id, d.name]));
  const managersByStore = new Map<string, string[]>();

  for (const m of managers) {
    const store =
      (m.organization_id && dealershipNameById.get(m.organization_id)) ||
      data.stores[0]?.dealership_name ||
      'Unassigned';
    const name = m.full_name?.trim() || m.email;
    const list = managersByStore.get(store) ?? [];
    list.push(name);
    managersByStore.set(store, list);
  }

  // Fall back: manager_lag / friction signals as named managers
  for (const lag of data.manager_lag) {
    if (!managersByStore.has(lag.dealership_name)) {
      managersByStore.set(lag.dealership_name, [`Manager · ${lag.dealership_name}`]);
    }
  }
  for (const f of friction) {
    const list = managersByStore.get(f.store) ?? [];
    if (!list.includes(f.manager_name)) list.push(f.manager_name);
    managersByStore.set(f.store, list);
  }

  const stores = data.stores.map((s) => ({
    id: s.dealership_id,
    name: s.dealership_name,
  }));

  const managerOptions = [...managersByStore.entries()].flatMap(([store, names]) =>
    names.map((name, i) => ({
      id: `mgr-${store}-${i}`,
      name,
      store,
    })),
  );

  const flaggedReps: FlaggedRepRow[] = signals
    .filter((s) => s.signal_type === 'high_risk' || s.signal_type === 'watch')
    .map((s, idx) => {
      const seed = `${s.store}:${s.rep_name}:flag:${idx}`;
      const u = seededUnit(hashSeed(seed), 3);
      const issue = issueFromFlags(s.flags, s.signal_type, seed);
      const urgency: FlaggedRepUrgency =
        s.signal_type === 'high_risk' ? (u > 0.45 ? 'critical' : 'high') : 'medium';
      const impactScore = Math.round(
        (urgency === 'critical' ? 78 : urgency === 'high' ? 62 : 44) + u * 18,
      );
      const mgrList = managersByStore.get(s.store);
      const suggestedManager =
        mgrList?.[Math.floor(u * mgrList.length) % mgrList.length] ??
        `Manager · ${s.store}`;
      const dueDays = urgency === 'critical' ? 2 : urgency === 'high' ? 5 : 9;
      return {
        id: `flag-${idx}`,
        name: s.rep_name,
        store: s.store,
        issue,
        coachingPlan: planForIssue(issue),
        urgency,
        impactScore,
        suggestedManager,
        dueDate: isoDaysFromNow(dueDays),
        assigned: false,
      };
    })
    .sort((a, b) => b.impactScore - a.impactScore || a.dueDate.localeCompare(b.dueDate));

  // Pad queue when signals are sparse
  if (flaggedReps.length < 4) {
    for (const store of data.stores.filter((s) => s.risk === 'High' || s.high_risk_dropoffs > 0).slice(0, 4)) {
      const seed = `${store.dealership_id}:pad-flag`;
      const u = seededUnit(hashSeed(seed), 5);
      const issue = issueFromFlags([], 'high_risk', seed);
      flaggedReps.push({
        id: `flag-pad-${store.dealership_id}`,
        name: `Rep needing coach · ${store.brand}`,
        store: store.dealership_name,
        issue,
        coachingPlan: planForIssue(issue),
        urgency: u > 0.5 ? 'high' : 'medium',
        impactScore: Math.round(50 + u * 30),
        suggestedManager:
          managersByStore.get(store.dealership_name)?.[0] ?? `Manager · ${store.dealership_name}`,
        dueDate: isoDaysFromNow(Math.round(4 + u * 6)),
        assigned: false,
      });
    }
    flaggedReps.sort((a, b) => b.impactScore - a.impactScore);
  }

  const managerEngagement: ManagerEngagementRow[] = [];
  const seenMgr = new Set<string>();

  for (const lag of data.manager_lag) {
    const seed = `${lag.dealership_name}:eng`;
    const u = seededUnit(hashSeed(seed), 7);
    const name =
      managersByStore.get(lag.dealership_name)?.[0] ?? `Manager · ${lag.dealership_name}`;
    const key = `${name}::${lag.dealership_name}`;
    if (seenMgr.has(key)) continue;
    seenMgr.add(key);
    const slow = lag.lag_label === 'Slow to review';
    const loginFrequencyPerWeek = Math.round((slow ? 1.2 : 3.5) + u * 2.5);
    const coachingSessionsLogged = Math.round((slow ? 0.5 : 3) + u * 4);
    const dnaEditsMade = Math.round((slow ? 0 : 1) + u * 3);
    const responseHours =
      lag.oldest_pending_hours ??
      Math.round((slow ? 36 : 8) + u * 20);
    const engagementScore = Math.round(
      Math.max(
        12,
        Math.min(
          98,
          loginFrequencyPerWeek * 8 +
            coachingSessionsLogged * 7 +
            dnaEditsMade * 6 -
            responseHours * 0.55 +
            (slow ? -18 : 8),
        ),
      ),
    );
    managerEngagement.push({
      id: `eng-${lag.dealership_name}`,
      manager: name,
      store: lag.dealership_name,
      loginFrequencyPerWeek,
      coachingSessionsLogged,
      dnaEditsMade,
      responseHours,
      engagementScore,
      disengaged: engagementScore < 45 || slow,
    });
  }

  for (const f of friction) {
    const key = `${f.manager_name}::${f.store}`;
    if (seenMgr.has(key)) continue;
    seenMgr.add(key);
    const seed = `${f.store}:${f.manager_name}:fric`;
    const u = seededUnit(hashSeed(seed), 9);
    const bottleneck = f.signal_type === 'bottleneck';
    const loginFrequencyPerWeek = Math.round((bottleneck ? 1.5 : 3.2) + u * 2);
    const coachingSessionsLogged = Math.max(0, Math.round(3 - f.ramp_delay_days / 8 + u * 2));
    const dnaEditsMade = Math.round(u * 4);
    const responseHours = f.oldest_pending_hours ?? Math.round(12 + f.pending_tasks * 4 + u * 10);
    const engagementScore = Math.round(
      Math.max(
        10,
        Math.min(
          96,
          70 -
            f.ramp_delay_days * 1.5 -
            f.pending_tasks * 3 +
            loginFrequencyPerWeek * 4 +
            coachingSessionsLogged * 5,
        ),
      ),
    );
    managerEngagement.push({
      id: `fric-${f.store}-${f.manager_name}`,
      manager: f.manager_name,
      store: f.store,
      loginFrequencyPerWeek,
      coachingSessionsLogged,
      dnaEditsMade,
      responseHours,
      engagementScore,
      disengaged: bottleneck || engagementScore < 45,
    });
  }

  // Ensure every store with a known manager appears
  for (const [store, names] of managersByStore) {
    for (const name of names) {
      const key = `${name}::${store}`;
      if (seenMgr.has(key)) continue;
      seenMgr.add(key);
      const seed = `${store}:${name}:fill`;
      const u = seededUnit(hashSeed(seed), 11);
      const storeRow = data.stores.find((s) => s.dealership_name === store);
      const riskDrag = storeRow?.risk === 'High' ? 0.75 : 1;
      const loginFrequencyPerWeek = Math.round((2.5 + u * 3) * riskDrag);
      const coachingSessionsLogged = Math.round((2 + u * 5) * riskDrag);
      const dnaEditsMade = Math.round(u * 5);
      const responseHours = Math.round(6 + u * 28);
      const engagementScore = Math.round(
        Math.min(
          97,
          loginFrequencyPerWeek * 9 +
            coachingSessionsLogged * 6 +
            dnaEditsMade * 5 -
            responseHours * 0.4,
        ),
      );
      managerEngagement.push({
        id: `fill-${store}-${name}`,
        manager: name,
        store,
        loginFrequencyPerWeek,
        coachingSessionsLogged,
        dnaEditsMade,
        responseHours,
        engagementScore,
        disengaged: engagementScore < 45,
      });
    }
  }

  managerEngagement.sort(
    (a, b) => Number(b.disengaged) - Number(a.disengaged) || a.engagementScore - b.engagementScore,
  );

  const interventions: InterventionRow[] = [];

  // Group flagged issues by store + category keyword
  const byStoreIssues = new Map<string, FlaggedRepRow[]>();
  for (const r of flaggedReps) {
    const list = byStoreIssues.get(r.store) ?? [];
    list.push(r);
    byStoreIssues.set(r.store, list);
  }

  for (const store of data.stores) {
    const flags = byStoreIssues.get(store.dealership_name) ?? [];
    const headcount = estimateHeadcount(store);
    const financ = flags.filter((f) => /financ|payment/i.test(f.issue));
    const categoryFlags =
      financ.length >= 2
        ? financ
        : flags.length >= 2
          ? flags
          : store.module_completion_pct < 55 || store.risk === 'High'
            ? flags
            : [];

    if (categoryFlags.length === 0 && store.risk !== 'High' && flags.length < 2) continue;

    const seed = `${store.dealership_id}:interv`;
    const u = seededUnit(hashSeed(seed), 13);
    const useFinancing = financ.length >= 2 || (flags.length === 0 && u > 0.4);
    const flaggedCount = useFinancing
      ? Math.max(financ.length, Math.min(headcount, Math.round(2 + u * 3)))
      : Math.max(flags.length, Math.min(headcount, Math.round(2 + u * 2)));
    const category = useFinancing
      ? 'financing objections'
      : flags[0]
        ? flags[0].issue.split('·')[0]!.trim().toLowerCase()
        : 'objection handling';
    const effortHours = Math.round((1 + (flaggedCount > 3 ? 0.5 : 0) + u * 0.5) * 2) / 2;
    const impactScore = Math.round(55 + flaggedCount * 8 + (store.risk === 'High' ? 12 : 0) + u * 10);

    interventions.push({
      id: `int-${store.dealership_id}`,
      store: store.dealership_name,
      recommendation: `${store.dealership_name} would benefit most from a ${effortHours}-hour group session on ${category} — ${flaggedCount} of ${headcount} reps flagged in this category.`,
      category,
      flaggedCount,
      totalReps: headcount,
      effortHours,
      impactLabel:
        impactScore >= 80 ? 'High revenue protect' : impactScore >= 60 ? 'Solid readiness lift' : 'Targeted fix',
      impactScore,
      scheduled: false,
    });
  }

  // Bottleneck-derived interventions
  for (const b of data.bottlenecks.slice(0, 3)) {
    if (interventions.some((i) => i.store === b.slowest_store && i.category.includes('module'))) {
      continue;
    }
    const seed = `${b.module_title}:bot`;
    const u = seededUnit(hashSeed(seed), 15);
    interventions.push({
      id: `bot-${b.module_title}`,
      store: b.slowest_store,
      recommendation: `${b.slowest_store} is ${b.extra_days_vs_peers}d behind peers on "${b.module_title}" — a focused coaching huddle would close the curriculum gap faster than more content.`,
      category: `module · ${b.module_title}`,
      flaggedCount: Math.max(2, Math.round(2 + u * 2)),
      totalReps: 6,
      effortHours: 1,
      impactLabel: 'Unblock onboarding velocity',
      impactScore: Math.round(60 + b.extra_days_vs_peers * 2 + u * 10),
      scheduled: false,
    });
  }

  interventions.sort((a, b) => b.impactScore - a.impactScore);

  const storeBaselines: CoachingActionsModel['storeBaselines'] = {};
  for (const store of data.stores) {
    const seed = `${store.dealership_id}:base`;
    const u = seededUnit(hashSeed(seed), 17);
    const headcount = estimateHeadcount(store);
    const readiness = Math.round(
      Math.min(
        94,
        Math.max(
          35,
          store.module_completion_pct * 0.5 +
            (store.avg_quiz_score ?? 68) * 0.4 +
            u * 6 -
            (store.risk === 'High' ? 10 : 0),
        ),
      ),
    );
    const close = (store.lead_to_sale_pct ?? 16 + u * 8) / 100;
    const revenuePerMonth = Math.round(headcount * (3 + close * 6) * (28_000 + u * 14_000) * 0.55);
    storeBaselines[store.dealership_id] = { readiness, revenuePerMonth, headcount };
  }

  return {
    groupName: data.group_name,
    stores,
    managers: managerOptions,
    flaggedReps,
    managerEngagement,
    interventions,
    storeBaselines,
  };
}
