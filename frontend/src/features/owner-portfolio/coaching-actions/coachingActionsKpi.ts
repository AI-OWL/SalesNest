import type { OwnerKpiGroup, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';
import type {
  CoachingActionsModel,
  InterventionRow,
  ManagerEngagementRow,
} from './model';

export type CoachingActionsKpiKind = 'pending' | 'managers' | 'suggestions';

export type CoachingScope = {
  branchName: string | null;
};

export type CoachingActionsKpiTotals = {
  scopeLabel: string;
  disengagedManagers: number;
  managerCount: number;
  pendingReviews: number;
  disengagedPending: number;
  openSuggestions: number;
  scheduledSuggestions: number;
  suggestionFlaggedReps: number;
  avgResponseHours: number | null;
};

function scopeStore<T extends { store: string }>(rows: T[], branchName: string | null): T[] {
  if (!branchName) return rows;
  return rows.filter((r) => r.store === branchName);
}

export function scopedCoachingModel(
  model: CoachingActionsModel,
  scope: CoachingScope,
): {
  managerEngagement: ManagerEngagementRow[];
  interventions: InterventionRow[];
} {
  const branch = scope.branchName;
  return {
    managerEngagement: scopeStore(model.managerEngagement, branch),
    interventions: scopeStore(model.interventions, branch),
  };
}

export function computeCoachingActionsKpiTotals(
  model: CoachingActionsModel,
  scope: CoachingScope,
): CoachingActionsKpiTotals {
  const { managerEngagement, interventions } = scopedCoachingModel(model, scope);
  const disengaged = managerEngagement.filter((m) => m.disengaged);
  const openInterventions = interventions.filter((i) => !i.scheduled);
  const responseHours = managerEngagement
    .map((m) => m.responseHours)
    .filter((h): h is number => h != null);

  return {
    scopeLabel: scope.branchName ?? model.groupName,
    disengagedManagers: disengaged.length,
    managerCount: managerEngagement.length,
    pendingReviews: managerEngagement.reduce((n, m) => n + m.pendingReviews, 0),
    disengagedPending: disengaged.reduce((n, m) => n + m.pendingReviews, 0),
    openSuggestions: openInterventions.length,
    scheduledSuggestions: interventions.length - openInterventions.length,
    suggestionFlaggedReps: openInterventions.reduce((n, i) => n + i.flaggedCount, 0),
    avgResponseHours:
      responseHours.length > 0
        ? Math.round(responseHours.reduce((a, b) => a + b, 0) / responseHours.length)
        : null,
  };
}

function managerToItem(m: ManagerEngagementRow): OwnerKpiListItem {
  return {
    id: m.id,
    title: m.manager,
    detail: [m.store, m.frictionSignalType, m.lagLabel].filter(Boolean).join(' · '),
    trailing: `${m.pendingReviews} pending`,
  };
}

function interventionToItem(i: InterventionRow): OwnerKpiListItem {
  return {
    id: i.id,
    title: i.store,
    detail: [i.recommendation, i.impactLabel].filter(Boolean).join(' · '),
    chips: [i.category, `${i.flaggedCount} learners`],
    trailing: i.scheduled ? 'Scheduled' : 'Open',
  };
}

export function buildCoachingActionsKpiDrawerReport(
  kind: CoachingActionsKpiKind,
  model: CoachingActionsModel,
  scope: CoachingScope,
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
  const totals = computeCoachingActionsKpiTotals(model, scope);
  const scoped = scopedCoachingModel(model, scope);
  const withQueue = scoped.managerEngagement
    .filter((m) => m.pendingReviews > 0)
    .slice()
    .sort((a, b) => b.pendingReviews - a.pendingReviews);
  const disengaged = scoped.managerEngagement.filter((m) => m.disengaged);
  const openInterventions = scoped.interventions.filter((i) => !i.scheduled);

  switch (kind) {
    case 'pending':
      return {
        title: 'Pending reviews',
        value: String(totals.pendingReviews),
        subtitle: totals.scopeLabel,
        why: 'Learner work waiting on a manager in this scope.',
        listTitle: 'Managers with backlog',
        footer: 'Open Manager Engagement and clear the longest queues first.',
        empty: 'No pending reviews in queue.',
        wide: withQueue.length > 6,
        stats: [
          { label: 'Pending', value: String(totals.pendingReviews) },
          { label: 'Managers', value: String(withQueue.length) },
          {
            label: 'Avg response',
            value: totals.avgResponseHours != null ? `${totals.avgResponseHours}h` : 'n/a',
          },
        ],
        items: withQueue.map(managerToItem),
      };
    case 'managers':
      return {
        title: 'Managers behind',
        value: String(totals.disengagedManagers),
        subtitle: `${totals.scopeLabel} · reviews and friction`,
        why: 'Slow reviews or disengagement signals. Coaching hours sit in queue.',
        listTitle: 'Disengaged managers',
        footer: 'Clear the longest pending review queue first.',
        empty: 'No disengagement signals right now.',
        wide: disengaged.length > 6,
        stats: [
          { label: 'Disengaged', value: String(totals.disengagedManagers) },
          { label: 'Pending reviews', value: String(totals.pendingReviews) },
          {
            label: 'Avg response',
            value: totals.avgResponseHours != null ? `${totals.avgResponseHours}h` : 'n/a',
          },
        ],
        items: disengaged.map(managerToItem),
      };
    case 'suggestions':
      return {
        title: 'Open suggestions',
        value: String(totals.openSuggestions),
        subtitle: `${totals.scopeLabel} · store interventions`,
        why: 'Recommended actions not scheduled yet.',
        listTitle: 'Unscheduled',
        footer: 'Open Suggested Interventions and schedule the highest impact store first.',
        empty: 'All suggestions are scheduled.',
        wide: openInterventions.length > 6,
        stats: [
          { label: 'Open', value: String(totals.openSuggestions) },
          { label: 'Scheduled', value: String(totals.scheduledSuggestions) },
          { label: 'Learners flagged', value: String(totals.suggestionFlaggedReps) },
        ],
        items: openInterventions.map(interventionToItem),
      };
  }
}
