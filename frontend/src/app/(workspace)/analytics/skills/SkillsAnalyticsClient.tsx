'use client';

import { useAuthStore, type UserRole } from '@/store/authStore';
import PersonalSkillsAnalyticsView from './PersonalSkillsAnalyticsView';
import TeamSkillsAnalyticsView from './TeamSkillsAnalyticsView';

const MANAGER_ROLES = new Set<UserRole>(['owner', 'admin', 'manager']);

export default function SkillsAnalyticsClient() {
  const role = useAuthStore((s) => s.role);
  if (MANAGER_ROLES.has(role)) {
    return <TeamSkillsAnalyticsView />;
  }
  return <PersonalSkillsAnalyticsView />;
}
