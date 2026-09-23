import type { UserRole } from '@/store/authStore';

/** SalesNest platform operator (internal ops console). */
export function isPlatformAdminRole(role: UserRole | string | null | undefined): boolean {
  const r = (role ?? '').toLowerCase();
  return r === 'salesnest-admin' || r === 'salesnest_admin';
}

/** Dealership admin or group owner — can manage a unit. */
export function isStaffRole(role: UserRole | string | null | undefined): boolean {
  if (isPlatformAdminRole(role)) return false;
  return role === 'admin' || role === 'owner';
}

export function isOwnerRole(role: UserRole | string | null | undefined): boolean {
  if (isPlatformAdminRole(role)) return false;
  return role === 'owner';
}

export const ACTIVE_UNIT_STORAGE_KEY = 'sn-active-unit-id';

/** Fired after the owner checks out a rooftop (Branches, Portfolio Health dropdown, etc.). */
export const ACTIVE_UNIT_CHANGED_EVENT = 'sn-active-unit-changed';

export function readActiveUnitId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACTIVE_UNIT_STORAGE_KEY);
    if (!raw) return null;
    return raw;
  } catch {
    return null;
  }
}

/** True when the owner chose “All portfolio”, not merely a missing key. */
export function isExplicitPortfolioAll(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(ACTIVE_UNIT_STORAGE_KEY) === '';
  } catch {
    return false;
  }
}

export function writeActiveUnitId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) localStorage.setItem(ACTIVE_UNIT_STORAGE_KEY, id);
    else localStorage.setItem(ACTIVE_UNIT_STORAGE_KEY, '');
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(ACTIVE_UNIT_CHANGED_EVENT, { detail: id }));
}
