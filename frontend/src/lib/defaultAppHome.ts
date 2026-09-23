import type { UserRole } from '@/store/authStore';
import { isOwnerRole, isPlatformAdminRole, isStaffRole } from '@/lib/auth/roles';

/**
 * Post-login home by role.
 * Owners land on Portfolio Overview (five-second "anything on fire?" pulse).
 */
export function defaultAppHomeForRole(
  role: UserRole | undefined | null,
): '/home' | '/workspace' | '/owner' | '/ops/overview' {
  if (isPlatformAdminRole(role)) return '/ops/overview';
  if (isOwnerRole(role)) return '/owner';
  return isStaffRole(role) ? '/workspace' : '/home';
}
