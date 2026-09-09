import type { UserRole } from '@/store/authStore';
import { isOwnerRole, isStaffRole } from '@/lib/auth/roles';

/**
 * Post-login home by role.
 * Owners land on Portfolio Overview (five-second "anything on fire?" pulse).
 */
export function defaultAppHomeForRole(
  role: UserRole | undefined | null,
): '/home' | '/workspace' | '/owner' {
  if (isOwnerRole(role)) return '/owner';
  return isStaffRole(role) ? '/workspace' : '/home';
}
