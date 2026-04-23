'use client';

import { ReactNode, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { SnHatchPageCanvas } from './SnHatchPageCanvas';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { HATCH_ADMIN_CANVAS_CLASS } from '@/components/hatch/hatchUiTokens';
import { AppLegalDisclaimer } from '@/components/layout/AppLegalDisclaimer';

/**
 * Program owner/admin layout: content beside the global SalesNest sidebar (navigation lives in Sidebar).
 */
function HatchAdminShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const isModuleEditor = /^\/hatch\/admin\/course\/modules\/[^/]+$/.test(pathname);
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
      <div
        className={cn(
          'flex-1 min-w-0 overflow-x-hidden bg-background text-foreground',
          isModuleEditor
            ? 'flex h-[100dvh] max-h-[100dvh] min-h-0 flex-col overflow-hidden overscroll-none'
            : 'min-h-screen overflow-y-auto',
        )}
      >
        {isModuleEditor ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
        ) : (
          <>
            <SnHatchPageCanvas className={HATCH_ADMIN_CANVAS_CLASS}>{children}</SnHatchPageCanvas>
            <div className="mx-auto w-full max-w-[1380px] px-4 pb-8 pt-4 sm:px-6 lg:px-8">
              <AppLegalDisclaimer
                className="rounded-lg border border-border/60 bg-muted/30 px-3 py-3 dark:border-white/10 dark:bg-[#161c2c]/80"
                contentWrapperClassName="mx-auto max-w-4xl text-left"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function HatchAdminShell({ children }: { children: ReactNode }) {
  return <HatchAdminShellInner>{children}</HatchAdminShellInner>;
}
