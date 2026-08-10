'use client';

import { useAppTopLoader } from '@/hooks/useAppTopLoader';

/**
 * Shared `(shell)` route-segment loading — top blue bar only.
 * Keeps AppShell/sidebar mounted with no center morph or skeleton flash.
 * Also acts as a compatibility shim after rename to InAppRouteLoading
 * (some local Next/.next caches still resolve this path).
 */
export default function ShellRouteLoading() {
  useAppTopLoader(true);
  return <span className="sr-only">Loading page</span>;
}
