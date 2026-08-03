"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User, Session } from "@supabase/supabase-js";
import { RouteMorphLoading } from "@/components/ui/route-morph-loading";
import { useAuthStore } from "@/store/authStore";
import { resolveIncompleteOnboardingEntryHref } from "@/lib/resolvePostAuthOnboardingHref";
import {
  userMustChangePassword,
  requiredPasswordChangeHref,
} from "@/lib/auth/mustChangePassword";
import {
  dnaReviewGateAllowedPath,
  profileNeedsDnaReview,
  teamDnaReviewHref,
} from "@/lib/auth/dnaReviewPending";
import { shouldSkipAdminTeamOnboarding } from "@/lib/repWorkspaceIntegrationsOnboarding";
import { useLoginSplashStore } from "@/store/loginSplashStore";
import { formatAuthErrorForUser } from "@/lib/auth/formatAuthErrorForUser";
import { useAppTopLoader } from "@/hooks/useAppTopLoader";
import { HATCH_WARN_ALERT_BANNER_CLASS } from "@/components/hatch/hatchUiTokens";
import { cn } from "@/lib/utils";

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
  /** Avoid indefinite shell skeleton when profile API is unreachable (e.g. backend down). */
  const [profileWaitTimedOut, setProfileWaitTimedOut] = useState(false);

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
      const redirect = pathname ? `?redirect=${encodeURIComponent(pathname)}` : "";
      router.replace(`/auth/login${redirect}`);
    }
  }, [authState, router, pathname]);

  useEffect(() => {
    setOnboardingRefreshUserId(null);
    setCheckingOnboarding(false);
    setProfileWaitTimedOut(false);
  }, [user?.id]);

  useEffect(() => {
    if (authState !== "authenticated" || profile !== null) {
      setProfileWaitTimedOut(false);
      return;
    }
    const id = window.setTimeout(() => setProfileWaitTimedOut(true), 20_000);
    return () => window.clearTimeout(id);
  }, [authState, profile]);

  useEffect(() => {
    if (authState !== "authenticated") return;

    if (userMustChangePassword(profile, user)) {
      const currentPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
      if (!currentPath.startsWith("/auth/required-password-change")) {
        const skipOnboarding = shouldSkipAdminTeamOnboarding(profile, role);
        const redirect = skipOnboarding ? "/home" : (pathname ?? undefined);
        router.replace(requiredPasswordChangeHref(redirect));
      }
      return;
    }

    if (profile === null) return;

    // Sales reps invited into an existing org never run product/team onboarding.
    if (shouldSkipAdminTeamOnboarding(profile, role)) return;

    if (profileNeedsDnaReview(profile)) {
      const currentPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
      const params =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      if (!dnaReviewGateAllowedPath(currentPath, params)) {
        router.replace(teamDnaReviewHref(profile.organization_id));
      }
      return;
    }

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

  const waitingForProfile =
    authState === "authenticated" && profile === null && !profileWaitTimedOut;
  const sessionLoading =
    authState === "loading" || waitingForProfile || checkingOnboarding;

  useAppTopLoader(sessionLoading);

  const hideLoginSplash = useLoginSplashStore((s) => s.hide);
  const splashActive = useLoginSplashStore((s) => s.active);

  // Keep login splash until destination pages dismiss it (seamless handoff).
  // Safety net so splash never sticks on non-workspace routes / failures.
  useEffect(() => {
    if (!splashActive) return;
    if (authState !== "authenticated" || waitingForProfile || checkingOnboarding) return;
    const id = window.setTimeout(() => hideLoginSplash(), 8_000);
    return () => window.clearTimeout(id);
  }, [splashActive, authState, waitingForProfile, checkingOnboarding, hideLoginSplash]);

  if (sessionLoading) {
    if (loadingFallback) return <>{loadingFallback}</>;
    return <RouteMorphLoading label="Verifying your session" />;
  }

  if (authState === "unauthenticated") {
    return <RouteMorphLoading label="Redirecting to sign in…" />;
  }

  const currentPath = pathname ?? "";
  const passwordChangeBlocking =
    userMustChangePassword(profile, user) &&
    !currentPath.startsWith("/auth/required-password-change");

  if (passwordChangeBlocking) {
    return <RouteMorphLoading label="Set your password to continue" />;
  }

  const dnaReviewBlocking =
    !shouldSkipAdminTeamOnboarding(profile, role) &&
    profile &&
    profileNeedsDnaReview(profile) &&
    !dnaReviewGateAllowedPath(
      currentPath,
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null,
    );

  if (dnaReviewBlocking) {
    return <RouteMorphLoading label="Review your Company DNA to continue" />;
  }

  return (
    <>
      {sessionTabNotice ? (
        <div
          role="status"
          className={cn(
            HATCH_WARN_ALERT_BANNER_CLASS,
            "fixed inset-x-0 top-0 z-[200] flex items-center justify-center gap-3 border-b px-4 py-2.5 text-center text-sm",
          )}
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
            className="shrink-0 rounded-md px-2 py-1 text-xs text-amber-800/80 hover:text-amber-900 dark:text-amber-100/80 dark:hover:text-amber-50"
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
