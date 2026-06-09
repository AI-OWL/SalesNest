"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User, Session } from "@supabase/supabase-js";
import { RouteMorphLoading } from "@/components/ui/route-morph-loading";
import { useAuthStore } from "@/store/authStore";
import { resolveIncompleteOnboardingEntryHref } from "@/lib/resolvePostAuthOnboardingHref";
import { profileMustChangePassword } from "@/lib/auth/mustChangePassword";
import { useLoginSplashStore } from "@/store/loginSplashStore";

interface ProtectedRouteProps {
  children: React.ReactNode;
  loadingFallback?: React.ReactNode;
}

type AuthState = "loading" | "authenticated" | "unauthenticated";

/** Sync from the store so navigations do not flash a full-screen loader while effects catch up. */
function resolveAuthState(
  initialized: boolean,
  loading: boolean,
  user: User | null,
  session: Session | null,
): AuthState {
  if (!initialized) return "loading";
  if (user && session && !user.is_anonymous) return "authenticated";
  if (loading) return "loading";
  return "unauthenticated";
}

export function ProtectedRoute({
  children,
  loadingFallback,
}: ProtectedRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, session, profile, loading, initialized, initialize, fetchProfile, role } = useAuthStore();
  const [onboardingRefreshUserId, setOnboardingRefreshUserId] = useState<string | null>(null);
  const [checkingOnboarding, setCheckingOnboarding] = useState(false);

  const authState = resolveAuthState(initialized, loading, user, session);

  useEffect(() => {
    if (!initialized) {
      void initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    if (authState === "unauthenticated") {
      const redirect = pathname ? `?redirect=${encodeURIComponent(pathname)}` : "";
      router.replace(`/auth/login${redirect}`);
    }
  }, [authState, router, pathname]);

  useEffect(() => {
    setOnboardingRefreshUserId(null);
    setCheckingOnboarding(false);
  }, [user?.id]);

  useEffect(() => {
    if (authState !== "authenticated") return;
    if (profile === null) return;

    if (profileMustChangePassword(profile)) {
      const currentPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
      if (!currentPath.startsWith("/auth/required-password-change")) {
        router.replace("/auth/required-password-change");
      }
      return;
    }

    if (role === "salesrep") return;
    if (profile.onboarding_completed) return;
    if (checkingOnboarding) return;
    const userId = user?.id ?? null;
    if (userId && onboardingRefreshUserId !== userId) {
      let cancelled = false;
      setCheckingOnboarding(true);
      void Promise.race([
        fetchProfile(),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 8_000);
        }),
      ]).finally(() => {
        if (cancelled) return;
        setOnboardingRefreshUserId(userId);
        setCheckingOnboarding(false);
      });
      return () => {
        cancelled = true;
      };
    }
    router.replace(resolveIncompleteOnboardingEntryHref(profile, user));
  }, [authState, profile, user, router, role, fetchProfile, onboardingRefreshUserId, checkingOnboarding, pathname]);

  useEffect(() => {
    const effectiveRole = (profile?.role ?? role) as string | undefined;
    if (
      authState === "authenticated" &&
      profile &&
      !profileMustChangePassword(profile) &&
      profile.onboarding_completed &&
      profile.hatch_required &&
      effectiveRole === "salesrep"
    ) {
      const currentPath = pathname ?? window.location.pathname;
      if (!currentPath.startsWith("/hatch/learn")) {
        router.replace("/hatch/learn");
      }
    }
  }, [authState, profile, router, pathname, role]);

  const waitingForProfile = authState === "authenticated" && profile === null;

  const hideLoginSplash = useLoginSplashStore((s) => s.hide);

  useEffect(() => {
    if (authState !== "authenticated" || waitingForProfile || checkingOnboarding) return;
    const id = window.setTimeout(() => hideLoginSplash(), 500);
    return () => window.clearTimeout(id);
  }, [authState, waitingForProfile, checkingOnboarding, hideLoginSplash]);

  if (authState === "loading" || waitingForProfile || checkingOnboarding) {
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

  return <>{children}</>;
}
