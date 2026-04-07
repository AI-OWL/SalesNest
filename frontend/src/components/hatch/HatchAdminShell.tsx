'use client';

import { ReactNode } from 'react';
import { HatchAdminSidebar } from './HatchAdminSidebar';

/**
 * Hatch owner/admin chrome: full Hatch sidebar beside the collapsed SalesNest rail (see AppShell + Sidebar).
 * Colors follow global theme tokens (light / dark).
 */
export function HatchAdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen min-w-0 bg-background text-foreground">
      <HatchAdminSidebar />
      {/* Reserve space for fixed sidebar (`left-14` = 56px SalesNest rail + 220px Hatch = offset from viewport) */}
      <div className="w-[220px] shrink-0" aria-hidden />
      <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden bg-background">
        <div className="mx-auto w-full max-w-6xl px-6 py-8">{children}</div>
      </div>
    </div>
  );
}
