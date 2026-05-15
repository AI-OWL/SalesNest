import type { QueryClient } from '@tanstack/react-query';
import {
  getProgress,
  listHatchEnrollments,
  type HatchEnrollmentListItem,
  type ProgressOverview,
} from '@/features/hatch-learning/api';

export const REP_HOME_ENROLLMENTS_KEY = 'hatch-enrollments' as const;
export const REP_HOME_PROGRESS_KEY = 'hatch-learn-progress' as const;
export const REP_HOME_STALE_MS = 60_000;

const STORAGE_PREFIX = 'sn.repHome.enrollment.';

export function repHomeEnrollmentsQueryKey(userId: string | undefined) {
  return [REP_HOME_ENROLLMENTS_KEY, userId] as const;
}

export function repHomeProgressQueryKey(userId: string | undefined, enrollmentId: string | null) {
  return [REP_HOME_PROGRESS_KEY, userId, enrollmentId] as const;
}

export function getStoredRepHomeEnrollmentId(userId: string | undefined): string | null {
  if (!userId || typeof window === 'undefined') return null;
  const stored = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
  return stored?.trim() ? stored : null;
}

export function setStoredRepHomeEnrollmentId(userId: string, enrollmentId: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(`${STORAGE_PREFIX}${userId}`, enrollmentId);
}

export function parseEnrollmentsList(res: {
  status: number;
  error: string | null;
  data: HatchEnrollmentListItem[] | null;
}): HatchEnrollmentListItem[] {
  if (res.error) throw new Error(res.error);
  return (res.data ?? []).filter(
    (e) => typeof e.enrollment_id === 'string' && e.enrollment_id.trim().length > 0,
  );
}

export function parseLearnProgress(res: {
  status: number;
  error: string | null;
  data: ProgressOverview | null;
}): ProgressOverview | null {
  if (res.status === 404) return null;
  if (res.error && /no active enrollment/i.test(res.error)) return null;
  if (res.error) throw new Error(res.error);
  return res.data;
}

/** Warm home course map — run from AppShell for sales reps. */
export async function prefetchRepHomeCourseData(
  queryClient: QueryClient,
  userId: string,
): Promise<void> {
  const enrollments = await queryClient.fetchQuery({
    queryKey: repHomeEnrollmentsQueryKey(userId),
    queryFn: async () => parseEnrollmentsList(await listHatchEnrollments()),
    staleTime: REP_HOME_STALE_MS,
  });

  const stored = getStoredRepHomeEnrollmentId(userId);
  const enrollmentId =
    (stored && enrollments.some((e) => e.enrollment_id === stored) ? stored : null) ??
    enrollments[0]?.enrollment_id ??
    null;

  if (!enrollmentId) return;

  await queryClient.fetchQuery({
    queryKey: repHomeProgressQueryKey(userId, enrollmentId),
    queryFn: async () => parseLearnProgress(await getProgress(enrollmentId)),
    staleTime: REP_HOME_STALE_MS,
  });
}
