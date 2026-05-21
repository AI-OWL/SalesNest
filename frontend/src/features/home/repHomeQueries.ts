import type { QueryClient } from '@tanstack/react-query';
import {
  parseEnrollmentsList,
  parseLearnProgress,
} from '@/features/home/repHomeEnrollmentParsers';
import {
  REP_HOME_ENROLLMENTS_KEY,
  REP_HOME_ENROLLED_COURSES_KEY,
  REP_HOME_PROGRESS_KEY,
  REP_HOME_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeEnrollmentsQueryKey,
  repHomeProgressQueryKey,
} from '@/features/home/repHomeQueryKeys';

export {
  REP_HOME_ENROLLMENTS_KEY,
  REP_HOME_ENROLLED_COURSES_KEY,
  REP_HOME_PROGRESS_KEY,
  REP_HOME_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeEnrollmentsQueryKey,
  repHomeProgressQueryKey,
};

export { parseEnrollmentsList, parseLearnProgress };

const STORAGE_PREFIX = 'sn.repHome.enrollment.';

export function getStoredRepHomeEnrollmentId(userId: string | undefined): string | null {
  if (!userId || typeof window === 'undefined') return null;
  const stored = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
  return stored?.trim() ? stored : null;
}

export function setStoredRepHomeEnrollmentId(userId: string, enrollmentId: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(`${STORAGE_PREFIX}${userId}`, enrollmentId);
}

/** Warm home course map — enrolled courses for card grid (not per-module progress). */
export async function prefetchRepHomeCourseData(
  queryClient: QueryClient,
  userId: string,
): Promise<void> {
  const { fetchRepHomeEnrolledCourses } = await import('@/features/home/repHomeEnrolledCourses');
  await queryClient.fetchQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(userId),
    queryFn: fetchRepHomeEnrolledCourses,
    staleTime: REP_HOME_STALE_MS,
  });
}
