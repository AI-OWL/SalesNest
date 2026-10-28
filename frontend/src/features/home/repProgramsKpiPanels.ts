import type { NumberBreakdown } from '@/components/analytics/numberBreakdown';
import {
  isEnrollmentCompleted,
  isEnrollmentPreviousProgram,
  resolveRepHomeProgramModuleCount,
  type RepHomeEnrolledCourse,
} from '@/features/home/repHomeEnrolledCourses';

export type RepProgramsKpiId = 'total' | 'inProgress' | 'completed' | 'modules';

const courseHref = (row: RepHomeEnrolledCourse) =>
  `/library/courses/${encodeURIComponent(row.course.id)}`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function moduleStats(row: RepHomeEnrolledCourse) {
  const total = resolveRepHomeProgramModuleCount(row);
  const done = isEnrollmentCompleted(row) ? total : Math.min(row.completedModules ?? 0, total);
  return { done, total };
}

function statusLabel(row: RepHomeEnrolledCourse): string {
  if (isEnrollmentCompleted(row)) return 'Completed';
  if (isEnrollmentPreviousProgram(row)) return 'Paused';
  const { done, total } = moduleStats(row);
  return done > 0 ? `${done} of ${total} modules` : 'Not started';
}

function courseRows(rows: RepHomeEnrolledCourse[], detail: (row: RepHomeEnrolledCourse) => string) {
  return rows.map((row) => ({
    id: row.enrollmentId || row.course.id,
    name: row.course.title || 'Untitled course',
    detail: detail(row),
    href: courseHref(row),
  }));
}

function progressSegments(rows: RepHomeEnrolledCourse[]) {
  return rows
    .map((row) => {
      const { done, total } = moduleStats(row);
      return {
        label: row.course.title || 'Untitled course',
        value: done,
        max: Math.max(total, 1),
        detail: `${done}/${total}`,
      };
    })
    .slice(0, 8);
}

export function buildRepProgramsKpiPanels(
  courses: RepHomeEnrolledCourse[],
): Record<RepProgramsKpiId, NumberBreakdown> {
  const completed = courses.filter((c) => isEnrollmentCompleted(c));
  const active = courses.filter((c) => !isEnrollmentCompleted(c) && !isEnrollmentPreviousProgram(c));
  const notStarted = active.filter((c) => moduleStats(c).done === 0);
  const started = active.filter((c) => moduleStats(c).done > 0);

  const totals = courses.reduce(
    (acc, row) => {
      const { done, total } = moduleStats(row);
      return { done: acc.done + done, total: acc.total + total };
    },
    { done: 0, total: 0 },
  );
  const modulePct = totals.total > 0 ? Math.round((totals.done / totals.total) * 100) : 0;

  const furthestBehind = [...active].sort((a, b) => {
    const pa = moduleStats(a);
    const pb = moduleStats(b);
    return pa.done / Math.max(pa.total, 1) - pb.done / Math.max(pb.total, 1);
  })[0];
  const behindLine = furthestBehind
    ? `${furthestBehind.course.title || 'One course'} is furthest behind at ${moduleStats(furthestBehind).done} of ${moduleStats(furthestBehind).total} modules`
    : null;

  const continueAction = active.length
    ? [{ label: 'Continue learning', href: '/home' }]
    : [{ label: 'Open Training Hub', href: '/training' }];

  const base = {
    outlook: [],
    outlookUnit: '',
  } satisfies Pick<NumberBreakdown, 'outlook' | 'outlookUnit'>;

  return {
    total: {
      ...base,
      title: 'Total courses',
      accent: 'sky',
      headline: plural(courses.length, 'course'),
      comparison: courses.length
        ? `${active.length} in progress · ${completed.length} completed`
        : 'No courses assigned yet',
      people: courseRows(courses, statusLabel),
      actions: continueAction,
      bottleneck: notStarted.length
        ? `${plural(notStarted.length, 'course')} not started yet`
        : null,
      impact: courses.length
        ? 'These are every course your manager has assigned to you. Open one to see its modules.'
        : 'Your manager assigns courses. They will show up here as soon as they do.',
      segments: courses.length
        ? [
            { label: 'Completed', value: completed.length, max: courses.length, detail: String(completed.length) },
            { label: 'In progress', value: started.length, max: courses.length, detail: String(started.length) },
            { label: 'Not started', value: notStarted.length, max: courses.length, detail: String(notStarted.length) },
          ]
        : [],
    },
    inProgress: {
      ...base,
      title: 'In progress',
      accent: 'violet',
      headline: plural(active.length, 'course'),
      comparison: active.length
        ? `${started.length} started · ${notStarted.length} not started`
        : 'Nothing in progress right now',
      people: courseRows(active, statusLabel),
      actions: continueAction,
      bottleneck: behindLine,
      impact: active.length
        ? 'Finish the next module in each course to move these forward.'
        : 'You are caught up. New assignments will appear here.',
      segments: progressSegments(active),
    },
    completed: {
      ...base,
      title: 'Completed',
      accent: 'emerald',
      headline: plural(completed.length, 'course'),
      comparison: courses.length
        ? `${completed.length} of ${courses.length} courses finished`
        : 'No courses assigned yet',
      people: courseRows(completed, (row) =>
        row.completedAt
          ? `Finished ${new Date(row.completedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}`
          : 'Completed',
      ),
      actions: continueAction,
      bottleneck: null,
      impact: completed.length
        ? 'Completed courses stay open, so you can review lessons and practice anytime.'
        : 'Finish every module in a course to complete it.',
      segments: progressSegments(completed),
    },
    modules: {
      ...base,
      title: 'Modules',
      accent: 'amber',
      headline: `${totals.done} of ${totals.total} done`,
      comparison: totals.total
        ? `${modulePct}% of modules completed across your courses`
        : 'Modules appear when you are enrolled',
      people: courseRows(courses, (row) => {
        const { done, total } = moduleStats(row);
        return `${done} of ${total} modules`;
      }),
      actions: continueAction,
      bottleneck: behindLine,
      impact: totals.total
        ? `${plural(totals.total - totals.done, 'module')} left to finish.`
        : null,
      segments: progressSegments(courses),
    },
  };
}
