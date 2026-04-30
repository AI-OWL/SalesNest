'use client';

import { ReactNode, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { SnHatchPageCanvas } from './SnHatchPageCanvas';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { HATCH_ADMIN_CANVAS_CLASS } from '@/components/hatch/hatchUiTokens';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';

/**
 * Program owner/admin layout: content beside the global SalesNest sidebar (navigation lives in Sidebar).
 */
/** Routes rendered inside this shell with command-center chrome (no canvas padding). */
const INNER_APP_CANVAS_PATH = /^\/(dashboard|workspace)(\/|$)/;

function HatchAdminShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isModuleEditor = /^\/hatch\/admin\/course\/modules\/[^/]+$/.test(pathname);
  const innerAppCanvas = INNER_APP_CANVAS_PATH.test(pathname);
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
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--bg)] font-sans text-[color:var(--t1)]">
      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden',
          isModuleEditor
            ? 'h-[100dvh] max-h-[100dvh] overflow-hidden overscroll-none'
            : innerAppCanvas
              ? 'min-h-0 flex-1 overflow-hidden'
              : 'min-h-screen overflow-y-auto',
        )}
      >
        {isModuleEditor ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
        ) : (
          <>
            <SnHatchPageCanvas
              fullBleed={innerAppCanvas}
              className={cn(HATCH_ADMIN_CANVAS_CLASS, innerAppCanvas && 'min-h-0 flex-1 pb-0')}
            >
              {children}
            </SnHatchPageCanvas>
            {/* Workspace scrolls as one column — footer lives inside command center. Other Hatch pages keep shell footer. */}
            {!innerAppCanvas ? <DashboardAppFooter /> : null}
          </>
        )}
      </div>
    </div>
  );
}

export function HatchAdminShell({ children }: { children: ReactNode }) {
  return <HatchAdminShellInner>{children}</HatchAdminShellInner>;
}
