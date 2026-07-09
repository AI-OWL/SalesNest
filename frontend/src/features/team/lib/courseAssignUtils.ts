import type { TeamMember } from '@/features/settings/api';
import type { AssignedRep } from '@/types/module';
import { initialsFromLabel } from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsRepUtils';

function isLearnerRole(role: string): boolean {
  const normalized = role.toLowerCase();
  return normalized === 'salesrep' || normalized === 'rep' || normalized === 'manager';
}

/** Members who can be enrolled in a Hatch course (reps + managers, not the viewer). */
export function isCourseAssignableMember(member: TeamMember): boolean {
  if (member.is_current_user) return false;
  if (member.status === 'inactive') return false;
  return isLearnerRole(member.role);
}

export function buildCourseAssignableFromMembers(members: TeamMember[]): AssignedRep[] {
  return members
    .filter(isCourseAssignableMember)
    .map((member) => ({
      id: member.id,
      name: member.full_name?.trim() || member.email,
      initials: initialsFromLabel(member.full_name || member.email),
      completion_pct: 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
