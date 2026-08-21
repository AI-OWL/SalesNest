'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { useIndustryContextStore } from '@/store/industryContextStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useGamificationStore } from '@/store/gamificationStore';
import {
  RECENT_TRAINING_SESSIONS_QUERY_PREFIX,
  RECENT_TRAINING_SESSIONS_STALE_MS,
  TRAINING_HUB_COACH_SESSIONS_LIMIT,
} from '@/features/training/dashboardQuery';
import { fetchDashboardRecentSessionItems } from '@/features/training/DashboardRecentSessions';
import { TrainingHubBrowse } from '@/features/training/TrainingHubBrowse';
import { buildTrainingCoachPlan } from '@/features/training/trainingCoachPlan';
import { resolveDashboardIndustryToHub } from '@/features/training/industryContextMapping';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';

export default function PracticeHubPage() {
  const router = useRouter();
  const { user, role, initialized: authInitialized } = useAuthStore();
  const { summary, initialize, initialized } = useGamificationStore();
  const activeIndustryContext = useIndustryContextStore((s) => s.activeContext);
  const profileHubId = resolveDashboardIndustryToHub(activeIndustryContext.id);

  useEffect(() => {
    if (user && !initialized) void initialize();
  }, [user, initialized, initialize]);

  useEffect(() => {
    if (!role) return;
    if (role !== 'salesrep' && role !== 'admin') router.replace(defaultAppHomeForRole(role));
  }, [role, router]);

  const { data: dashboardSessions = [] } = useQuery({
    queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX, user?.id],
    queryFn: () => fetchDashboardRecentSessionItems(TRAINING_HUB_COACH_SESSIONS_LIMIT),
    enabled: Boolean(user?.id) && authInitialized && role === 'salesrep',
    staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
  });

  const coachPlan = useMemo(
    () => buildTrainingCoachPlan(dashboardSessions, summary, profileHubId),
    [dashboardSessions, summary, profileHubId],
  );

  if (!authInitialized || (role !== 'salesrep' && role !== 'admin')) {
    return <div className="min-h-0 flex-1 bg-[color:var(--bg)]" aria-busy="true" />;
  }

  return (
    <HatchLearnDashboardShell>
      <div className="sn-dashboard-readable w-full space-y-8">
        <RepPageHeader
          roleLabel={role === 'admin' ? 'Admin' : 'Rep'}
          pageTitle="Training Hub"
          subtitle={
            role === 'admin'
              ? 'The same practice scenarios your reps see — assign to teammates, review your own scores in Practice history.'
              : 'Voice reps with Hatch buyers — start from a scenario or describe your own.'
          }
        />
        <TrainingHubBrowse coachPreset={coachPlan.coachPreset} />
      </div>
    </HatchLearnDashboardShell>
  );
}
