'use client';

import { ReactNode, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { legacyPath } from '@/features/admin-portal/routes';
import { cn } from '@/lib/utils';
import { SnHatchPageCanvas } from './SnHatchPageCanvas';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { HATCH_ADMIN_CANVAS_CLASS } from '@/components/hatch/hatchUiTokens';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import {
  OwnerBranchGate,
  ownerPathAllowsWithoutBranch,
} from '@/features/owner-portfolio/branch';

/**
 * Program owner/admin layout: content beside the global SalesNest sidebar (navigation lives in Sidebar).
 */
/**
 * Routes rendered inside this shell with command-center chrome (no nested canvas padding).
 * Broad set so admin/owner pages match Overview full-width fit.
 */
const INNER_APP_CANVAS_PATH =
  /^\/(dashboard|workspace|owner|library|companydna|company-dna|team|analytics|flock|hatch\/admin|hatch\/(?!learn|setup|placement)|settings|billing|notifications|ops|profile)(\/|$)/;
/** Command-center pages own their own inner scroll. Owner pages scroll in this shell. */
const VIEWPORT_LOCKED_PATH = /^\/(dashboard|workspace)(\/|$)/;

/** Company Information/checklist are used on Hatch admin, DNA, and library — not on every owner page. */
const DNA_PREFETCH_PATH =
  /^\/(hatch\/admin|companydna|company-dna|library)(\/|$)/;

function HatchAdminShellInner({ children }: { children: ReactNode }) {
  const pathname = legacyPath(usePathname() ?? '');
  const role = useAuthRole();
  const isOwner = isOwnerRole(role);
  const isModuleEditor = /^\/hatch\/admin\/course\/modules\/[^/]+$/.test(pathname);
  const innerAppCanvas = INNER_APP_CANVAS_PATH.test(pathname);
  const isLibraryLesson = /^\/library\/courses\/[^/]+\/modules\/[^/]+\/lessons\//.test(pathname);
  const lockViewport = isModuleEditor || isLibraryLesson || VIEWPORT_LOCKED_PATH.test(pathname);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gateOwnerContent =
    isOwner && !ownerPathAllowsWithoutBranch(pathname) && !isModuleEditor;
  const prefetchDna = DNA_PREFETCH_PATH.test(pathname);

  useEffect(() => {
    if (!prefetchDna) return;
    // Let Command Center claim DB connections first — DNA prefetch was racing it
    // and contributing to multi-second hangs on cold start.
    const timer = window.setTimeout(() => {
      const { fetchCompanyDna, fetchChecklist } = useHatchAdminStore.getState();
      void Promise.all([fetchCompanyDna({ prefetch: true }), fetchChecklist()]);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [prefetchDna]);

  useEffect(() => {
    if (!prefetchDna) return;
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
  }, [prefetchDna]);

  const body = gateOwnerContent ? <OwnerBranchGate>{children}</OwnerBranchGate> : children;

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
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{body}</div>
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
            {body}
          </SnHatchPageCanvas>
        )}
      </div>
    </div>
  );
}

export function HatchAdminShell({ children }: { children: ReactNode }) {
  return <HatchAdminShellInner>{children}</HatchAdminShellInner>;
}
