"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { RouteMorphLoading } from "@/components/ui/route-morph-loading";
import { useAuthStore } from "@/store/authStore";
import { isFirstTimeCompanyDnaOnboardingUser } from "@/lib/firstTimeCompanyDnaOnboarding";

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
  const { user, session, profile, loading, initialized, initialize, fetchProfile, role } = useAuthStore();
  const [authState, setAuthState] = useState<AuthState>("loading");
  const [onboardingRefreshUserId, setOnboardingRefreshUserId] = useState<string | null>(null);
  const [checkingOnboarding, setCheckingOnboarding] = useState(false);

  /* Initialize auth store */
  const initializeAuth = useCallback(async () => {
    if (!initialized) {
      await initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  useEffect(() => {
    setOnboardingRefreshUserId(null);
    setCheckingOnboarding(false);
  }, [user?.id]);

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

  /**
   * `onboarding_completed` must be read from the Zustand store on every change.
   * Do not snapshot once: after complete-team, fetchProfile merges the real DB
   * flag and the store updates — this effect must re-run and stop redirecting.
   * While `profile === null`, the user row is not loaded yet; do not send them
   * to /onboarding (avoids a race with the first Supabase read).
   *
   * Sales reps (role === 'salesrep') never complete onboarding — they are
   * invited into an existing org and should go straight to /home. Exempting
   * them here prevents the redirect loop caused by onboarding_completed: false.
   */
  useEffect(() => {
    if (authState !== "authenticated") return;
    if (profile === null) return;
    // Sales reps skip onboarding entirely — never redirect them to /onboarding
    if (role === "salesrep") return;
    if (profile.onboarding_completed) return;
    if (checkingOnboarding) return;
    const userId = user?.id ?? null;
    if (userId && onboardingRefreshUserId !== userId) {
      let cancelled = false;
      setCheckingOnboarding(true);
      void fetchProfile().finally(() => {
        if (cancelled) return;
        setOnboardingRefreshUserId(userId);
        setCheckingOnboarding(false);
      });
      return () => {
        cancelled = true;
      };
    }
    if (isFirstTimeCompanyDnaOnboardingUser(profile, user)) {
      router.replace("/onboarding/company-dna");
      return;
    }
    router.replace("/onboarding");
  }, [authState, profile, user, router, role, fetchProfile, onboardingRefreshUserId, checkingOnboarding]);

  /* Hatch gate: redirect reps with hatch_required to learning flow */
  useEffect(() => {
    if (
      authState === "authenticated" &&
      profile &&
      profile.onboarding_completed &&
      profile.hatch_required &&
      !["owner", "admin"].includes(profile.role)
    ) {
      const pathname = window.location.pathname;
      if (!pathname.startsWith("/hatch/learn")) {
        router.replace("/hatch/learn");
      }
    }
  }, [authState, profile, router]);

  /* Show loading until we have a profile object (at least one fetch) for gated routes */
  if (authState === "loading" || (authState === "authenticated" && (profile === null || checkingOnboarding))) {
    if (loadingFallback) return <>{loadingFallback}</>;
    return <RouteMorphLoading label="Verifying your session" />;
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