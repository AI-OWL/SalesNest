'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, type UserRole } from '@/store/authStore';
import { InAppRouteLoading } from '@/components/layout/InAppRouteLoading';
import PersonalSkillsAnalyticsView from './PersonalSkillsAnalyticsView';

const MANAGER_ROLES = new Set<UserRole>(['admin']);

/**
 * Legacy `/analytics/skills` route:
 * - Admins → redirect into the unified analytics tabs (`?tab=skills`)
 * - Reps/managers → personal skills view
 */
export default function SkillsAnalyticsClient() {
  const router = useRouter();
  const role = useAuthStore((s) => s.role);
  const initialized = useAuthStore((s) => s.initialized);
  const loading = useAuthStore((s) => s.loading);

  useEffect(() => {
    if (!initialized || loading) return;
    if (MANAGER_ROLES.has(role)) {
      router.replace('/analytics?tab=skills');
    }
  }, [initialized, loading, role, router]);

  if (!initialized || loading) {
    return <InAppRouteLoading label="Loading skill analytics" embedded />;
  }

  if (MANAGER_ROLES.has(role)) {
    return <InAppRouteLoading label="Opening team analytics" embedded />;
  }

  return <PersonalSkillsAnalyticsView />;
}
