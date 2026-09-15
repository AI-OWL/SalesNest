'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useAuthRole, useAuthRoleReady } from '@/lib/auth/useAuthRole';
import { AppTourOverlay } from './AppTourOverlay';
import { persistAppTourSeenOnServer } from './persistAppTourSeen';
import {
  hasCompletedAppTour,
  isExistingSalesNestMember,
  markAppTourOffered,
  profileHasSeenAppTour,
  shouldAutoStartAppTour,
} from './tourStorage';
import { tourKindForRole } from './types';
import { useAppTourStore } from './useAppTourStore';

const AUTO_START_DELAY_MS = 900;

/** Paths where we never auto-start (initial company onboarding, auth, marketing). */
function isExcludedPath(pathname: string): boolean {
  return (
    pathname.startsWith('/onboarding') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/lp') ||
    pathname.startsWith('/invite')
  );
}

export function AppTourProvider() {
  const pathname = usePathname() ?? '';
  const { user, initialized: authInitialized, session, profile } = useAuthStore();
  const role = useAuthRole();
  const roleReady = useAuthRoleReady();
  const startTour = useAppTourStore((s) => s.startTour);
  const active = useAppTourStore((s) => s.active);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    if (active || autoStartedRef.current) return;
    if (!authInitialized || !session || !user?.id || user.is_anonymous || !roleReady || !role) return;
    if (profile == null) return;
    if (isExcludedPath(pathname)) return;

    const kind = tourKindForRole(role);
    if (profileHasSeenAppTour(profile) || hasCompletedAppTour(user.id, kind)) return;

    // Returning members: never auto-open; record so other browsers stay quiet too.
    if (isExistingSalesNestMember(profile)) {
      autoStartedRef.current = true;
      markAppTourOffered(user.id, kind);
      void persistAppTourSeenOnServer();
      return;
    }

    if (!shouldAutoStartAppTour(user.id, kind, profile)) return;

    const timer = window.setTimeout(() => {
      if (!shouldAutoStartAppTour(user.id, kind, useAuthStore.getState().profile)) return;
      autoStartedRef.current = true;
      markAppTourOffered(user.id, kind);
      void persistAppTourSeenOnServer();
      startTour({ kind, userId: user.id, force: false });
    }, AUTO_START_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [
    active,
    authInitialized,
    session,
    user?.id,
    user?.is_anonymous,
    profile,
    role,
    roleReady,
    pathname,
    startTour,
  ]);

  return <AppTourOverlay />;
}

/** Imperative restart — Settings → Help */
export function restartAppTourForCurrentUser(): boolean {
  const { user, role } = useAuthStore.getState();
  if (!user?.id || user.is_anonymous || !role) return false;
  const kind = tourKindForRole(role);
  useAppTourStore.getState().startTour({ kind, userId: user.id, force: true });
  return true;
}
