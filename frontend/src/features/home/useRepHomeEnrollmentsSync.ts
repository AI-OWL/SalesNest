'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import {
  HATCH_ENROLLMENTS_CHANGED_EVENT,
  invalidateRepHomeEnrollmentQueries,
} from '@/features/home/repHomeEnrollmentInvalidation';

/** Refetch rep home enrollments when assignments change or the tab regains focus. */
export function useRepHomeEnrollmentsSync() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);

  useEffect(() => {
    if (!userId) return;

    const refresh = () => invalidateRepHomeEnrollmentQueries(queryClient, userId);

    window.addEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, refresh);
  }, [queryClient, userId]);
}
