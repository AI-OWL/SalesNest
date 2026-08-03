'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, type UserRole } from '@/store/authStore';

interface RoleProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles: UserRole[];
  fallbackPath?: string;
  loadingFallback?: React.ReactNode;
}

export function RoleProtectedRoute({
  children,
  requiredRoles,
  fallbackPath = '/home',
  loadingFallback,
}: RoleProtectedRouteProps) {
  const router = useRouter();
  const { profile, role, initialized, loading } = useAuthStore();
  const waiting = !initialized || loading || !profile;

  useEffect(() => {
    if (!profile) return;
    if (!requiredRoles.includes(role)) {
      router.replace(fallbackPath);
    }
  }, [profile, role, requiredRoles, fallbackPath, router]);

  if (waiting) {
    if (loadingFallback) return <>{loadingFallback}</>;
    return null;
  }

  if (!requiredRoles.includes(role)) {
    return null;
  }

  return <>{children}</>;
}
