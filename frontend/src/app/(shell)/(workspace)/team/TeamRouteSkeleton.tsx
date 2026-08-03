'use client';

import ShellRouteLoading from '@/components/layout/ShellRouteLoading';

/** Shared loading for `/team` , top bar only (sidebar stays mounted). */
export function TeamRouteSkeleton() {
  return <ShellRouteLoading />;
}
