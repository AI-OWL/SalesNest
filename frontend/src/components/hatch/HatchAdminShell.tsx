'use client';

import { ReactNode, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { HatchAdminSidebar } from './HatchAdminSidebar';
import { HatchAdminLayoutProvider, useHatchAdminLayout } from './HatchAdminLayoutContext';
import { SnHatchPageCanvas } from './SnHatchPageCanvas';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { HATCH_ADMIN_CANVAS_CLASS } from '@/components/hatch/hatchUiTokens';

/**
 * Hatch owner/admin chrome: full Hatch sidebar beside the collapsed SalesNest rail (see AppShell + Sidebar).
 * Colors follow global theme tokens (light / dark).
 * Module editor uses full width + fixed height so the canvas + AI panel can scroll internally.
 */
function HatchAdminShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isModuleEditor = /^\/hatch\/admin\/course\/modules\/[^/]+$/.test(pathname);
  const { sidebarWidthPx } = useHatchAdminLayout();
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const { fetchCompanyDna, fetchChecklist } = useHatchAdminStore.getState();
    void Promise.all([fetchCompanyDna({ prefetch: true }), fetchChecklist()]);
  }, []);

  useEffect(() => {
    const run = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
      const { fetchCompanyDna, fetchChecklist } = useHatchAdminStore.getState();
      void Promise.all([fetchCompanyDna({ prefetch: true }), fetchChecklist()]);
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
    <div className="flex min-h-screen min-w-0 bg-background font-sans text-foreground">
      <HatchAdminSidebar />
      {/* Reserve space for fixed Hatch aside (SalesNest rail is `w-14`; Hatch width is user-collapsible). */}
      <div
        className="shrink-0 transition-[width] duration-200 ease-out motion-reduce:transition-none"
        style={{ width: sidebarWidthPx }}
        aria-hidden
      />
      <div
        className={cn(
          'flex-1 min-w-0 overflow-x-hidden bg-background text-foreground',
          isModuleEditor
            ? // Full viewport: Hatch routes omit the global footer (see ConditionalAppLegalDisclaimer)
              'flex h-[100dvh] max-h-[100dvh] min-h-0 flex-col overflow-hidden overscroll-none'
            : 'min-h-screen overflow-y-auto',
        )}
      >
        {isModuleEditor ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
        ) : (
          <SnHatchPageCanvas className={HATCH_ADMIN_CANVAS_CLASS}>{children}</SnHatchPageCanvas>
        )}
      </div>
    </div>
  );
}

export function HatchAdminShell({ children }: { children: ReactNode }) {
  return (
    <HatchAdminLayoutProvider>
      <HatchAdminShellInner>{children}</HatchAdminShellInner>
    </HatchAdminLayoutProvider>
  );
}
