'use client';

import { ReactNode, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { HatchAdminSidebar } from './HatchAdminSidebar';
import { SnHatchPageCanvas } from './SnHatchPageCanvas';
import { useHatchAdminStore } from '@/store/hatchAdminStore';

/**
 * Hatch owner/admin chrome: full Hatch sidebar beside the collapsed SalesNest rail (see AppShell + Sidebar).
 * Colors follow global theme tokens (light / dark).
 * Module editor uses full width + fixed height so the canvas + AI panel can scroll internally.
 */
export function HatchAdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isModuleEditor = /^\/hatch\/admin\/course\/modules\/[^/]+$/.test(pathname);
  /** Owner training dashboard: plain background + calm cards (no stacked mesh + glass on every tile). */
  const calmPageCanvas =
    pathname === '/hatch/dashboard' || pathname === '/hatch/dashboard/';
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const run = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
      const { fetchCompanyDna, fetchChecklist } = useHatchAdminStore.getState();
      void fetchCompanyDna({ silent: true });
      void fetchChecklist();
    };
    const schedule = () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(run, 320);
    };
    document.addEventListener('visibilitychange', schedule);
    return () => {
      document.removeEventListener('visibilitychange', schedule);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, []);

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
        {isModuleEditor ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
        ) : (
          <SnHatchPageCanvas hideGradient={calmPageCanvas}>{children}</SnHatchPageCanvas>
        )}
      </div>
    </div>
  );
}
