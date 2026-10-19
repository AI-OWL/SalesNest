import { readinessTone } from '@/features/owner-portfolio/benchmarking/model';
import type { OwnerKpiGroup, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';
import type {
  LeaderboardsModel,
  ManagerRankRow,
  RooftopRankRow,
  SalesRepRankRow,
  UserRankRow,
} from './model';

export type LeaderboardsKpiKind = 'rooftops' | 'salesreps' | 'managers' | 'score';

export type LeaderboardsKpiTotals = {
  storeCount: number;
  topStoreName: string | null;
  topReadiness: number | null;
  belowFloorStores: number;
  rooftopsWithPractice: number;
  salesRepCount: number;
  repsReady: number;
  repsWatch: number;
  repsAtRisk: number;
  topRepQuiz: number | null;
  managerCount: number;
  managersDisengaged: number;
  pendingReviews: number;
  usersWithScore: number;
  topUserScore: number | null;
  scoreSpread: number | null;
  skillGapStores: number;
  rampStores: number;
  avgCompletion: number | null;
  avgRepScore: number | null;
  practiceHoursTotal: number | null;
};

export function computeLeaderboardsKpiTotals(model: LeaderboardsModel): LeaderboardsKpiTotals {
  const topRoof =
    [...model.rooftops].sort(
      (a, b) => (b.readinessAvg ?? -1) - (a.readinessAvg ?? -1),
    )[0] ?? null;
  const belowFloor = model.rooftops.filter(
    (r) => r.readinessAvg != null && r.readinessAvg < 40,
  ).length;
  const repsReady = model.salesReps.filter((r) => r.band === 'green').length;
  const repsWatch = model.salesReps.filter((r) => r.band === 'yellow').length;
  const repsAtRisk = model.salesReps.filter((r) => r.band === 'red').length;
  const quizScores = model.salesReps
    .map((r) => r.quizScore)
    .filter((n): n is number => n != null);
  const userScores = model.users.map((u) => u.score).filter((n): n is number => n != null);
  const skillGapStores = model.skillCallouts.filter((c) => c.weakest != null).length;

  return {
    storeCount: model.storeCount,
    topStoreName: topRoof?.store ?? null,
    topReadiness: topRoof?.readinessAvg ?? null,
    belowFloorStores: belowFloor,
    rooftopsWithPractice: model.rooftops.filter((r) => (r.practiceHours ?? 0) > 0).length,
    salesRepCount: model.salesReps.length,
    repsReady,
    repsWatch,
    repsAtRisk,
    topRepQuiz: quizScores.length ? Math.max(...quizScores) : null,
    managerCount: model.managers.length,
    managersDisengaged: model.managers.filter((m) => m.disengaged).length,
    pendingReviews: model.managers.reduce((n, m) => n + m.pendingReviews, 0),
    usersWithScore: userScores.length,
    topUserScore: userScores.length ? Math.max(...userScores) : null,
    scoreSpread:
      userScores.length >= 2
        ? Math.max(...userScores) - Math.min(...userScores)
        : null,
    skillGapStores,
    rampStores: model.rampByStore.length,
    avgCompletion: model.portfolio.avgCompletion,
    avgRepScore: model.portfolio.avgRepScore,
    practiceHoursTotal: model.portfolio.practiceHoursTotal,
  };
}

function rooftopItem(r: RooftopRankRow): OwnerKpiListItem {
  return {
    id: r.id,
    title: r.store,
    detail: [r.brand, r.risk, r.activeHires ? `${r.activeHires} ramping` : null]
      .filter(Boolean)
      .join(' · '),
    chips: [
      r.readinessAvg != null ? `Ready ${r.readinessAvg}` : 'Gathering',
      `${r.moduleCompletionPct}% modules`,
      r.practiceHours != null ? `${r.practiceHours}h practice` : null,
    ].filter(Boolean) as string[],
    trailing:
      r.readinessAvg != null ? `Rank ${r.rank} · ${r.readinessAvg}` : `Rank ${r.rank}`,
  };
}

function repItem(r: SalesRepRankRow): OwnerKpiListItem {
  return {
    id: r.id,
    title: r.name,
    detail: [
      r.store,
      `${r.band} band`,
      r.pinpointer || r.weakSkills.slice(0, 2).join(', ') || null,
    ]
      .filter(Boolean)
      .join(' · '),
    trailing: r.quizScore != null ? `Rank ${r.rank} · quiz ${r.quizScore}` : `Rank ${r.rank}`,
  };
}

function managerItem(r: ManagerRankRow): OwnerKpiListItem {
  return {
    id: r.id,
    title: r.name,
    detail: [r.store, r.lagLabel, r.disengaged ? 'Disengaged' : null].filter(Boolean).join(' · '),
    trailing: `${r.pendingReviews} pending · rank ${r.rank}`,
  };
}

function userItem(r: UserRankRow): OwnerKpiListItem {
  return {
    id: r.id,
    title: r.name,
    detail: `${r.store} · ${r.role}${r.detail ? ` · ${r.detail}` : ''}`,
    trailing: r.score != null ? `Rank ${r.rank} · ${r.score}` : `Rank ${r.rank}`,
  };
}

export function buildLeaderboardsKpiDrawerReport(
  kind: LeaderboardsKpiKind,
  model: LeaderboardsModel,
): {
  title: string;
  value: string;
  subtitle: string;
  why: string;
  listTitle: string;
  footer: string;
  empty: string;
  stats: OwnerKpiStat[];
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  wide: boolean;
} {
  const totals = computeLeaderboardsKpiTotals(model);

  switch (kind) {
    case 'rooftops': {
      const lagging = model.rooftops.filter(
        (r) => readinessTone(r.readinessAvg) === 'red' || readinessTone(r.readinessAvg) === 'amber',
      );
      const groups: OwnerKpiGroup[] = [
        {
          title: 'Below floor',
          count: totals.belowFloorStores,
          hint: 'Readiness under 40',
          items: model.rooftops
            .filter((r) => r.readinessAvg != null && r.readinessAvg < 40)
            .map(rooftopItem),
        },
        {
          title: 'Watch band',
          count: lagging.length - totals.belowFloorStores,
          items: lagging
            .filter((r) => r.readinessAvg != null && r.readinessAvg >= 40)
            .map(rooftopItem),
        },
      ].filter((g) => (g.count ?? 0) > 0);

      return {
        title: 'Rooftops by rank',
        value: String(totals.storeCount),
        subtitle: model.groupName,
        why: 'LMS completion and quiz readiness. Not CRM close rate.',
        listTitle: 'Full ranked list',
        footer: 'Open Branches insight for skill gaps and ramp leaders.',
        empty: 'No rooftops in this group yet.',
        wide: model.rooftops.length > 8,
        stats: [
          {
            label: 'Leader',
            value: totals.topReadiness != null ? String(totals.topReadiness) : '—',
            hint: totals.topStoreName ?? undefined,
          },
          { label: 'Below 40', value: String(totals.belowFloorStores) },
          {
            label: 'Avg completion',
            value: totals.avgCompletion != null ? `${totals.avgCompletion}%` : '—',
          },
        ],
        groups: groups.length > 0 ? groups : undefined,
        items: groups.length === 0 ? model.rooftops.map(rooftopItem) : undefined,
      };
    }
    case 'salesreps': {
      const groups: OwnerKpiGroup[] = [
        {
          title: 'Ready',
          count: totals.repsReady,
          items: model.salesReps.filter((r) => r.band === 'green').map(repItem),
        },
        {
          title: 'Watch',
          count: totals.repsWatch,
          items: model.salesReps.filter((r) => r.band === 'yellow').map(repItem),
        },
        {
          title: 'At risk',
          count: totals.repsAtRisk,
          items: model.salesReps.filter((r) => r.band === 'red').map(repItem),
        },
      ].filter((g) => (g.count ?? 0) > 0);

      return {
        title: 'Sales reps by rank',
        value: String(totals.salesRepCount),
        subtitle: model.groupName,
        why: 'Quiz score and readiness band. Weak skills show what to coach.',
        listTitle: 'Ranked reps',
        footer: 'Tap a rep in the table for the full readiness report.',
        empty: 'Not enough quiz attempts to rank reps yet.',
        wide: model.salesReps.length > 8,
        stats: [
          { label: 'Ready', value: String(totals.repsReady) },
          { label: 'At risk', value: String(totals.repsAtRisk) },
          {
            label: 'Top quiz',
            value: totals.topRepQuiz != null ? String(totals.topRepQuiz) : '—',
          },
        ],
        groups: groups.length > 0 ? groups : undefined,
        items: groups.length === 0 ? model.salesReps.map(repItem) : undefined,
      };
    }
    case 'managers': {
      const disengaged = model.managers.filter((m) => m.disengaged);
      const engaged = model.managers.filter((m) => !m.disengaged);
      const groups: OwnerKpiGroup[] = [
        {
          title: 'Disengaged',
          count: disengaged.length,
          hint: 'Coaching blocked',
          items: disengaged.map(managerItem),
        },
        {
          title: 'On track',
          count: engaged.length,
          items: engaged.map(managerItem),
        },
      ].filter((g) => (g.count ?? 0) > 0);

      return {
        title: 'Managers by engagement',
        value: String(totals.managerCount),
        subtitle: model.groupName,
        why: 'Review lag and queue depth. Disengaged means flags sit unassigned.',
        listTitle: 'Ranked managers',
        footer: 'Clear the longest pending review queue first.',
        empty: 'No store managers on record yet.',
        wide: model.managers.length > 8,
        stats: [
          { label: 'Disengaged', value: String(totals.managersDisengaged) },
          { label: 'Pending reviews', value: String(totals.pendingReviews) },
          {
            label: 'Avg engagement',
            value:
              model.managers.length > 0
                ? String(
                    Math.round(
                      model.managers.reduce((s, m) => s + (m.engagementScore ?? 0), 0) /
                        model.managers.length,
                    ),
                  )
                : '—',
          },
        ],
        groups: groups.length > 0 ? groups : undefined,
        items: groups.length === 0 ? model.managers.map(managerItem) : undefined,
      };
    }
    case 'score': {
      return {
        title: 'Portfolio session quality',
        value: totals.avgRepScore != null ? String(totals.avgRepScore) : '—',
        subtitle: model.groupName,
        why: 'Blended quiz and Hatch activity across managers and reps.',
        listTitle: 'Users by composite score',
        footer: 'Compare Users tab for role mix and weak-skill callouts.',
        empty: 'Scores appear after quizzes and manager reviews.',
        wide: model.users.length > 8,
        stats: [
          {
            label: 'With score',
            value: String(totals.usersWithScore),
            hint: `${model.users.length} people`,
          },
          {
            label: 'Top score',
            value: totals.topUserScore != null ? String(totals.topUserScore) : '—',
          },
          {
            label: 'Practice hours',
            value:
              totals.practiceHoursTotal != null ? `${totals.practiceHoursTotal}h` : '—',
            hint:
              totals.rooftopsWithPractice > 0
                ? `${totals.rooftopsWithPractice} stores`
                : undefined,
          },
          {
            label: 'Skill gaps',
            value: String(totals.skillGapStores),
            hint: totals.rampStores > 0 ? `${totals.rampStores} ramp cohorts` : undefined,
          },
        ],
        items: model.users.map(userItem),
      };
    }
  }
}
