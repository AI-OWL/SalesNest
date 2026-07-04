'use client';

import { Suspense } from 'react';
import TeamPageClient from '@/app/(shell)/(workspace)/team/TeamPageClient';
import { TeamRouteSkeleton } from '@/app/(shell)/(workspace)/team/TeamRouteSkeleton';
import type { SessionsPageData } from '@/lib/types/sessions';

const EMPTY_SESSIONS: SessionsPageData = {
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

export default function TeamPage() {
  return (
    <Suspense fallback={<TeamRouteSkeleton />}>
      <TeamPageClient data={EMPTY_SESSIONS} />
    </Suspense>
  );
}
