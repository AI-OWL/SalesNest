'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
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

  useEffect(() => {
    if (!profile) return;
    if (!requiredRoles.includes(role)) {
      router.replace(fallbackPath);
    }
  }, [profile, role, requiredRoles, fallbackPath, router]);

  // Soft nav: once we have a profile, never blank the shell for a loading flicker.
  if (profile && requiredRoles.includes(role)) {
    return <>{children}</>;
  }

  if (!initialized || loading) {
    if (loadingFallback) return <>{loadingFallback}</>;
    return <RouteMorphLoading variant="embedded" label="Loading" />;
  }

  // Role comes from the store as soon as profile hydrates; avoid a second full-screen
  // gate when the parent ProtectedRoute already authenticated the session.
  if (!profile) {
    if (loadingFallback) return <>{loadingFallback}</>;
    return <RouteMorphLoading variant="embedded" label="Loading" />;
  }

  if (!requiredRoles.includes(role)) {
    return null;
  }

  return <>{children}</>;
}
