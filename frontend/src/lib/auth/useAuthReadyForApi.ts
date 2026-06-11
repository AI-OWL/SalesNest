'use client';

import { useAuthStore } from '@/store/authStore';
import { useAuthRoleReady } from '@/lib/auth/useAuthRole';

/** True once session, profile, and role are ready for authenticated API calls. */
export function useAuthReadyForApi(): boolean {
  const initialized = useAuthStore((s) => s.initialized);
  const session = useAuthStore((s) => s.session);
  const user = useAuthStore((s) => s.user);
  const roleReady = useAuthRoleReady();
  return Boolean(initialized && session && user?.id && !user.is_anonymous && roleReady);
}
