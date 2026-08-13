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
import { useAppTopLoader } from '@/hooks/useAppTopLoader';
import { getPlaygroundScenarios } from '@/features/playground/api';

const PLAYGROUND_QUERY_KEY = ['playground-scenarios-hub'] as const;

export default function PracticeHubPage() {
  const router = useRouter();
  const { user, role, getToken, initialized: authInitialized } = useAuthStore();
  const { summary, initialize, initialized } = useGamificationStore();
  const activeIndustryContext = useIndustryContextStore((s) => s.activeContext);
  const profileHubId = resolveDashboardIndustryToHub(activeIndustryContext.id);

  useEffect(() => {
    if (user && !initialized) void initialize();
  }, [user, initialized, initialize]);

  useEffect(() => {
    if (!role) return;
    if (role !== 'salesrep') router.replace(defaultAppHomeForRole(role));
  }, [role, router]);

  const { data: dashboardSessions = [] } = useQuery({
    queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX, user?.id],
    queryFn: () => fetchDashboardRecentSessionItems(TRAINING_HUB_COACH_SESSIONS_LIMIT),
    enabled: Boolean(user?.id) && authInitialized && role === 'salesrep',
    staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
  });

  const scenariosQuery = useQuery({
    queryKey: [...PLAYGROUND_QUERY_KEY, user?.id],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      return getPlaygroundScenarios(token);
    },
    enabled: Boolean(user?.id) && authInitialized && role === 'salesrep',
    staleTime: 30_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const coachPlan = useMemo(
    () => buildTrainingCoachPlan(dashboardSessions, summary, profileHubId),
    [dashboardSessions, summary, profileHubId],
  );

  const pagePending =
    !authInitialized || role !== 'salesrep' || scenariosQuery.isPending;
  useAppTopLoader(pagePending);

  if (pagePending) {
    return (
      <div className="min-h-0 flex-1 bg-[color:var(--bg)]" aria-busy="true">
        <span className="sr-only">Loading practice</span>
      </div>
    );
  }

  return (
    <HatchLearnDashboardShell>
      <div className="sn-dashboard-readable w-full space-y-8">
        <RepPageHeader
          roleLabel="Rep"
          pageTitle="Practice"
          subtitle="Voice reps with Hatch buyers , start from a scenario or describe your own."
        />
        <TrainingHubBrowse coachPreset={coachPlan.coachPreset} />
      </div>
    </HatchLearnDashboardShell>
  );
}
