"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Zap, Loader2 } from "lucide-react";

import { useAuthStore } from "@/store/authStore";
import { api } from "@/lib/api/authFetch";



interface ProtectedRouteProps {
  children: React.ReactNode;
  loadingFallback?: React.ReactNode;
}

export function ProtectedRoute({
  children,
  loadingFallback,
}: ProtectedRouteProps) {
  const router = useRouter();

  const {
    user,
    session,
    loading,
    initialized,
    initialize,
  } = useAuthStore();

  const [authState, setAuthState] = useState<
    "loading" | "authenticated" | "unauthenticated"
  >("loading");

  const [onboardingChecked, setOnboardingChecked] = useState(false);

  /* -------------------------
     Initialize auth store
  --------------------------*/
  const initializeAuth = useCallback(async () => {
    if (!initialized) {
      await initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  /* -------------------------
     Determine auth state
  --------------------------*/
  useEffect(() => {
    if (!initialized || loading) {
      setAuthState("loading");
      return;
    }

    if (user && session) {
      setAuthState("authenticated");
    } else {
      setAuthState("unauthenticated");
    }
  }, [initialized, loading, user, session]);

  /* -------------------------
     Redirect unauthenticated
  --------------------------*/
  useEffect(() => {
    if (authState === "unauthenticated") {
      router.replace("/auth/login");
    }
  }, [authState, router]);

  /* -------------------------
     Check onboarding status
     (AUTH-FETCH ONLY)
  --------------------------*/
  const checkOnboarding = useCallback(async () => {
    try {
      const res = await api.get<{ completed: boolean }>(
        "/api/onboarding/status"
      );

      if (res.status === 401) {
        router.replace("/auth/login");
        return;
      }

      if (res.error) {
        throw new Error(res.error);
      }

      if (!res.data?.completed) {
        router.replace("/onboarding");
        return;
      }

      setOnboardingChecked(true);
    } catch (err) {
      console.error("Onboarding check failed:", err);
      router.replace("/onboarding");
    }
  }, [router]);

  useEffect(() => {
    if (authState === "authenticated") {
      checkOnboarding();
    }
  }, [authState, checkOnboarding]);

  /* -------------------------
     Loading states
  --------------------------*/
  if (authState === "loading") {
    if (loadingFallback) return <>{loadingFallback}</>;

    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-16 h-16 border-4 border-primary/20 rounded-full animate-spin border-t-primary mx-auto" />
            <Zap className="w-6 h-6 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
          <p className="text-lg font-semibold text-foreground">Loading...</p>
          <p className="text-sm text-muted-foreground">
            Verifying authentication
          </p>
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

  if (!onboardingChecked) {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  /* -------------------------
     Authenticated + onboarded
  --------------------------*/
  return <>{children}</>;
}
