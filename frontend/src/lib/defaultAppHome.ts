import type { UserRole } from '@/store/authStore';

/** Rep/manager workspace on `/home`; owners and program admins land on the workspace command center. */
export function defaultAppHomeForRole(role: UserRole | undefined | null): '/home' | '/workspace' {
  return role === 'owner' || role === 'admin' ? '/workspace' : '/home';
}
