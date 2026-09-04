'use client';

import { ReactNode, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { SnHatchPageCanvas } from './SnHatchPageCanvas';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { HATCH_ADMIN_CANVAS_CLASS } from '@/components/hatch/hatchUiTokens';
/**
 * Program owner/admin layout: content beside the global SalesNest sidebar (navigation lives in Sidebar).
 */
/** Routes rendered inside this shell with command-center chrome (no canvas padding). */
const INNER_APP_CANVAS_PATH = /^\/(dashboard|workspace|owner)(\/|$)/;
/** Command-center pages own their own inner scroll. Owner pages scroll in this shell. */
const VIEWPORT_LOCKED_PATH = /^\/(dashboard|workspace)(\/|$)/;

function HatchAdminShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isModuleEditor = /^\/hatch\/admin\/course\/modules\/[^/]+$/.test(pathname);
  const innerAppCanvas = INNER_APP_CANVAS_PATH.test(pathname);
  const lockViewport = isModuleEditor || VIEWPORT_LOCKED_PATH.test(pathname);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Let Command Center claim DB connections first — DNA prefetch was racing it
    // and contributing to multi-second hangs on cold start.
    const timer = window.setTimeout(() => {
      const { fetchCompanyDna, fetchChecklist } = useHatchAdminStore.getState();
      void Promise.all([fetchCompanyDna({ prefetch: true }), fetchChecklist()]);
    }, 1200);
    return () => window.clearTimeout(timer);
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
          // Stay within AppShell's flex column — do not re-apply 100dvh or the editor clips/can't scroll.
          lockViewport
            ? 'min-h-0 flex-1 overflow-hidden'
            : 'min-h-0 flex-1 overflow-y-auto',
        )}
      >
        {isModuleEditor ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
        ) : (
          <SnHatchPageCanvas
            fullBleed={innerAppCanvas}
            fillContent={!lockViewport}
            className={cn(
              HATCH_ADMIN_CANVAS_CLASS,
              innerAppCanvas && 'pb-0',
              lockViewport && 'min-h-0 flex-1',
            )}
          >
            {children}
          </SnHatchPageCanvas>
        )}
      </div>
    </div>
  );
}

export function HatchAdminShell({ children }: { children: ReactNode }) {
  return <HatchAdminShellInner>{children}</HatchAdminShellInner>;
}
