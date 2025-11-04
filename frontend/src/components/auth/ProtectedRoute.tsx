'use client';

/**
 * Protected Route Component
 *
 * Wrapper component that redirects to login if user is not authenticated
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const { user, loading, initialized, initialize } = useAuthStore();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // Initialize auth on mount
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    // Once initialized, check if user is logged in
    if (initialized) {
      if (!user && !loading) {
        // Not logged in, redirect to login
        router.push('/auth/login');
      } else if (user) {
        // User is logged in, allow access
        setChecking(false);
      }
    }
  }, [initialized, user, loading, router]);

  // Show loading state while checking auth
  if (!initialized || loading || checking) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-purple-600 mx-auto mb-4"></div>
          <p className="text-lg text-gray-700">Loading...</p>
        </div>
      </div>
    );
  }

  // User is authenticated, render children
  return <>{children}</>;
}
