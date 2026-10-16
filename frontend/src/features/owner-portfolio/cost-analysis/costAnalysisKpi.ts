import type { CostCourseUsageApi, CostRepUsageApi } from '@/features/owner-portfolio/api';
import type { OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';
import {
  formatMinutes,
  minutesKpiCaption,
  seatTone,
  totalMeteredMinutes,
  usagePct,
  type CostAnalysisModel,
} from './model';

export type CostAnalysisKpiKind = 'minutes' | 'seats' | 'courses' | 'sessions';

export type CostAnalysisKpiTotals = {
  branchLabel: string;
  minutesUsed: number;
  minutesPct: number | null;
  minutesRemaining: number | null;
  practiceMinutes: number;
  callMinutes: number;
  learningMinutes: number;
  seatsUsed: number;
  seatsLimit: number;
  seatsRemaining: number;
  seatsPct: number | null;
  pendingInvites: number;
  coursesUsed: number;
  publishedCourses: number;
  draftCourses: number;
  lowCompletionCourses: number;
  trainingSessions: number;
  avgSessionMinutes: number;
  voiceSessions: number;
  textSessions: number;
  activeLearners: number;
  heaviestRepMinutes: number | null;
};

export function computeCostAnalysisKpiTotals(model: CostAnalysisModel): CostAnalysisKpiTotals {
  const lowCompletionCourses = model.courseUsage.filter(
    (c) => c.completionPct != null && c.completionPct < 40,
  ).length;
  const heaviest = [...model.repUsage].sort((a, b) => b.minutes - a.minutes)[0];

  return {
    branchLabel: model.branchName ?? 'This rooftop',
    minutesUsed: totalMeteredMinutes(model),
    minutesPct: usagePct(model.minutes.used, model.minutes.limit),
    minutesRemaining: model.minutes.remaining,
    practiceMinutes: model.practiceMinutes,
    callMinutes: model.callMinutes,
    learningMinutes: model.learningMinutes,
    seatsUsed: model.seats.used,
    seatsLimit: model.seats.limit,
    seatsRemaining: model.seats.remaining,
    seatsPct: usagePct(model.seats.used, model.seats.limit),
    pendingInvites: model.seats.pendingInvites,
    coursesUsed: model.courses.used,
    publishedCourses: model.publishedCourses,
    draftCourses: model.draftCourses,
    lowCompletionCourses,
    trainingSessions: model.trainingSessions,
    avgSessionMinutes: model.avgSessionMinutes,
    voiceSessions: model.voiceSessions,
    textSessions: model.textSessions,
    activeLearners: model.activeLearners,
    heaviestRepMinutes: heaviest?.minutes ?? null,
  };
}

function courseToItem(c: CostCourseUsageApi): OwnerKpiListItem {
  return {
    id: c.id,
    title: c.title,
    detail: `${c.status} · ${c.enrollments} enrolled`,
    trailing: c.completionPct != null ? `${c.completionPct}%` : '—',
  };
}

function repToItem(r: CostRepUsageApi): OwnerKpiListItem {
  return {
    id: r.id,
    title: r.name,
    detail: `${r.sessions} sessions · ${r.quizAttempts} quizzes`,
    trailing: formatMinutes(r.minutes),
  };
}

export function buildCostAnalysisKpiDrawerReport(
  kind: CostAnalysisKpiKind,
  model: CostAnalysisModel,
): {
  title: string;
  value: string;
  subtitle: string;
  why: string;
  listTitle: string;
  footer: string;
  empty: string;
  stats: OwnerKpiStat[];
  items?: OwnerKpiListItem[];
  wide: boolean;
} {
  const totals = computeCostAnalysisKpiTotals(model);
  const lowCourses = [...model.courseUsage]
    .sort((a, b) => (a.completionPct ?? 101) - (b.completionPct ?? 101))
    .slice(0, 12);
  const heavyReps = [...model.repUsage].sort((a, b) => b.minutes - a.minutes).slice(0, 12);

  switch (kind) {
    case 'minutes':
      return {
        title: 'Minutes used',
        value: formatMinutes(totals.minutesUsed),
        subtitle: totals.branchLabel,
        why: 'How much training time your team has used this period.',
        listTitle: 'Where minutes go',
        footer: 'If you are running low, shorten drills or review your plan before buying more time.',
        empty: 'No metered usage this period.',
        wide: false,
        stats: [
          {
            label: 'Plan used',
            value: totals.minutesPct != null ? `${totals.minutesPct}%` : 'Uncapped',
          },
          {
            label: 'Remaining',
            value:
              totals.minutesRemaining != null ? formatMinutes(totals.minutesRemaining) : '—',
          },
          { label: 'Practice', value: formatMinutes(totals.practiceMinutes) },
        ],
        items: [
          {
            id: 'practice',
            title: 'Practice',
            detail: 'Roleplay and pinpointer',
            trailing: formatMinutes(model.practiceMinutes),
          },
          {
            id: 'call',
            title: 'Calls',
            detail: 'Voice attempts',
            trailing: formatMinutes(model.callMinutes),
          },
          {
            id: 'learning',
            title: 'Learning',
            detail: 'Modules and quizzes',
            trailing: formatMinutes(model.learningMinutes),
          },
        ],
      };
    case 'seats':
      return {
        title: 'Seats',
        value: `${totals.seatsUsed}/${totals.seatsLimit}`,
        subtitle: totals.branchLabel,
        why: 'Active people and open invites both count toward your seat limit.',
        listTitle: 'Seat pool',
        footer: 'Cancel old invites before you need seats for new hires.',
        empty: 'No seat data.',
        wide: false,
        stats: [
          { label: 'Members', value: String(model.seats.members) },
          { label: 'Pending invites', value: String(totals.pendingInvites) },
          { label: 'Remaining', value: String(totals.seatsRemaining) },
        ],
        items: [
          {
            id: 'remaining',
            title: 'Seats remaining',
            detail:
              totals.seatsPct != null
                ? `${totals.seatsPct}% of plan consumed`
                : `Limit ${totals.seatsLimit}`,
            trailing: String(totals.seatsRemaining),
          },
        ],
      };
    case 'courses':
      return {
        title: 'Course usage',
        value: String(totals.coursesUsed),
        subtitle: totals.branchLabel,
        why: 'Courses with low completion are not paying off yet.',
        listTitle: 'Weakest completion',
        footer: 'Focus on the lowest completion courses or retire ones nobody finishes.',
        empty: 'No courses with usage yet.',
        wide: lowCourses.length > 6,
        stats: [
          { label: 'Published', value: String(totals.publishedCourses) },
          { label: 'Draft', value: String(totals.draftCourses) },
          { label: 'Under 40%', value: String(totals.lowCompletionCourses) },
        ],
        items: lowCourses.map(courseToItem),
      };
    case 'sessions':
      return {
        title: 'Training sessions',
        value: String(totals.trainingSessions),
        subtitle: totals.branchLabel,
        why: 'How often your team trains and how long sessions run.',
        listTitle: 'Heaviest learners',
        footer: 'Check People Readiness if a few reps are using most of the time.',
        empty: 'No sessions logged this period.',
        wide: heavyReps.length > 6,
        stats: [
          { label: 'Avg length', value: `${totals.avgSessionMinutes}m` },
          { label: 'Voice / text', value: `${totals.voiceSessions}/${totals.textSessions}` },
          { label: 'Active learners', value: String(totals.activeLearners) },
        ],
        items: heavyReps.map(repToItem),
      };
  }
}
