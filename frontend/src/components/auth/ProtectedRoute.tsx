"use client";

import { useEffect, useState, useCallback, useLayoutEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingStatus, SkRect, SkText, SnLoadingBar } from "@/components/ui/SalesNestSkeleton";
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

  /* Skip the full-screen auth shell when the store already has a completed profile (fast revisit). */
  useLayoutEffect(() => {
    if (!initialized || loading) return;
    if (user && session && !user.is_anonymous && profile?.onboarding_completed) {
      setHasCheckedOnboarding(true);
    }
  }, [initialized, loading, user, session, profile]);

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
      <div className="min-h-screen bg-background">
        <SnLoadingBar fullWidth />
        <div className="mx-auto flex max-w-md flex-col gap-4 px-6 py-16">
          <LoadingStatus page="SalesNest" detail="verifying your session and workspace access" />
          <SkText width="100%" height={14} borderRadius={4} />
          <SkText width="85%" height={14} borderRadius={4} />
          <SkRect width="100%" height={160} borderRadius={12} />
          <div className="grid grid-cols-2 gap-3">
            <SkRect height={72} borderRadius={10} />
            <SkRect height={72} borderRadius={10} />
          </div>
        </div>
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <p className="text-sm text-muted-foreground">Redirecting to sign in…</p>
      </div>
    );
  }

  /* Only render children after onboarding check is done */
  return <>{children}</>;
}