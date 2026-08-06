'use client';

import { useAppTopLoader } from '@/hooks/useAppTopLoader';

/**
 * Compatibility shim after rename to InAppRouteLoading.
 * Some local Next/.next caches still resolve this path.
 */
export default function ShellRouteLoading() {
  useAppTopLoader(true);
  return <span className="sr-only">Loading page</span>;
}
