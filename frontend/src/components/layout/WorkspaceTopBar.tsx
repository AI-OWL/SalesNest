'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { isStaffRole } from '@/lib/auth/roles';
import { companyDnaWorkspaceQueryOptions } from '@/lib/companyDnaQuery';
import { orgDisplayNameFromProfile, pickBestOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { organizationNameFromProfile } from '@/lib/utils/display';
import { useAuthStore } from '@/store/authStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { displayStoreName, useAdminStores } from './StoreSwitcher';

/** Labels mirror the sidebar. */
const PAGE_LABELS: [RegExp, string][] = [
  [/^\/app\/?$/, 'Performance'],
  [/^\/app\/deals(\/|$)/, 'Deals'],
  [/^\/app\/calls(\/|$)/, 'Real calls'],
  [/^\/app\/practice(\/|$)/, 'Micro-drills'],
  [/^\/app\/review-queue(\/|$)/, 'Review queue'],
  [/^\/app\/integrations(\/|$)/, 'Connections'],
  [/^\/(workspace|dashboard|home|hatch\/(admin|dashboard|learn))\/?$/, 'Overview'],
  [/^\/team\/calls/, 'Team calls'],
  [/^\/(team|teams|my-teams|sessions)(\/|$)|^\/hatch\/(admin\/(team|invite|progress)|team-progress)/, 'Your Team'],
  [/^\/(companydna|company-dna|hatch\/(admin\/(company-dna|company-intelligence|product-context)|company-research))(\/|$)/, 'Company DNA'],
  [/^\/(analytics|hatch\/learn\/analytics)(\/|$)/, 'Analytics'],
  [/^\/(library|hatch\/admin\/course)\/create\/?$/, 'Create training'],
  [/^\/(library|lab|home\/programs|hatch\/admin\/(course|curriculum|preview|training-structure))(\/|$)/, 'Courses'],
  [/^\/(training\/history|hatch\/learn\/history|history)(\/|$)/, 'Practice history'],
  [/^\/(training|ai-practice|hatch\/(learn\/training|training-hub|admin\/training-scenarios))(\/|$)/, 'Role Play & Practice'],
  [/^\/(practice|hatch\/admin\/practice)(\/|$)/, 'Knowledge practice'],
  [/^\/(leaderboard|hatch\/learn\/leaderboard)(\/|$)/, 'Leaderboard'],
  [/^\/hatch\/setup(\/|$)/, 'Setup'],
  [/^\/hatch\/placement(\/|$)/, 'Placement'],
  [/^\/(settings\/integrations|hatch\/admin\/crm-enrichment)(\/|$)/, 'Integrations'],
  [/^\/(settings|hatch\/admin\/settings)(\/|$)/, 'Account'],
  [/^\/home\/call-insights(\/|$)/, 'Real Call Capture'],
  [/^\/home\/deal-risk(\/|$)/, 'Deal Risk Brief'],
  [/^\/notifications(\/|$)/, 'Notifications'],
  [/^\/billing(\/|$)/, 'Billing'],
  [/^\/profile(\/|$)/, 'Profile'],
  [/^\/flock(\/|$)/, 'Flock'],
  [/^\/work-board(\/|$)/, 'Work board'],
  [/^\/reports(\/|$)/, 'Reports'],
  [/^\/open-house(\/|$)/, 'Practice desk'],
  [/^\/owner\/?$/, 'Portfolio Health'],
  [/^\/owner\/locations/, 'Branches'],
  [/^\/owner\/managers/, 'Team & Managers'],
  [/^\/owner\/training/, 'Training & content'],
];

const REP_LABELS: [RegExp, string][] = [
  [/^\/home\/call-insights(\/|$)/, 'Call coaching'],
  [/^\/hatch\/learn\/analytics\/progress/, 'My Progress'],
  [/^\/(team|teams|my-teams)(\/|$)/, 'Your teams'],
];

/** Live calls and placement tests run full screen. */
const NO_BAR = /^\/training\/(?!history|scenarios|playground|preparation|analyze)[^/]+\/?$|^\/hatch\/placement\/(call|quiz)/;

export const capitalizeFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function workspacePageLabel(pathname: string, role?: string): string | null {
  if (!pathname || NO_BAR.test(pathname)) return null;
  const labels = role === 'salesrep' ? [...REP_LABELS, ...PAGE_LABELS] : PAGE_LABELS;
  const known = labels.find(([re]) => re.test(pathname))?.[1];
  if (known) return known;
  const parts = pathname.split('/').filter(Boolean);
  const slug = (parts[0] === 'owner' || parts[0] === 'hatch' ? parts[1] : parts[0]) ?? 'overview';
  return capitalizeFirst(slug.replace(/[-_]+/g, ' '));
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
  const isStaff = useAuthStore((s) => isStaffRole(s.role));
  const { data: dna } = useQuery({ ...companyDnaWorkspaceQueryOptions(), enabled: isStaff });
  const isAdmin = useAuthStore((s) => s.role === 'admin');
  const { data: stores } = useAdminStores(isAdmin);
  const storeName = stores && stores.stores.length > 1 ? stores.stores.find((s) => s.id === stores.active_id)?.name : '';
  const store = storeName ? displayStoreName(storeName) : '';
  const company = capitalizeFirst(
    store || (pickBestOrgDisplayName([
      isStaff ? orgName : '',
      organizationNameFromProfile(profile),
      isStaff ? dna?.company_name : '',
      orgDisplayNameFromProfile(profile),
    ]) ?? ''),
  );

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
