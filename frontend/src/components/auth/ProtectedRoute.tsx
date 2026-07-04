"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User, Session } from "@supabase/supabase-js";
import { RouteMorphLoading } from "@/components/ui/route-morph-loading";
import { useAuthStore } from "@/store/authStore";
import { resolveIncompleteOnboardingEntryHref } from "@/lib/resolvePostAuthOnboardingHref";
import {
  repNeedsWorkspaceIntegrationsOnboarding,
  repOnboardingAllowedPath,
  REP_WORKSPACE_INTEGRATIONS_PATH,
  shouldSkipAdminTeamOnboarding,
} from "@/lib/repWorkspaceIntegrationsOnboarding";
import { profileMustChangePassword, requiredPasswordChangeHref } from "@/lib/auth/mustChangePassword";
import {
  dnaReviewGateAllowedPath,
  profileNeedsDnaReview,
  teamDnaReviewHref,
} from "@/lib/auth/dnaReviewPending";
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
        router.replace(requiredPasswordChangeHref(pathname ?? undefined));
      }
      return;
    }

    if (role !== "salesrep" && profileNeedsDnaReview(profile)) {
      const currentPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
      const params =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      if (!dnaReviewGateAllowedPath(currentPath, params)) {
        router.replace(teamDnaReviewHref(profile.organization_id));
      }
      return;
    }

    if (shouldSkipAdminTeamOnboarding(profile, role)) {
      if (repNeedsWorkspaceIntegrationsOnboarding(profile, role)) {
        const currentPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
        if (!repOnboardingAllowedPath(currentPath)) {
          router.replace(REP_WORKSPACE_INTEGRATIONS_PATH);
        }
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
    router.replace(resolveIncompleteOnboardingEntryHref(profile, user, role));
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
      if (repNeedsWorkspaceIntegrationsOnboarding(profile, role)) {
        return;
      }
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
    return <RouteMorphLoading label="Redirecting to sign in…" />;
  }

  const currentPath = pathname ?? "";
  const dnaReviewBlocking =
    role !== "salesrep" &&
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
