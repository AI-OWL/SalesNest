import type { UserRole } from '@/store/authStore';

const WORKSPACE_OPERATOR_ROLES: UserRole[] = ['owner', 'admin', 'manager'];

export function isWorkspaceOperator(role: string | null | undefined): boolean {
  if (!role) return false;
  return WORKSPACE_OPERATOR_ROLES.includes(role as UserRole);
}

export function workspaceRoleLabel(role: string | null | undefined): string {
  if (!role) return 'Workspace';
  if (role === 'owner') return 'Owner';
  if (role === 'admin') return 'Admin';
  if (role === 'manager') return 'Manager';
  if (role === 'salesrep') return 'Sales rep';
  return role.charAt(0).toUpperCase() + role.slice(1);
}
