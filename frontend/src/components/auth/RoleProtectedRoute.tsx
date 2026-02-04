'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, type UserRole } from '@/store/authStore';

interface RoleProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles: UserRole[];
  fallbackPath?: string;
}

export function RoleProtectedRoute({
  children,
  requiredRoles,
  fallbackPath = '/home',
}: RoleProtectedRouteProps) {
  const router = useRouter();
  const { profile, role } = useAuthStore();

  useEffect(() => {
    if (profile && !requiredRoles.includes(role)) {
      router.replace(fallbackPath);
    }
  }, [profile, role, requiredRoles, fallbackPath, router]);

  if (!profile || !requiredRoles.includes(role)) {
    return null;
  }

  return <>{children}</>;
}
