/**
 * usePermissions Hook
 *
 * Permission-based authorization hook that reads from the auth store.
 * Permissions are fetched from the backend RBAC table on login.
 */

import { useAuthStore } from '@/store/authStore';

export function usePermissions() {
  const { permissions } = useAuthStore();

  /**
   * Check if the current user has a specific permission.
   */
  const hasPermission = (permission: string): boolean => {
    return permissions.includes(permission);
  };

  /**
   * Check if the current user has any of the specified permissions.
   */
  const hasAnyPermission = (perms: string[]): boolean => {
    return perms.some((p) => permissions.includes(p));
  };

  /**
   * Check if the current user has all of the specified permissions.
   */
  const hasAllPermissions = (perms: string[]): boolean => {
    return perms.every((p) => permissions.includes(p));
  };

  /**
   * Check if the current user can access the admin panel.
   */
  const canAccessAdminPanel = hasPermission('admin_panel');

  /**
   * Check if the current user can manage Hatch courses.
   */
  const canManageHatch = hasPermission('manage_hatch');

  /**
   * Check if the current user can manage users.
   */
  const canManageUsers = hasPermission('manage_users');

  /**
   * Check if the current user can manage roles (owner only).
   */
  const canManageRoles = hasPermission('manage_roles');

  /**
   * Check if the current user can view audit logs.
   */
  const canViewAuditLogs = hasPermission('view_audit_logs');

  /**
   * Check if the current user can view team dashboard.
   */
  const canViewTeamDashboard = hasPermission('view_team_dashboard');

  /**
   * Check if the current user can manage team members.
   */
  const canManageTeamMembers = hasPermission('manage_team_members');

  return {
    permissions,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    canAccessAdminPanel,
    canManageHatch,
    canManageUsers,
    canManageRoles,
    canViewAuditLogs,
    canViewTeamDashboard,
    canManageTeamMembers,
  };
}
