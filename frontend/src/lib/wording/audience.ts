import type { UserRole } from '@/store/authStore';

/** Who the screen is speaking to. Manager and Admin share one operational voice. */
export type WordingAudience = 'rep' | 'manager' | 'owner' | 'company';

/**
 * Map the session role onto a wording audience.
 * Platform operators stay on the manager voice here; company-head copy is opt-in
 * via `company` when a screen is explicitly a revenue view.
 */
export function audienceFromRole(role: UserRole | string | null | undefined): WordingAudience {
  const value = (role ?? '').toLowerCase().replace(/_/g, '-');
  if (value === 'salesrep' || value === 'rep') return 'rep';
  if (value === 'owner') return 'owner';
  if (value === 'cfo' || value === 'company-head' || value === 'company') return 'company';
  return 'manager';
}
