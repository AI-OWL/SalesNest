'use client';

import { useAuthStore, type UserRole } from '@/store/authStore';

/**
 * Role is only meaningful after auth + profile have hydrated.
 * Until then, store.role defaults to `salesrep` and must not drive navigation UI.
 */
export function useAuthRole(): UserRole | null {
  const initialized = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.profile);
  const role = useAuthStore((s) => s.role);

  if (!initialized || !user || !session || user.is_anonymous) return null;
  if (!profile) return null;
  return role;
}

export function useAuthRoleReady(): boolean {
  return useAuthRole() !== null;
}
