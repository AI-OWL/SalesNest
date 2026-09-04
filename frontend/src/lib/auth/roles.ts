import type { UserRole } from '@/store/authStore';

/** Dealership admin or group owner — can manage a unit. */
export function isStaffRole(role: UserRole | string | null | undefined): boolean {
  return role === 'admin' || role === 'owner';
}

export function isOwnerRole(role: UserRole | string | null | undefined): boolean {
  return role === 'owner';
}

export const ACTIVE_UNIT_STORAGE_KEY = 'sn-active-unit-id';

export function readActiveUnitId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(ACTIVE_UNIT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeActiveUnitId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) localStorage.setItem(ACTIVE_UNIT_STORAGE_KEY, id);
    else localStorage.removeItem(ACTIVE_UNIT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
