import type {
  PeopleReadinessModel,
  RampRepRow,
  ReadinessBand,
  RepReadinessRow,
} from './model';
import type { OwnerKpiGroup, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';

export type PeopleReadinessKpiKind = 'ready' | 'watch' | 'at_risk' | 'bench';

export type ReadinessMix = {
  green: number;
  yellow: number;
  red: number;
  total: number;
};

export type PeopleReadinessKpiTotals = {
  mix: ReadinessMix;
  greenPct: number;
  yellowPct: number;
  redPct: number;
  scopeLabel: string;
  avgQuizGreen: number | null;
  avgQuizAll: number | null;
  greenNoWeakObjections: number;
  yellowNoQuiz: number;
  redWeakObjections: number;
  redLowestQuiz: number | null;
  benchExposureStores: number;
  benchCritical: number;
  benchHigh: number;
  keyRepsAtRisk: number;
  rampBehind: number;
  rampActive: number;
  turnoverElevated: number;
  confidenceFlagged: number;
  signalReps: number;
};

function pct(n: number, total: number): number {
  return total ? Math.round((n / total) * 100) : 0;
}

function avgQuiz(reps: RepReadinessRow[]): number | null {
  const scores = reps.map((r) => r.quizScore).filter((s): s is number => s != null);
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

export function scopedReps(model: PeopleReadinessModel): RepReadinessRow[] {
  const branch = model.activeBranch?.name;
  if (branch) return model.reps.filter((r) => r.store === branch);
  return model.reps;
}

export function resolveReadinessMix(model: PeopleReadinessModel): ReadinessMix {
  if (model.activeBranch?.name) {
    const reps = scopedReps(model);
    return {
      green: reps.filter((r) => r.band === 'green').length,
      yellow: reps.filter((r) => r.band === 'yellow').length,
      red: reps.filter((r) => r.band === 'red').length,
      total: reps.length,
    };
  }
  const m = model.portfolioMix;
  return {
    green: m.green,
    yellow: m.yellow,
    red: m.red,
    total: m.total,
  };
}

function scopeStore<T extends { store: string }>(rows: T[], branchName: string | null): T[] {
  if (!branchName) return rows;
  return rows.filter((r) => r.store === branchName);
}

function isRampBehind(r: RampRepRow, historicalDays: number | null): boolean {
  if (r.actualDaysToCert != null) return r.actualDaysToCert > r.projectedDaysToCert;
  const target = historicalDays && historicalDays > 0 ? historicalDays : 60;
  return r.projectedDaysToCert > target && r.readinessScore < 55;
}

const TURNOVER_ELEVATED = 55;

export function computePeopleReadinessKpiTotals(model: PeopleReadinessModel): PeopleReadinessKpiTotals {
  const mix = resolveReadinessMix(model);
  const reps = scopedReps(model);
  const branch = model.activeBranch?.name ?? null;
  const greenReps = reps.filter((r) => r.band === 'green');
  const yellowReps = reps.filter((r) => r.band === 'yellow');
  const redReps = reps.filter((r) => r.band === 'red');

  const benchRows = scopeStore(model.bench, branch);
  const benchCritical = benchRows.filter((b) => b.severity === 'critical').length;
  const benchHigh = benchRows.filter((b) => b.severity === 'high').length;
  const keyRepsAtRisk = benchRows.reduce((n, b) => n + (b.keyRepsAtRisk?.length ?? 0), 0);

  const rampRows = scopeStore(model.rampReps, branch);
  const rampBehind = rampRows.filter((r) =>
    isRampBehind(r, model.historicalAvgDaysToCert),
  ).length;

  const turnoverRows = scopeStore(model.turnover, branch);
  const turnoverElevated = turnoverRows.filter((t) => t.riskScore >= TURNOVER_ELEVATED).length;

  const confidenceRows = scopeStore(model.confidenceGap, branch);
  const confidenceFlagged = confidenceRows.filter((c) => c.flagged).length;

  const redQuizzes = redReps.map((r) => r.quizScore).filter((s): s is number => s != null);

  return {
    mix,
    greenPct: pct(mix.green, mix.total),
    yellowPct: pct(mix.yellow, mix.total),
    redPct: pct(mix.red, mix.total),
    scopeLabel: branch ?? model.groupName,
    avgQuizGreen: avgQuiz(greenReps),
    avgQuizAll: avgQuiz(reps),
    greenNoWeakObjections: greenReps.filter((r) => r.weakObjectionCategories.length === 0).length,
    yellowNoQuiz: yellowReps.filter((r) => r.quizScore == null).length,
    redWeakObjections: redReps.filter((r) => r.weakObjectionCategories.length > 0).length,
    redLowestQuiz: redQuizzes.length ? Math.min(...redQuizzes) : null,
    benchExposureStores: benchCritical + benchHigh,
    benchCritical,
    benchHigh,
    keyRepsAtRisk,
    rampBehind,
    rampActive: rampRows.length,
    turnoverElevated,
    confidenceFlagged,
    signalReps: reps.filter((r) => r.source === 'signal').length,
  };
}

function repToRow(r: RepReadinessRow): OwnerKpiListItem {
  return {
    id: r.id,
    title: r.name,
    detail: [r.pinpointer, r.weakObjectionCategories.slice(0, 2).join(', ') || null]
      .filter(Boolean)
      .join(' · '),
    trailing: r.quizScore != null ? `Quiz ${r.quizScore}` : 'No quiz yet',
  };
}

function repsByBand(reps: RepReadinessRow[], band: ReadinessBand): OwnerKpiListItem[] {
  return reps.filter((r) => r.band === band).map(repToRow);
}

export function buildPeopleReadinessKpiDrawerReport(
  kind: PeopleReadinessKpiKind,
  model: PeopleReadinessModel,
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
  const totals = computePeopleReadinessKpiTotals(model);
  const reps = scopedReps(model);
  const branch = model.activeBranch?.name ?? null;
  const scope = totals.scopeLabel;

  switch (kind) {
    case 'ready': {
      const items = repsByBand(reps, 'green');
      return {
        title: 'Floor ready',
        value: `${totals.greenPct}%`,
        subtitle: `${scope} · LMS readiness`,
        why: 'Green band: quiz and modules clear for solo floor time.',
        listTitle: 'Ready reps',
        footer: 'Use Bench Strength if key roles still look thin.',
        empty: 'No green reps yet. Scores appear after Hatch attempts.',
        wide: items.length > 6,
        stats: [
          { label: 'In band', value: String(totals.mix.green), hint: `${totals.greenPct}% of ${totals.mix.total}` },
          {
            label: 'Avg quiz',
            value: totals.avgQuizGreen != null ? String(totals.avgQuizGreen) : '—',
            hint: totals.avgQuizAll != null ? `All reps ${totals.avgQuizAll}` : undefined,
          },
          {
            label: 'Clean objections',
            value: String(totals.greenNoWeakObjections),
            hint: 'No weak categories',
          },
        ],
        items,
      };
    }
    case 'watch': {
      const items = repsByBand(reps, 'yellow');
      return {
        title: 'Watch this week',
        value: String(totals.mix.yellow),
        subtitle: `${scope} · coach before they slip`,
        why: 'Yellow: enrolled but not floor ready. Pinpoint coaching now.',
        listTitle: 'Watch-list reps',
        footer: 'Assign a pinpointer on Coaching & Actions this week.',
        empty: 'No yellow reps. Everyone is ready or already at risk.',
        wide: items.length > 6,
        stats: [
          { label: 'Share of roster', value: `${totals.yellowPct}%` },
          { label: 'No quiz yet', value: String(totals.yellowNoQuiz) },
          { label: 'LMS signals', value: String(totals.signalReps), hint: 'Measured vs estimate' },
        ],
        items,
      };
    }
    case 'at_risk': {
      const items = repsByBand(reps, 'red');
      return {
        title: 'At risk: coach now',
        value: String(totals.mix.red),
        subtitle: `${scope} · no solo floor time`,
        why: 'Red: failing or stalled. Coach before the next quiz cycle.',
        listTitle: 'At-risk reps',
        footer: 'Start with reps who have weak objections and low quiz scores.',
        empty: 'No red reps. Keep weekly coaching so watch reps do not slip.',
        wide: items.length > 6,
        stats: [
          { label: 'Share of roster', value: `${totals.redPct}%` },
          { label: 'Weak objections', value: String(totals.redWeakObjections) },
          {
            label: 'Lowest quiz',
            value: totals.redLowestQuiz != null ? String(totals.redLowestQuiz) : '—',
          },
        ],
        items,
      };
    }
    case 'bench': {
      const benchRows = scopeStore(model.bench, branch)
        .filter((b) => b.severity === 'critical' || b.severity === 'high')
        .sort((a, b) => (a.severity === 'critical' ? 0 : 1) - (b.severity === 'critical' ? 0 : 1));
      const groups: OwnerKpiGroup[] = [
        {
          title: 'Critical coverage',
          count: totals.benchCritical,
          hint: 'No backup ready',
          items: benchRows
            .filter((b) => b.severity === 'critical')
            .map((b) => ({
              id: b.store,
              title: b.store,
              detail: [b.riskFlag, `${b.keyRepsAtRisk.length} key at risk`].join(' · '),
              trailing: `${b.backupReadyCount} backup`,
            })),
        },
        {
          title: 'High exposure',
          count: totals.benchHigh,
          items: benchRows
            .filter((b) => b.severity === 'high')
            .map((b) => ({
              id: `${b.store}-high`,
              title: b.store,
              detail: `${b.coverageGapDays}d gap · ${b.avgBackupDepth.toFixed(1)} depth`,
              trailing: b.readinessLabel,
            })),
        },
      ].filter((g) => (g.count ?? 0) > 0);

      return {
        title: 'Bench & ramp pressure',
        value: String(totals.benchExposureStores),
        subtitle: `${scope} · stores with thin backup`,
        why: 'Critical or high bench exposure, plus new hires behind cert pace.',
        listTitle: 'Stores',
        footer: 'Open Bench Strength and New Hire Ramp for role-level detail.',
        empty: 'No critical bench gaps in this scope.',
        wide: benchRows.length > 4,
        stats: [
          { label: 'Critical', value: String(totals.benchCritical) },
          { label: 'Key reps at risk', value: String(totals.keyRepsAtRisk) },
          {
            label: 'Ramp behind',
            value: String(totals.rampBehind),
            hint: totals.rampActive ? `${totals.rampActive} new hires` : undefined,
          },
          {
            label: 'Turnover watch',
            value: String(totals.turnoverElevated),
            hint: `Score ≥ ${TURNOVER_ELEVATED}`,
          },
        ],
        groups: groups.length > 0 ? groups : undefined,
        items:
          groups.length === 0
            ? [
                ...(totals.rampBehind > 0
                  ? scopeStore(model.rampReps, branch)
                      .filter((r) => isRampBehind(r, model.historicalAvgDaysToCert))
                      .slice(0, 8)
                      .map((r) => ({
                        id: r.id,
                        title: r.name,
                        detail: `${r.store} · module ${r.currentModule}/${r.totalModules}`,
                        trailing: `${r.projectedDaysToCert}d proj`,
                      }))
                  : []),
              ]
            : undefined,
      };
    }
  }
}
