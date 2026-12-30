'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { companyDnaWorkspaceQueryOptions } from '@/lib/companyDnaQuery';
import { orgDisplayNameFromProfile, pickBestOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { organizationNameFromProfile } from '@/lib/utils/display';
import { useAuthStore } from '@/store/authStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';

/** Labels mirror the admin sidebar. Routes not listed (editors, live sessions, setup) get no bar. */
const PAGE_LABELS: [RegExp, string][] = [
  [/^\/(workspace|dashboard|hatch\/admin)\/?$/, 'Overview'],
  [/^\/team\/calls/, 'Team calls'],
  [/^\/(team|teams|my-teams|sessions)(\/|$)/, 'Your Team'],
  [/^\/(companydna|company-dna|hatch\/admin\/company-dna)(\/|$)/, 'Company DNA'],
  [/^\/analytics(\/|$)/, 'Analytics'],
  [/^\/library\/create\/?$/, 'Create training'],
  [/^\/(library|lab)(\/|$)|^\/hatch\/admin\/course\/?$/, 'Courses'],
  [/^\/training\/history(\/|$)/, 'Practice history'],
  [/^\/training(\/scenarios(\/.*)?)?\/?$/, 'Role play'],
  [/^\/settings\/integrations\/?$/, 'Integrations'],
  [/^\/settings\/?$/, 'Account'],
  [/^\/home\/call-insights(\/|$)/, 'Call coaching'],
  [/^\/notifications(\/|$)/, 'Notifications'],
  [/^\/billing\/?$/, 'Billing'],
  [/^\/profile(\/|$)/, 'Profile'],
  [/^\/flock(\/|$)/, 'Flock'],
  [/^\/work-board(\/|$)/, 'Work board'],
  [/^\/reports(\/|$)/, 'Reports'],
];

export function workspacePageLabel(pathname: string): string | null {
  return PAGE_LABELS.find(([re]) => re.test(pathname))?.[1] ?? null;
}

type TopBarSlot = {
  enabled: boolean;
  slot: HTMLElement | null;
  setSlot: (el: HTMLElement | null) => void;
};
const TopBarContext = createContext<TopBarSlot | null>(null);

/** Always mounted so toggling the bar never remounts the page. Nested AppShells reuse the outer one. */
export function WorkspaceTopBarProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const outer = useContext(TopBarContext);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ enabled, slot, setSlot }), [enabled, slot]);
  return <TopBarContext.Provider value={outer ?? value}>{children}</TopBarContext.Provider>;
}

export function useInsideWorkspaceTopBar() {
  return useContext(TopBarContext) !== null;
}

/** Renders page controls on the right of the top bar, or in place when there is no bar. */
export function WorkspaceTopBarActions({ children }: { children: ReactNode }) {
  const ctx = useContext(TopBarContext);
  if (!ctx?.enabled) return <>{children}</>;
  return ctx.slot ? createPortal(children, ctx.slot) : null;
}

export function WorkspaceTopBar({ page }: { page: string }) {
  const ctx = useContext(TopBarContext);
  const profile = useAuthStore((s) => s.profile);
  const orgName = useHatchAdminStore(
    (s) => (s.enhancedDashboard ?? s.dashboard)?.organization_name?.trim() || '',
  );
  const { data: dna } = useQuery(companyDnaWorkspaceQueryOptions());
  const company =
    pickBestOrgDisplayName([
      orgName,
      organizationNameFromProfile(profile),
      dna?.company_name,
      orgDisplayNameFromProfile(profile),
    ]) ?? '';

  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[color:var(--line)] bg-[color:var(--s1)] px-4 py-2 sm:px-7">
      <nav aria-label="Breadcrumb" className="flex min-h-7 min-w-0 items-center md:min-h-9">
        <ol className="flex min-w-0 items-center gap-2 text-sn-sm">
          {company ? (
            <>
              <li className="min-w-0 truncate text-[color:var(--t2)]" title={company}>
                {company}
              </li>
              <li aria-hidden className="text-[color:var(--t3)]">
                /
              </li>
            </>
          ) : null}
          <li aria-current="page" className="shrink-0 font-semibold text-[color:var(--t1)]">
            {page}
          </li>
        </ol>
      </nav>
      <div ref={ctx?.setSlot} className="flex min-w-0 items-center empty:hidden" />
    </header>
  );
}
