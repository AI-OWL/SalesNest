import {
  SKILL_RADAR_DIMENSIONS,
  type SkillRadarDimension,
  type SkillRadarRepSeries,
} from '@/features/hatch-admin/types/commandCenterTypes';
import type { TeamMember } from '@/features/settings/api';
import type { AssignedRep } from '@/types/module';
import { initialsFromLabel } from '@/app/(workspace)/analytics/skills/teamSkillsRepUtils';

export function isRepRole(role: string): boolean {
  return role === 'salesrep' || role === 'rep';
}

export function canManageTeamMembers(actorRole: string | null | undefined): boolean {
  return actorRole === 'owner' || actorRole === 'admin' || actorRole === 'manager';
}

export function canManageMember(
  actorRole: string | null | undefined,
  member: TeamMember,
): boolean {
  if (!canManageTeamMembers(actorRole)) return false;
  if (member.is_current_user) return false;
  if (member.role === 'owner') return false;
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
    user_id: member.id,
    dimensions,
  };
}

export function buildAssignableFromMembers(members: TeamMember[]): AssignedRep[] {
  return members
    .filter((m) => m.status !== 'inactive')
    .map((m) => ({
      id: m.id,
      name: m.full_name?.trim() || m.email,
      initials: initialsFromLabel(m.full_name || m.email),
      completion_pct: 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function memberRoleMatches(memberRole: string, targetRole: string): boolean {
  if (memberRole === targetRole) return true;
  if (targetRole === 'rep' && memberRole === 'salesrep') return true;
  if (targetRole === 'salesrep' && memberRole === 'rep') return true;
  return false;
}
