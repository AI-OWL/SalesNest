import type { UserRole } from '@/store/authStore';
import { isOwnerRole, isStaffRole } from '@/lib/auth/roles';

/**
 * Post-login home by role.
 * Owners always land on the branch catalog first (ecommerce-style cards).
 * Selecting a branch then isolates that tenant on every dashboard page.
 * The AppShell sidebar stays visible on this page.
 */
export function defaultAppHomeForRole(
  role: UserRole | undefined | null,
): '/home' | '/workspace' | '/owner/locations' {
  if (isOwnerRole(role)) return '/owner/locations';
  return isStaffRole(role) ? '/workspace' : '/home';
}
