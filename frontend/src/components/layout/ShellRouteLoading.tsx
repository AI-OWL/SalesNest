'use client';

import { useAppTopLoader } from '@/hooks/useAppTopLoader';

/**
 * Shared `(shell)` route-segment loading — top blue bar only.
 * Keeps AppShell/sidebar mounted with no center morph or skeleton flash.
 */
export default function ShellRouteLoading() {
  useAppTopLoader(true);
  return <span className="sr-only">Loading page</span>;
}
