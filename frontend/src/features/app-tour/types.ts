import type { UserRole } from '@/store/authStore';

/** Tour variant , admins/owners/managers share the operator tour. */
export type AppTourKind = 'salesrep' | 'admin';

export type TourStepPlacement = 'center' | 'right' | 'left' | 'bottom';

export type AppTourStep = {
  id: string;
  /** `data-tour-id` on a DOM node; omit for centered welcome / finish steps. */
  target?: string;
  title: string;
  body: string;
  placement?: TourStepPlacement;
  /** Navigate here before highlighting (optional). */
  route?: string;
};

export function tourKindForRole(role: UserRole): AppTourKind {
  return role === 'salesrep' ? 'salesrep' : 'admin';
}
