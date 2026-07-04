"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User, Session } from "@supabase/supabase-js";
import { RouteMorphLoading } from "@/components/ui/route-morph-loading";
import { useAuthStore } from "@/store/authStore";
import { resolveIncompleteOnboardingEntryHref } from "@/lib/resolvePostAuthOnboardingHref";
import { profileMustChangePassword, requiredPasswordChangeHref } from "@/lib/auth/mustChangePassword";
import {
  dnaReviewGateAllowedPath,
  profileNeedsDnaReview,
  teamDnaReviewHref,
} from "@/lib/auth/dnaReviewPending";
import {
  REP_WORKSPACE_INTEGRATIONS_PATH,
  repNeedsWorkspaceIntegrationsOnboarding,
  repOnboardingAllowedPath,
} from "@/lib/repWorkspaceIntegrationsOnboarding";
import { useLoginSplashStore } from "@/store/loginSplashStore";
import { formatAuthErrorForUser } from "@/lib/auth/formatAuthErrorForUser";
import { fetchOrgTrainingReadiness } from "@/lib/api/orgReadiness";

/** Reps are held out of the app until the org's training is ready; this is the holding page. */
const TRAINING_NOT_READY_PATH = "/training-not-ready";

/** Rep access gate cache — avoids re-fetch + full-screen loader on every AppShell navigation. */
let cachedRepBlockedUserId: string | null = null;
let cachedRepBlocked: boolean | null = null;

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
  /** Rep access gate: null = unknown (fail-open / don't block), true = held out, false = allowed. */
  const [repBlocked, setRepBlocked] = useState<boolean | null>(() => {
    if (role !== 'salesrep' || !user?.id) return null;
    if (cachedRepBlockedUserId === user.id && cachedRepBlocked !== null) return cachedRepBlocked;
    return null;
  });

  const authState = resolveAuthState(initialized, loading, user, session);
  const onTrainingNotReadyPath = (pathname ?? "").startsWith(TRAINING_NOT_READY_PATH);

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
    if (user?.id !== cachedRepBlockedUserId) {
      cachedRepBlockedUserId = null;
      cachedRepBlocked = null;
    }
  }, [user?.id]);

  // ── Rep access gate ──────────────────────────────────────────────────────
  // Only sales reps are gated; admins/owners are never blocked. Resolves to a
  // boolean once readiness is known, and FAILS OPEN (false) on error/timeout so
  // a rep is never wrongly locked out of the product.
  useEffect(() => {
    if (authState !== "authenticated" || profile === null) return;
    if (role !== "salesrep") {
      cachedRepBlockedUserId = user?.id ?? null;
      cachedRepBlocked = false;
      setRepBlocked(false);
      return;
    }
    if (user?.id && cachedRepBlockedUserId === user.id && cachedRepBlocked !== null) {
      setRepBlocked(cachedRepBlocked);
      return;
    }
    let cancelled = false;
    setRepBlocked(null);
    const failOpen = window.setTimeout(() => {
      if (!cancelled) {
        cachedRepBlockedUserId = user?.id ?? null;
        cachedRepBlocked = false;
        setRepBlocked(false);
      }
    }, 6000);
    void fetchOrgTrainingReadiness().then((readiness) => {
      if (cancelled) return;
      window.clearTimeout(failOpen);
      const blocked = readiness ? readiness.blocked === true : false;
      cachedRepBlockedUserId = user?.id ?? null;
      cachedRepBlocked = blocked;
      setRepBlocked(blocked);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(failOpen);
    };
  }, [authState, profile, role, user?.id]);

  useEffect(() => {
    if (authState !== "authenticated" || role !== "salesrep" || repBlocked === null) return;
    if (repBlocked && !onTrainingNotReadyPath) {
      router.replace(TRAINING_NOT_READY_PATH);
    } else if (!repBlocked && onTrainingNotReadyPath) {
      router.replace("/home");
    }
  }, [authState, role, repBlocked, onTrainingNotReadyPath, router]);

  useEffect(() => {
    if (authState !== "authenticated") return;
    if (profile === null) return;

    if (profileMustChangePassword(profile)) {
      const currentPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
      if (!currentPath.startsWith("/auth/required-password-change")) {
        const redirect =
          role === "salesrep" ? REP_WORKSPACE_INTEGRATIONS_PATH : (pathname ?? undefined);
        router.replace(requiredPasswordChangeHref(redirect));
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

    // Held-out reps go to the holding page (handled by the access-gate effect) and
    // must not also be routed into onboarding flows.
    if (role === "salesrep" && repBlocked === true) return;

    if (
      role === "salesrep" &&
      repNeedsWorkspaceIntegrationsOnboarding(profile, role)
    ) {
      const currentPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "");
      if (!repOnboardingAllowedPath(currentPath)) {
        router.replace(REP_WORKSPACE_INTEGRATIONS_PATH);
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
  }, [authState, profile, user, router, role, fetchProfile, onboardingRefreshUserId, checkingOnboarding, pathname, repBlocked]);

  useEffect(() => {
    const effectiveRole = (profile?.role ?? role) as string | undefined;
    if (effectiveRole === "salesrep" && repBlocked === true) return;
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
  }, [authState, profile, router, pathname, role, repBlocked]);

  const waitingForProfile = authState === "authenticated" && profile === null;
  /** Hold the loader for reps until the access gate resolves (fail-open via timeout). */
  const repGateResolving =
    authState === "authenticated" &&
    role === "salesrep" &&
    repBlocked === null &&
    !onTrainingNotReadyPath;

  const hideLoginSplash = useLoginSplashStore((s) => s.hide);

  useEffect(() => {
    if (authState !== "authenticated" || waitingForProfile || checkingOnboarding || repGateResolving) return;
    const id = window.setTimeout(() => hideLoginSplash(), 500);
    return () => window.clearTimeout(id);
  }, [authState, waitingForProfile, checkingOnboarding, repGateResolving, hideLoginSplash]);

  if (authState === "loading" || waitingForProfile || checkingOnboarding || repGateResolving) {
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
