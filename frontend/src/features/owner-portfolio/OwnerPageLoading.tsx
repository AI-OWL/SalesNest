'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/**
 * Owner loading — top blue progress bar only (same as hatch admin `loading.tsx`).
 * No in-page skeletons or KPI placeholder state.
 */
export function OwnerPageLoading({ label = 'Loading workspace' }: { label?: string }) {
  return <RouteMorphLoading label={label} variant="embedded" />;
}

/** Lazy tab / dynamic panel — same treatment; parent shell stays visible. */
export function OwnerPanelLoading(props: { label?: string }) {
  return <OwnerPageLoading {...props} />;
}