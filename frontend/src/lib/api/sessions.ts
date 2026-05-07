import { cache } from 'react';
import { unstable_noStore as noStore } from 'next/cache';
import type { SessionsPageData } from '@/lib/types/sessions';

/**
 * Backend-backed sessions endpoint is not available yet.
 * Return explicit empty data instead of fabricated demo sessions.
 */
export const fetchSessionsData = cache(async (): Promise<SessionsPageData> => {
  noStore();
  return {
    metrics: {
      totalSessions: 0,
      totalThisWeek: 0,
      avgScore: null,
      avgScoreDelta: null,
      avgDurationMins: null,
      needsCoaching: 0,
      repCount: 0,
    },
    sessions: [],
  };
});
