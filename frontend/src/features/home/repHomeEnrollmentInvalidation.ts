import type { QueryClient } from '@tanstack/react-query';
import {
  REP_HOME_ENROLLED_COURSES_KEY,
  REP_HOME_ENROLLMENTS_KEY,
  REP_HOME_PROGRESS_KEY,
} from '@/features/home/repHomeQueryKeys';

/** Fired after admin assigns or changes Hatch enrollments (same-tab refresh). */
export const HATCH_ENROLLMENTS_CHANGED_EVENT = 'hatch-enrollments-changed';

export function dispatchHatchEnrollmentsChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(HATCH_ENROLLMENTS_CHANGED_EVENT));
}

/** Invalidate rep home enrollment + progress caches for the signed-in user. */
export function invalidateRepHomeEnrollmentQueries(
  queryClient: QueryClient,
  userId?: string | null,
) {
  const prefix = userId ? [userId] : [];
  void queryClient.invalidateQueries({
    queryKey: [REP_HOME_ENROLLED_COURSES_KEY, ...prefix],
  });
  void queryClient.invalidateQueries({
    queryKey: [REP_HOME_ENROLLMENTS_KEY, ...prefix],
  });
  void queryClient.invalidateQueries({
    queryKey: [REP_HOME_PROGRESS_KEY, ...prefix],
  });
}
