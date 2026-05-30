'use client';

import { useAuthStore, type UserRole } from '@/store/authStore';
import { InAppRouteLoading } from '@/components/layout/InAppRouteLoading';
import PersonalSkillsAnalyticsView from './PersonalSkillsAnalyticsView';
import TeamSkillsAnalyticsView from './TeamSkillsAnalyticsView';

const MANAGER_ROLES = new Set<UserRole>(['owner', 'admin', 'manager']);

export default function SkillsAnalyticsClient() {
  const role = useAuthStore((s) => s.role);
  const initialized = useAuthStore((s) => s.initialized);
  const loading = useAuthStore((s) => s.loading);

  if (!initialized || loading) {
    return <InAppRouteLoading label="Loading team skill analytics" embedded />;
  }

  if (MANAGER_ROLES.has(role)) {
    return <TeamSkillsAnalyticsView />;
  }
  return <PersonalSkillsAnalyticsView />;
}
