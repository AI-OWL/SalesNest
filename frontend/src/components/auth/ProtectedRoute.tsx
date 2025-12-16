'use client';

/**
 * Protected Route Component
 *
 * Wrapper component that redirects to login if user is not authenticated.
 * Properly awaits auth initialization before rendering children.
 */

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { Zap, Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** Optional fallback to show while loading (defaults to branded spinner) */
  loadingFallback?: React.ReactNode;
}

export function ProtectedRoute({ children, loadingFallback }: ProtectedRouteProps) {
  const router = useRouter();
  const { user, session, loading, initialized, initialize } = useAuthStore();
  const [authState, setAuthState] = useState<'loading' | 'authenticated' | 'unauthenticated'>('loading');

  // Initialize auth and handle state transitions
  const initializeAuth = useCallback(async () => {
    if (!initialized) {
      await initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  // Determine auth state after initialization
  useEffect(() => {
    if (!initialized || loading) {
      setAuthState('loading');
      return;
    }

    if (user && session) {
      setAuthState('authenticated');
    } else {
      setAuthState('unauthenticated');
    }
  }, [initialized, loading, user, session]);

  // Handle redirect for unauthenticated users
  useEffect(() => {
    if (authState === 'unauthenticated') {
      router.push('/auth/login');
    }
  }, [authState, router]);

  // Show loading state
  if (authState === 'loading') {
    if (loadingFallback) {
      return <>{loadingFallback}</>;
    }

    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-16 h-16 border-4 border-primary/20 rounded-full animate-spin border-t-primary mx-auto" />
            <Zap className="w-6 h-6 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
          <p className="text-lg font-semibold text-foreground">Loading...</p>
          <p className="text-sm text-muted-foreground">Verifying authentication</p>
        </div>
      </div>
    );
  }

  // Show nothing while redirecting to login
  if (authState === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // User is authenticated, render children
  return <>{children}</>;
}
