import type { UserRole } from '@/store/authStore';

/** Rep/manager/admin workspace lives on `/home`; account owners use program overview as home. */
export function defaultAppHomeForRole(role: UserRole | undefined | null): '/home' | '/hatch/dashboard' {
  return role === 'owner' ? '/hatch/dashboard' : '/home';
}
