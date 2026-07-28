/**
 * Tutor-read shell pilot gate.
 *
 * Pilot scope: salesnest_new_hire course + Objection Handling (order_index 7).
 * Checkpoint *attachment* logic elsewhere is content-driven so other orgs
 * would not immediately break if this gate is widened later.
 */

export const TUTOR_READ_SHELL_ORDER_INDEX = 7;

/** Enrollment / course title slug for the SalesNest new-hire template course. */
export const TUTOR_READ_SHELL_COURSE_TITLE = 'salesnest_new_hire';

/**
 * Stable course id for salesnest_new_hire (preferred over title matching).
 * Title can be missing from the learner store on some navigations.
 */
export const TUTOR_READ_SHELL_COURSE_IDS: readonly string[] = [
  '97d1df3f-65f0-4495-b7d8-de715e89c1ab',
];

function normalizeCourseKey(value: string | null | undefined): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function courseTitleMatchesPilot(courseTitle: string | null | undefined): boolean {
  const key = normalizeCourseKey(courseTitle);
  if (!key) return false;
  if (key === TUTOR_READ_SHELL_COURSE_TITLE) return true;
  // Tolerate display variants like "SalesNest New Hire"
  return key.includes('salesnest') && key.includes('new_hire');
}

function courseIdMatchesPilot(courseId: string | null | undefined): boolean {
  const id = (courseId || '').trim().toLowerCase();
  if (!id) return false;
  return TUTOR_READ_SHELL_COURSE_IDS.some((pilot) => pilot.toLowerCase() === id);
}

export function isTutorReadShellModule(opts: {
  orderIndex?: number | null;
  courseTitle?: string | null;
  courseId?: string | null;
}): boolean {
  const order = Number(opts.orderIndex);
  if (!Number.isFinite(order) || order !== TUTOR_READ_SHELL_ORDER_INDEX) {
    return false;
  }

  const byId = courseIdMatchesPilot(opts.courseId);
  const byTitle = courseTitleMatchesPilot(opts.courseTitle);
  const enabled = byId || byTitle;

  if (
    process.env.NODE_ENV === 'development' &&
    !enabled &&
    Number.isFinite(order) &&
    order === TUTOR_READ_SHELL_ORDER_INDEX
  ) {
    // eslint-disable-next-line no-console -- intentional pilot-gate diagnostics
    console.warn('[TutorReadShell] gate miss on Objection Handling module', {
      orderIndex: opts.orderIndex,
      courseTitle: opts.courseTitle,
      courseId: opts.courseId,
      expectedTitle: TUTOR_READ_SHELL_COURSE_TITLE,
      expectedCourseIds: TUTOR_READ_SHELL_COURSE_IDS,
    });
  }

  return enabled;
}
