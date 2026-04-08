'use client';

import { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { HatchAdminSidebar } from './HatchAdminSidebar';

/**
 * Hatch owner/admin chrome: full Hatch sidebar beside the collapsed SalesNest rail (see AppShell + Sidebar).
 * Colors follow global theme tokens (light / dark).
 * Module editor uses full width + fixed height so the canvas + AI panel can scroll internally.
 */
export function HatchAdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isModuleEditor = /^\/hatch\/admin\/course\/modules\/[^/]+$/.test(pathname);

  return (
    <div className="flex min-h-screen min-w-0 bg-background text-foreground">
      <HatchAdminSidebar />
      {/* Reserve space for fixed sidebar (`left-14` = 56px SalesNest rail + 220px Hatch = offset from viewport) */}
      <div className="w-[220px] shrink-0" aria-hidden />
      <div
        className={cn(
          'flex-1 min-w-0 overflow-x-hidden bg-background',
          isModuleEditor
            ? // Full viewport: Hatch routes omit the global footer (see ConditionalAppLegalDisclaimer)
              'flex h-[100dvh] max-h-[100dvh] min-h-0 flex-col overflow-hidden overscroll-none'
            : 'min-h-screen overflow-y-auto',
        )}
      >
        <div
          className={cn(
            isModuleEditor ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden' : 'mx-auto w-full max-w-6xl px-6 py-8',
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
