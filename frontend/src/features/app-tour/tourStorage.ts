import type { AppTourKind } from './types';

const VERSION = 'v1';

function key(userId: string, kind: AppTourKind) {
  return `sn-app-tour:${VERSION}:${userId}:${kind}`;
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
