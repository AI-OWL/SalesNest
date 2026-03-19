'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, type UserRole } from '@/store/authStore';

interface RoleGuardProps {
  children: React.ReactNode;
  /** Minimum role required (user must have this role or higher in hierarchy). */
  role: UserRole;
  fallbackPath?: string;
}

/**
 * Guards content by role using authStore.hasRole().
 * Redirects to fallbackPath if the user does not have the required role or higher.
 * Use for "manager+", "admin+", etc. (e.g. <RoleGuard role="manager">).
 */
export function RoleGuard({
  children,
  role,
  fallbackPath = '/home',
}: RoleGuardProps) {
  const router = useRouter();
  const { profile, hasRole } = useAuthStore();

  useEffect(() => {
    if (profile && !hasRole(role)) {
      router.replace(fallbackPath);
    }
  }, [profile, role, hasRole, fallbackPath, router]);

  if (!profile || !hasRole(role)) {
    return null;
  }

  return <>{children}</>;
}
