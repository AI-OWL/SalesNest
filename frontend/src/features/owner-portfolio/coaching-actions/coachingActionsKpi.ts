import type { OwnerKpiGroup, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';
import type {
  CoachingActionsModel,
  FlaggedRepRow,
  InterventionRow,
  ManagerEngagementRow,
} from './model';

export type CoachingActionsKpiKind = 'flagged' | 'critical' | 'managers' | 'suggestions';

export type CoachingScope = {
  branchName: string | null;
};

export type CoachingActionsKpiTotals = {
  scopeLabel: string;
  unassignedFlags: number;
  totalFlags: number;
  assignedFlags: number;
  criticalUnassigned: number;
  highUnassigned: number;
  mediumUnassigned: number;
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
  flaggedReps: FlaggedRepRow[];
  managerEngagement: ManagerEngagementRow[];
  interventions: InterventionRow[];
} {
  const branch = scope.branchName;
  return {
    flaggedReps: scopeStore(model.flaggedReps, branch),
    managerEngagement: scopeStore(model.managerEngagement, branch),
    interventions: scopeStore(model.interventions, branch),
  };
}

export function computeCoachingActionsKpiTotals(
  model: CoachingActionsModel,
  scope: CoachingScope,
): CoachingActionsKpiTotals {
  const { flaggedReps, managerEngagement, interventions } = scopedCoachingModel(model, scope);
  const unassigned = flaggedReps.filter((r) => !r.assigned);
  const criticalUnassigned = unassigned.filter((r) => r.urgency === 'critical');
  const highUnassigned = unassigned.filter((r) => r.urgency === 'high');
  const mediumUnassigned = unassigned.filter((r) => r.urgency === 'medium');
  const disengaged = managerEngagement.filter((m) => m.disengaged);
  const openInterventions = interventions.filter((i) => !i.scheduled);
  const responseHours = managerEngagement
    .map((m) => m.responseHours)
    .filter((h): h is number => h != null);

  return {
    scopeLabel: scope.branchName ?? model.groupName,
    unassignedFlags: unassigned.length,
    totalFlags: flaggedReps.length,
    assignedFlags: flaggedReps.filter((r) => r.assigned).length,
    criticalUnassigned: criticalUnassigned.length,
    highUnassigned: highUnassigned.length,
    mediumUnassigned: mediumUnassigned.length,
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

function flagToItem(r: FlaggedRepRow): OwnerKpiListItem {
  return {
    id: r.id,
    title: r.name,
    detail: [r.store, r.issue, r.suggestedManager ? `Ask ${r.suggestedManager}` : null]
      .filter(Boolean)
      .join(' · '),
    chips: [r.urgency, r.pinpointer || null].filter(Boolean) as string[],
    trailing: r.dueDate ?? r.urgency,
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
    chips: [i.category, `${i.flaggedCount} flagged`],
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
  const unassigned = scoped.flaggedReps.filter((r) => !r.assigned);
  const critical = unassigned.filter((r) => r.urgency === 'critical');
  const high = unassigned.filter((r) => r.urgency === 'high');
  const medium = unassigned.filter((r) => r.urgency === 'medium');
  const disengaged = scoped.managerEngagement.filter((m) => m.disengaged);
  const openInterventions = scoped.interventions.filter((i) => !i.scheduled);

  switch (kind) {
    case 'flagged': {
      const groups: OwnerKpiGroup[] = [
        { title: 'Critical', count: critical.length, hint: 'Today', items: critical.map(flagToItem) },
        { title: 'High', count: high.length, hint: 'This week', items: high.map(flagToItem) },
        { title: 'Medium', count: medium.length, items: medium.map(flagToItem) },
      ].filter((g) => (g.count ?? 0) > 0);

      return {
        title: 'Unassigned flags',
        value: String(totals.unassignedFlags),
        subtitle: `${totals.scopeLabel} · no owner yet`,
        why: 'LMS flags with no manager assigned. The skill gap stays open until someone owns it.',
        listTitle: 'By urgency',
        footer: 'Assign critical flags before the next quiz window.',
        empty: 'Every flag has a manager assigned.',
        wide: unassigned.length > 6,
        stats: [
          { label: 'Unassigned', value: String(totals.unassignedFlags) },
          { label: 'In queue', value: String(totals.totalFlags), hint: `${totals.assignedFlags} assigned` },
          { label: 'Critical', value: String(totals.criticalUnassigned) },
        ],
        groups: groups.length > 0 ? groups : undefined,
        items: groups.length === 0 ? unassigned.map(flagToItem) : undefined,
      };
    }
    case 'critical':
      return {
        title: 'Critical today',
        value: String(totals.criticalUnassigned),
        subtitle: totals.scopeLabel,
        why: 'Highest-urgency flags that need an owner today.',
        listTitle: 'Critical flags',
        footer: 'Assign on Flagged Reps and confirm manager acknowledgment.',
        empty: 'No critical unassigned flags.',
        wide: critical.length > 6,
        stats: [
          { label: 'Critical', value: String(totals.criticalUnassigned) },
          { label: 'High open', value: String(totals.highUnassigned) },
          { label: 'All unassigned', value: String(totals.unassignedFlags) },
        ],
        items: critical.map(flagToItem),
      };
    case 'managers':
      return {
        title: 'Managers behind',
        value: String(totals.disengagedManagers),
        subtitle: `${totals.scopeLabel} · reviews & friction`,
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
            value: totals.avgResponseHours != null ? `${totals.avgResponseHours}h` : '—',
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
        footer: 'Schedule the store with the most flagged reps first.',
        empty: 'All suggestions are scheduled.',
        wide: openInterventions.length > 6,
        stats: [
          { label: 'Open', value: String(totals.openSuggestions) },
          { label: 'Scheduled', value: String(totals.scheduledSuggestions) },
          { label: 'Flagged reps', value: String(totals.suggestionFlaggedReps) },
        ],
        items: openInterventions.map(interventionToItem),
      };
  }
}
