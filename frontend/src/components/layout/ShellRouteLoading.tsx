'use client';

import { useAppTopLoader } from '@/hooks/useAppTopLoader';

/**
<<<<<<< HEAD
 * Shared `(shell)` route-segment loading — top blue bar only.
 * Keeps AppShell/sidebar mounted with no center morph or skeleton flash.
=======
 * Compatibility shim after rename to InAppRouteLoading.
 * Some local Next/.next caches still resolve this path.
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
 */
export default function ShellRouteLoading() {
  useAppTopLoader(true);
  return <span className="sr-only">Loading page</span>;
}
