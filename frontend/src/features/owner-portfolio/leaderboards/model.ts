/**
 * Owner Leaderboards — ranks rooftops and people from live owner APIs.
 * Honesty: unavailable metrics stay null; never invent CRM GP or practice hours.
 */

import type {
  FingerprintData,
  OwnerDashboard,
  StoreRow,
} from '@/features/owner-portfolio/api';
import type { CoachingActionsModel } from '@/features/owner-portfolio/coaching-actions/model';
import type { PeopleReadinessModel } from '@/features/owner-portfolio/people-readiness/model';
import type { ObjectionHeatmap, TrainingDna } from '@/features/owner-portfolio/training-dna/api';
import {
  readinessTone,
  type StoreLeaderboardRow,
} from '@/features/owner-portfolio/benchmarking/model';

export { readinessTone };

export function formatMoneyShort(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${sign}$${Math.round(abs)}`;
}

export type AudienceTab = 'branches' | 'managers' | 'salesreps' | 'users';

export type BranchInsightId = 'rooftops' | 'skill-gaps' | 'ramp' | 'training-roi';

export type RooftopRankRow = StoreLeaderboardRow & {
  rank: number;
  /** Aggregated voice / roleplay practice minutes when fingerprint time exists. */
  practiceHours: number | null;
};

export type SkillGapCallout = {
  storeId: string;
  storeName: string;
  strongest: string | null;
  weakest: string | null;
  strongPass: number | null;
  weakPass: number | null;
};

export type RampStoreRow = {
  store: string;
  hireCount: number;
  avgDaysToFloor: number | null;
  medianDaysToFloor: number | null;
  avgReadiness: number | null;
  onTrackPct: number | null;
};

export type TrainingRoiRow = {
  id: string;
  store: string;
  brand: string;
  trainingCompletionPct: number;
  avgRepScore: number | null;
  closeRate: number | null;
  /** Gross profit proxy — null until CRM feed exists. */
  grossProfitPerVehicle: number | null;
  /** Showroom appointments — null until CRM feed exists. */
  showroomAppointments: number | null;
  /** Simple training×close composite for ranking when both exist. */
  roiIndex: number | null;
};

export type ManagerRankRow = {
  id: string;
  name: string;
  store: string;
  rank: number;
  pendingReviews: number;
  responseHours: number | null;
  engagementScore: number | null;
  disengaged: boolean;
  lagLabel: string | null;
  friction: string | null;
};

export type SalesRepRankRow = {
  id: string;
  name: string;
  store: string;
  region: string;
  rank: number;
  band: 'green' | 'yellow' | 'red';
  quizScore: number | null;
  tenureDays: number;
  weakSkills: string[];
  pinpointer: string;
};

export type UserRankRow = {
  id: string;
  name: string;
  store: string;
  role: 'manager' | 'salesrep' | 'user';
  rank: number;
  score: number | null;
  detail: string;
};

export type LeaderboardsModel = {
  groupName: string;
  storeCount: number;
  rooftops: RooftopRankRow[];
  skillHeatmap: ObjectionHeatmap | null;
  skillCallouts: SkillGapCallout[];
  rampByStore: RampStoreRow[];
  trainingRoi: TrainingRoiRow[];
  managers: ManagerRankRow[];
  salesReps: SalesRepRankRow[];
  users: UserRankRow[];
  portfolio: {
    avgCompletion: number | null;
    avgRepScore: number | null;
    avgRampDays: number | null;
    practiceHoursTotal: number | null;
  };
};

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1]! + sorted[mid]!) / 2
    : sorted[mid]!;
}

function readinessForStore(store: StoreRow, signals: FingerprintData['rep_readiness']): number | null {
  const storeSignals = signals.filter((s) => s.store === store.dealership_name);
  const quizScores = storeSignals
    .map((s) => s.quiz_score)
    .filter((q): q is number => q != null);
  if (quizScores.length > 0) {
    const quiz = avg(quizScores)!;
    return Math.round(quiz * 0.55 + store.module_completion_pct * 0.45);
  }
  if (store.avg_quiz_score != null) {
    return Math.round(store.avg_quiz_score * 0.55 + store.module_completion_pct * 0.45);
  }
  return store.module_completion_pct > 0 ? Math.round(store.module_completion_pct) : null;
}

function practiceHoursByStore(
  signals: FingerprintData['rep_readiness'],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of signals) {
    const hours = (s.time_spent_minutes || 0) / 60;
    map.set(s.store, (map.get(s.store) ?? 0) + hours);
  }
  return map;
}

function buildSkillCallouts(heatmap: ObjectionHeatmap | null): SkillGapCallout[] {
  if (!heatmap || heatmap.stores.length === 0) return [];
  return heatmap.stores.map((store) => {
    let strongest: string | null = null;
    let weakest: string | null = null;
    let strongPass: number | null = null;
    let weakPass: number | null = null;
    for (const row of heatmap.rows) {
      const cell = row.cells.find((c) => c.store_id === store.id);
      if (!cell || cell.pass_rate == null || cell.level === 'insufficient') continue;
      if (strongPass == null || cell.pass_rate > strongPass) {
        strongPass = cell.pass_rate;
        strongest = row.name;
      }
      if (weakPass == null || cell.pass_rate < weakPass) {
        weakPass = cell.pass_rate;
        weakest = row.name;
      }
    }
    return {
      storeId: store.id,
      storeName: store.name,
      strongest,
      weakest,
      strongPass,
      weakPass,
    };
  });
}

export function buildLeaderboardsModel(input: {
  dashboard: OwnerDashboard;
  people: PeopleReadinessModel;
  coaching: CoachingActionsModel | null;
  trainingDna: TrainingDna | null;
}): LeaderboardsModel {
  const { dashboard, people, coaching, trainingDna } = input;
  const signals =
    dashboard.fingerprints?.rep_readiness ?? ([] as FingerprintData['rep_readiness']);
  const practiceMap = practiceHoursByStore(signals);
  const corrByStore = new Map(dashboard.correlations.map((c) => [c.store, c]));

  const rooftopBase = dashboard.stores.map((store) => {
    const corr = corrByStore.get(store.dealership_name);
    const practiceRaw = practiceMap.get(store.dealership_name);
    return {
      id: store.dealership_id,
      store: store.dealership_name,
      brand: store.brand,
      readinessAvg: readinessForStore(store, signals),
      rampDays: store.avg_onboarding_days,
      turnoverRate: null as number | null,
      revenuePerRep: null as number | null,
      closeRate: corr?.lead_to_sale_pct ?? store.lead_to_sale_pct,
      moduleCompletionPct: store.module_completion_pct,
      quizAvg: store.avg_quiz_score,
      dnaCompletionPct: store.dna_completion_pct ?? null,
      risk: store.risk,
      activeHires: store.active_new_hires,
      practiceHours:
        practiceRaw != null && practiceRaw > 0 ? Math.round(practiceRaw * 10) / 10 : null,
    };
  });

  const rooftops: RooftopRankRow[] = [...rooftopBase]
    .sort((a, b) => {
      const ca = a.moduleCompletionPct;
      const cb = b.moduleCompletionPct;
      if (ca !== cb) return cb - ca;
      const qa = a.quizAvg ?? -1;
      const qb = b.quizAvg ?? -1;
      if (qa !== qb) return qb - qa;
      return a.store.localeCompare(b.store);
    })
    .map((row, i) => ({ ...row, rank: i + 1 }));

  const skillHeatmap = trainingDna?.objections?.heatmap ?? null;
  const skillCallouts = buildSkillCallouts(skillHeatmap);

  const rampGrouped = new Map<string, number[]>();
  const rampReady = new Map<string, number[]>();
  const rampOnTrack = new Map<string, { on: number; total: number }>();
  for (const r of people.rampReps) {
    const days = r.actualDaysToCert ?? r.projectedDaysToCert;
    const list = rampGrouped.get(r.store) ?? [];
    list.push(days);
    rampGrouped.set(r.store, list);
    const ready = rampReady.get(r.store) ?? [];
    ready.push(r.readinessScore);
    rampReady.set(r.store, ready);
    const track = rampOnTrack.get(r.store) ?? { on: 0, total: 0 };
    track.total += 1;
    if (r.readinessScore >= 70 || (r.actualDaysToCert != null && r.actualDaysToCert <= 45)) {
      track.on += 1;
    }
    rampOnTrack.set(r.store, track);
  }

  const rampByStore: RampStoreRow[] = [...rampGrouped.entries()]
    .map(([store, days]) => {
      const track = rampOnTrack.get(store);
      return {
        store,
        hireCount: days.length,
        avgDaysToFloor: avg(days) != null ? Math.round(avg(days)!) : null,
        medianDaysToFloor: median(days) != null ? Math.round(median(days)!) : null,
        avgReadiness:
          avg(rampReady.get(store) ?? []) != null
            ? Math.round(avg(rampReady.get(store) ?? [])!)
            : null,
        onTrackPct:
          track && track.total > 0 ? Math.round((100 * track.on) / track.total) : null,
      };
    })
    .sort((a, b) => {
      const da = a.avgDaysToFloor ?? 999;
      const db = b.avgDaysToFloor ?? 999;
      return da - db;
    });

  const trainingRoi: TrainingRoiRow[] = dashboard.stores
    .map((store) => {
      const corr = corrByStore.get(store.dealership_name);
      const close = corr?.lead_to_sale_pct ?? store.lead_to_sale_pct;
      const completion = store.module_completion_pct;
      const score = store.avg_quiz_score;
      const roiIndex =
        close != null
          ? Math.round(completion * 0.55 + close * 2.2 + (score ?? 50) * 0.25)
          : null;
      return {
        id: store.dealership_id,
        store: store.dealership_name,
        brand: store.brand,
        trainingCompletionPct: completion,
        avgRepScore: score,
        closeRate: close,
        grossProfitPerVehicle: null,
        showroomAppointments: null,
        roiIndex,
      };
    })
    .sort((a, b) => (b.roiIndex ?? -1) - (a.roiIndex ?? -1));

  const managers: ManagerRankRow[] = (coaching?.managerEngagement ?? [])
    .map((m) => ({
      id: m.id,
      name: m.manager,
      store: m.store,
      rank: 0,
      pendingReviews: m.pendingReviews,
      responseHours: m.responseHours,
      engagementScore: m.engagementScore,
      disengaged: m.disengaged,
      lagLabel: m.lagLabel,
      friction: m.frictionSignalType,
    }))
    .sort((a, b) => {
      if (a.disengaged !== b.disengaged) return a.disengaged ? 1 : -1;
      const ea = a.engagementScore ?? -1;
      const eb = b.engagementScore ?? -1;
      if (ea !== eb) return eb - ea;
      const ra = a.responseHours ?? 999;
      const rb = b.responseHours ?? 999;
      return ra - rb;
    })
    .map((row, i) => ({ ...row, rank: i + 1 }));

  const salesReps: SalesRepRankRow[] = [...people.reps]
    .sort((a, b) => {
      const qa = a.quizScore ?? -1;
      const qb = b.quizScore ?? -1;
      if (qa !== qb) return qb - qa;
      const bandRank = { green: 0, yellow: 1, red: 2 } as const;
      if (bandRank[a.band] !== bandRank[b.band]) return bandRank[a.band] - bandRank[b.band];
      return a.name.localeCompare(b.name);
    })
    .map((r, i) => ({
      id: r.id,
      name: r.name,
      store: r.store,
      region: r.region,
      rank: i + 1,
      band: r.band,
      quizScore: r.quizScore,
      tenureDays: r.tenureDays,
      weakSkills: r.weakObjectionCategories,
      pinpointer: r.pinpointer,
    }));

  const userPool: UserRankRow[] = [
    ...managers.map((m) => ({
      id: `mgr:${m.id}`,
      name: m.name,
      store: m.store,
      role: 'manager' as const,
      rank: 0,
      score: m.engagementScore,
      detail: m.disengaged
        ? 'Needs coaching attention'
        : m.lagLabel
          ? `Lag · ${m.lagLabel}`
          : `${m.pendingReviews} pending reviews`,
    })),
    ...salesReps.map((r) => ({
      id: `rep:${r.id}`,
      name: r.name,
      store: r.store,
      role: 'salesrep' as const,
      rank: 0,
      score: r.quizScore,
      detail:
        r.weakSkills.length > 0
          ? `Weak · ${r.weakSkills.slice(0, 2).join(', ')}`
          : r.pinpointer || `${r.band} readiness`,
    })),
  ]
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name))
    .map((row, i) => ({ ...row, rank: i + 1 }));

  const completions = rooftops.map((r) => r.moduleCompletionPct);
  const scores = rooftops.map((r) => r.quizAvg).filter((n): n is number => n != null);
  const ramps = rooftops.map((r) => r.rampDays).filter((n): n is number => n != null);
  const practice = rooftops
    .map((r) => r.practiceHours)
    .filter((n): n is number => n != null);

  return {
    groupName: dashboard.group_name || people.groupName,
    storeCount: dashboard.stores.length,
    rooftops,
    skillHeatmap,
    skillCallouts,
    rampByStore,
    trainingRoi,
    managers,
    salesReps,
    users: userPool,
    portfolio: {
      avgCompletion: avg(completions) != null ? Math.round(avg(completions)!) : null,
      avgRepScore: avg(scores) != null ? Math.round(avg(scores)!) : null,
      avgRampDays: avg(ramps) != null ? Math.round(avg(ramps)!) : null,
      practiceHoursTotal:
        practice.length > 0 ? Math.round(practice.reduce((s, n) => s + n, 0) * 10) / 10 : null,
    },
  };
}

export function rankBadgeClass(rank: number): string {
  if (rank === 1) return 'bg-[color:var(--g)]/15 text-[color:var(--g)]';
  if (rank === 2) return 'bg-[color:var(--blue)]/15 text-[color:var(--blue)]';
  if (rank === 3) return 'bg-[color:var(--a)]/15 text-[color:var(--a)]';
  return 'bg-[color:var(--s3)] text-[color:var(--t2)]';
}
