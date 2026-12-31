'use client';

import { Plug, Trophy, Users, UsersRound } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TeamManagerTabId = 'team' | 'rankings' | 'teams' | 'connections';

const TABS: {
  id: TeamManagerTabId;
  label: string;
  icon: typeof Users;
  adminOnly?: boolean;
}[] = [
  { id: 'team', label: 'Members', icon: Users },
  { id: 'rankings', label: 'Team Performance', icon: Trophy },
  { id: 'teams', label: 'Teams', icon: UsersRound },
  { id: 'connections', label: 'Connected accounts', icon: Plug, adminOnly: true },
];

type TeamManagerTabBarProps = {
  active: TeamManagerTabId;
  onChange: (tab: TeamManagerTabId) => void;
  /** When false, the Connections tab is hidden (non-admin managers). */
  showConnectionsTab?: boolean;
  /** When false, Members/Rankings are hidden (rep-only Teams view). */
  showOrgTabs?: boolean;
};

function tabPillClass(selected: boolean) {
  return cn(
    'inline-flex items-center gap-2 rounded-[8px] px-3.5 py-2 text-sn-sm font-semibold transition-all duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--s1)]',
    selected
      ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  );
}

export function TeamManagerTabBar({
  active,
  onChange,
  showConnectionsTab = false,
  showOrgTabs = true,
}: TeamManagerTabBarProps) {
  const visibleTabs = TABS.filter((tab) => {
    if (tab.adminOnly && !showConnectionsTab) return false;
    if (!showOrgTabs && (tab.id === 'team' || tab.id === 'rankings' || tab.id === 'connections')) {
      return false;
    }
    return true;
  });

  return (
    <div
      role="tablist"
      aria-label="Team page views"
      className="inline-flex items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5"
    >
      {visibleTabs.map((tab) => {
        const selected = active === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={tabPillClass(selected)}
          >
            <Icon className="size-4 shrink-0 opacity-90" aria-hidden />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function parseTeamManagerTab(tab: string | null): TeamManagerTabId {
  if (tab === 'rankings') return 'rankings';
  if (tab === 'teams') return 'teams';
  if (tab === 'connections' || tab === 'manage') return 'connections';
  return 'team';
}
