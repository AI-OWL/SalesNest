import {
  SKILL_RADAR_DIMENSIONS,
  type SkillRadarDimension,
  type SkillRadarRepSeries,
} from '@/features/hatch-admin/types/commandCenterTypes';
import type { TeamMember } from '@/features/settings/api';
import type { AssignedRep } from '@/types/module';
import { initialsFromLabel } from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsRepUtils';

export function isRepRole(role: string | null | undefined): boolean {
  const normalized = (role ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!normalized) return true;
  return normalized === 'salesrep' || normalized === 'rep' || normalized === 'learner';
}

export function isLeaderRole(role: string | null | undefined): boolean {
  return !isRepRole(role);
}

const ROLE_LABELS: Record<string, string> = {
  salesrep: 'Sales Rep',
  rep: 'Sales Rep',
  learner: 'Sales Rep',
  manager: 'Manager',
  admin: 'Admin',
  owner: 'Owner',
};

export function normalizeRoleKey(role: string | null | undefined): string {
  return (role ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
}

/**
 * Human-readable role label for display in tables, lists, and badges.
 * Normalizes raw DB values (case + separators) so values like "Salesrep",
 * "sales_rep", or "SALESREP" all render as the canonical "Sales Rep".
 */
export function formatRoleLabel(role: string | null | undefined): string {
  const raw = (role ?? '').trim();
  if (!raw) return '';
  const normalized = normalizeRoleKey(raw);
  if (ROLE_LABELS[normalized]) return ROLE_LABELS[normalized];
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function canManageTeamMembers(actorRole: string | null | undefined): boolean {
  return actorRole === 'admin';
}

export function canManageMember(
  actorRole: string | null | undefined,
  member: TeamMember,
): boolean {
  if (!canManageTeamMembers(actorRole)) return false;
  if (member.is_current_user) return false;
  if (member.role === 'admin') return false;
  return true;
}

export function memberToSkillRep(member: TeamMember): SkillRadarRepSeries {
  const dimensions = SKILL_RADAR_DIMENSIONS.reduce(
    (acc, dim) => {
      acc[dim] = 0;
      return acc;
    },
    {} as Record<SkillRadarDimension, number>,
  );
  return {
    name: member.full_name,
    initials: initialsFromLabel(member.full_name),
    email: member.email,
    user_id: member.id,
    dimensions,
  };
}

import {
  buildCourseAssignableFromMembers,
  isCourseAssignableMember,
} from '@/features/team/lib/courseAssignUtils';

export { isCourseAssignableMember, buildCourseAssignableFromMembers };

export function buildAssignableFromMembers(members: TeamMember[]): AssignedRep[] {
  return buildCourseAssignableFromMembers(members);
}

export function memberRoleMatches(memberRole: string, targetRole: string): boolean {
  if (memberRole === targetRole) return true;
  if (targetRole === 'rep' && memberRole === 'salesrep') return true;
  if (targetRole === 'salesrep' && memberRole === 'rep') return true;
  return false;
}
