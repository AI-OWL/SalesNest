import type { UserRole } from '@/store/authStore';

const WORKSPACE_OPERATOR_ROLES: UserRole[] = ['admin'];

export function isWorkspaceOperator(role: string | null | undefined): boolean {
  if (!role) return false;
  const normalized = role.toLowerCase();
  if (['owner', 'manager', 'superadmin', 'admin'].includes(normalized)) return true;
  return WORKSPACE_OPERATOR_ROLES.includes(role as UserRole);
}

export function workspaceRoleLabel(role: string | null | undefined): string {
  if (!role) return 'Workspace';
  const normalized = role.toLowerCase();
  if (['owner', 'admin', 'manager', 'superadmin'].includes(normalized)) return 'Admin';
  if (normalized === 'salesrep' || normalized === 'rep') return 'Sales rep';
  return role.charAt(0).toUpperCase() + role.slice(1);
}
