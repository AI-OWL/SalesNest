"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User, Session } from "@supabase/supabase-js";
import { RouteMorphLoading } from "@/components/ui/route-morph-loading";
import { useAuthStore } from "@/store/authStore";
import { isFirstTimeCompanyDnaOnboardingUser } from "@/lib/firstTimeCompanyDnaOnboarding";
import { profileMustChangePassword } from "@/lib/auth/mustChangePassword";
import { useLoginSplashStore } from "@/store/loginSplashStore";
import { formatAuthErrorForUser } from "@/lib/auth/formatAuthErrorForUser";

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
  const [sessionTabNotice, setSessionTabNotice] = useState<string | null>(null);

  const authState = resolveAuthState(initialized, loading, user, session);

  useEffect(() => {
    if (!initialized) {
      void initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return;
      if (!event.key?.includes("-auth-token")) return;
      setSessionTabNotice(
        formatAuthErrorForUser(
          "Multiple GoTrueClient instances detected in the same browser context",
        ),
      );
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (authState === "unauthenticated") {
      router.replace("/auth/login");
    }
  }, [authState, router]);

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
    if (isFirstTimeCompanyDnaOnboardingUser(profile, user)) {
      router.replace("/onboarding/company-dna");
      return;
    }
    router.replace("/onboarding");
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

  return (
    <>
      {sessionTabNotice ? (
        <div
          role="status"
          className="fixed inset-x-0 top-0 z-[200] flex items-center justify-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center text-sm text-amber-50"
        >
          <span>{sessionTabNotice}</span>
          <button
            type="button"
            className="shrink-0 rounded-md border border-amber-500/35 px-2.5 py-1 text-xs font-medium hover:bg-amber-500/15"
            onClick={() => window.location.reload()}
          >
            Refresh
          </button>
          <button
            type="button"
            className="shrink-0 rounded-md px-2 py-1 text-xs text-amber-100/80 hover:text-amber-50"
            onClick={() => setSessionTabNotice(null)}
            aria-label="Dismiss"
          >
            Dismiss
          </button>
        </div>
      ) : null}
      {children}
    </>
  );
}
