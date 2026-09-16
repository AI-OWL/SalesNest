import type { AppTourKind } from './types';

const VERSION = 'v1';

/** Accounts older than this are treated as already-joined (never auto-show). */
export const NEW_JOIN_TOUR_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

function key(userId: string, kind: AppTourKind) {
  return `sn-app-tour:${VERSION}:${userId}:${kind}`;
}

function onboardingData(profile: unknown): Record<string, unknown> | null {
  if (!profile || typeof profile !== 'object') return null;
  const od = (profile as { onboarding_data?: unknown }).onboarding_data;
  if (!od || typeof od !== 'object' || Array.isArray(od)) return null;
  return od as Record<string, unknown>;
}

export function profileHasSeenAppTour(profile: unknown): boolean {
  if (!profile || typeof profile !== 'object') return false;
  const row = profile as { app_tour_seen?: unknown };
  if (row.app_tour_seen === true) return true;
  return onboardingData(profile)?.app_tour_seen === true;
}

/** True when this account is past the first-join window. */
export function isExistingSalesNestMember(profile: unknown): boolean {
  if (!profile || typeof profile !== 'object') return true;
  const created = (profile as { created_at?: unknown }).created_at;
  if (typeof created !== 'string' || !created) return true;
  const ts = Date.parse(created);
  if (!Number.isFinite(ts)) return true;
  return Date.now() - ts > NEW_JOIN_TOUR_WINDOW_MS;
}

export function shouldAutoStartAppTour(
  userId: string,
  kind: AppTourKind,
  profile: unknown,
): boolean {
  if (hasCompletedAppTour(userId, kind)) return false;
  if (profileHasSeenAppTour(profile)) return false;
  if (isExistingSalesNestMember(profile)) return false;
  return true;
}

/** Any stored value means we should not auto-start again (offered, skipped, or completed). */
export function hasCompletedAppTour(userId: string, kind: AppTourKind): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(key(userId, kind)) != null;
  } catch {
    return true;
  }
}

/** Persist when the tour is auto-offered so refresh / next login does not re-trigger. */
export function markAppTourOffered(userId: string, kind: AppTourKind): void {
  if (typeof window === 'undefined') return;
  try {
    const k = key(userId, kind);
    if (localStorage.getItem(k) == null) {
      localStorage.setItem(k, 'offered');
    }
  } catch {
    /* ignore quota */
  }
}

export function markAppTourCompleted(userId: string, kind: AppTourKind): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key(userId, kind), 'completed');
  } catch {
    /* ignore quota */
  }
}

export function clearAppTourCompleted(userId: string, kind: AppTourKind): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(key(userId, kind));
  } catch {
    /* ignore quota */
  }
}
