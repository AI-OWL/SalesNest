import type { QueryClient } from '@tanstack/react-query';
import {
  parseEnrollmentsList,
  fetchRepHomeLearnProgress,
} from '@/features/home/repHomeEnrollmentParsers';
import {
  REP_HOME_ENROLLMENTS_KEY,
  REP_HOME_ENROLLED_COURSES_KEY,
  REP_HOME_PROGRESS_KEY,
  REP_HOME_STALE_MS,
  REP_HOME_ENROLLMENTS_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeEnrollmentsQueryKey,
  repHomeProgressQueryKey,
} from '@/features/home/repHomeQueryKeys';

export {
  REP_HOME_ENROLLMENTS_KEY,
  REP_HOME_ENROLLED_COURSES_KEY,
  REP_HOME_PROGRESS_KEY,
  REP_HOME_STALE_MS,
  REP_HOME_ENROLLMENTS_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeEnrollmentsQueryKey,
  repHomeProgressQueryKey,
};

export { parseEnrollmentsList, fetchRepHomeLearnProgress };

const STORAGE_PREFIX = 'sn.repHome.enrollment.';

export function getStoredRepHomeEnrollmentId(userId: string | undefined): string | null {
  if (!userId || typeof window === 'undefined') return null;
  const stored = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
  return sanitizeRepHomeEnrollmentId(stored);
}

export function setStoredRepHomeEnrollmentId(userId: string, enrollmentId: string) {
  if (typeof window === 'undefined') return;
  const clean = sanitizeRepHomeEnrollmentId(enrollmentId);
  if (!clean) return;
  localStorage.setItem(`${STORAGE_PREFIX}${userId}`, clean);
}

/** UUID only , fixes legacy values like `uuid?enrollment_id=uuid` in localStorage. */
export function sanitizeRepHomeEnrollmentId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const id = trimmed.split('?')[0]?.split('#')[0]?.trim() ?? '';
  return id.length > 0 ? id : null;
}

/** Enrollment used for progress fetch , uses cache/stored id before enrollments list resolves. */
export function resolveRepHomeProgressEnrollmentId(opts: {
  enrollmentIds: string[];
  eventEnrollmentId: string | null;
  userId: string | undefined;
}): string | null {
  const { enrollmentIds, eventEnrollmentId, userId } = opts;
  if (enrollmentIds.length > 0) {
    if (eventEnrollmentId && enrollmentIds.includes(eventEnrollmentId)) {
      return eventEnrollmentId;
    }
    const stored = getStoredRepHomeEnrollmentId(userId);
    if (stored && enrollmentIds.includes(stored)) return stored;
    return enrollmentIds[0] ?? null;
  }
  const stored = getStoredRepHomeEnrollmentId(userId);
  return stored;
}

/** Warm home course map: enrollments + progress (stored enrollment id when available). */
export async function prefetchRepHomeCourseData(
  queryClient: QueryClient,
  userId: string,
): Promise<void> {
  const { fetchRepHomeEnrolledCourses } = await import('@/features/home/repHomeEnrolledCourses');
  const stored = getStoredRepHomeEnrollmentId(userId);
  const enrollmentsPromise = queryClient.fetchQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(userId),
    queryFn: fetchRepHomeEnrolledCourses,
    staleTime: REP_HOME_ENROLLMENTS_STALE_MS,
  });

  if (stored) {
    void queryClient
      .fetchQuery({
        queryKey: repHomeProgressQueryKey(userId, stored),
        queryFn: () => fetchRepHomeLearnProgress({ enrollmentId: stored }),
        staleTime: REP_HOME_STALE_MS,
      })
      .catch(() => {
        /* progress row handles errors */
      });
  }

  const rows = await enrollmentsPromise;
  const enrollmentId =
    (stored && rows.some((r) => r.enrollmentId === stored) ? stored : null) ??
    rows[0]?.enrollmentId ??
    null;
  if (!enrollmentId || enrollmentId === stored) return;
  await queryClient.fetchQuery({
    queryKey: repHomeProgressQueryKey(userId, enrollmentId),
    queryFn: () => fetchRepHomeLearnProgress({ enrollmentId }),
    staleTime: REP_HOME_STALE_MS,
  });
}
