export const REP_HOME_ENROLLMENTS_KEY = 'hatch-enrollments' as const;
export const REP_HOME_ENROLLED_COURSES_KEY = 'rep-home-enrolled-courses' as const;
export const REP_HOME_LIBRARY_CATALOG_KEY = 'rep-home-library-catalog' as const;
export const REP_HOME_PROGRESS_KEY = 'hatch-learn-progress' as const;
/** Keep home enrollments/progress warm across navigations (in-memory cache). */
export const REP_HOME_STALE_MS = 5 * 60_000;
/** Shorter TTL for enrollment lists so new admin assignments show up quickly. */
export const REP_HOME_ENROLLMENTS_STALE_MS = 30_000;
export const REP_HOME_GC_MS = 30 * 60_000;

export function repHomeEnrollmentsQueryKey(userId: string | undefined) {
  return [REP_HOME_ENROLLMENTS_KEY, userId] as const;
}

export function repHomeEnrolledCoursesQueryKey(userId: string | undefined) {
  return [REP_HOME_ENROLLED_COURSES_KEY, userId] as const;
}

export function repHomeLibraryCatalogQueryKey(userId: string | undefined) {
  return [REP_HOME_LIBRARY_CATALOG_KEY, userId] as const;
}

export function repHomeProgressQueryKey(userId: string | undefined, enrollmentId: string | null) {
  return [REP_HOME_PROGRESS_KEY, userId, enrollmentId] as const;
}
