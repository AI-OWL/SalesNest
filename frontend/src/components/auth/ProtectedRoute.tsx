"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Zap, Loader2 } from "lucide-react";
import { useAuthStore } from "@/store/authStore";

interface ProtectedRouteProps {
  children: React.ReactNode;
  loadingFallback?: React.ReactNode;
}

type AuthState = "loading" | "authenticated" | "unauthenticated";

export function ProtectedRoute({
  children,
  loadingFallback,
}: ProtectedRouteProps) {
  const router = useRouter();
  const { user, session, profile, loading, initialized, initialize } = useAuthStore();
  const [authState, setAuthState] = useState<AuthState>("loading");
  const [hasCheckedOnboarding, setHasCheckedOnboarding] = useState(false);

  /* Initialize auth store */
  const initializeAuth = useCallback(async () => {
    if (!initialized) {
      await initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  /* Determine auth state */
  useEffect(() => {
    if (!initialized || loading) {
      setAuthState("loading");
      return;
    }

    if (user && session && !user.is_anonymous) {
      setAuthState("authenticated");
    } else {
      setAuthState("unauthenticated");
    }
  }, [initialized, loading, user, session]);

  /* Redirect unauthenticated */
  useEffect(() => {
    if (authState === "unauthenticated") {
      router.replace("/auth/login");
    }
  }, [authState, router]);

  /* Check onboarding status - ONLY ONCE when profile loads */
  useEffect(() => {
    if (authState === "authenticated" && profile !== undefined && !hasCheckedOnboarding) {
      // Mark as checked immediately to prevent re-checks
      setHasCheckedOnboarding(true);
      
      // Only redirect if onboarding is NOT completed
      if (!profile || !profile.onboarding_completed) {
        router.replace("/onboarding");
      }
    }
  }, [authState, profile, hasCheckedOnboarding, router]);

  /* Hatch gate: redirect reps with hatch_required to learning flow */
  useEffect(() => {
    if (
      authState === "authenticated" &&
      profile &&
      hasCheckedOnboarding &&
      profile.onboarding_completed &&
      profile.hatch_required &&
      !["owner", "admin"].includes(profile.role)
    ) {
      const pathname = window.location.pathname;
      if (!pathname.startsWith("/hatch/learn")) {
        router.replace("/hatch/learn");
      }
    }
  }, [authState, profile, hasCheckedOnboarding, router]);

  /* Show loading while checking */
  if (authState === "loading" || (authState === "authenticated" && !hasCheckedOnboarding)) {
    if (loadingFallback) return <>{loadingFallback}</>;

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

  if (authState === "unauthenticated") {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  /* Only render children after onboarding check is done */
  return <>{children}</>;
}