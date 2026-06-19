'use client';

import { Trophy, Users } from 'lucide-react';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';

export type TeamManagerTabId = 'team' | 'rankings';

const TABS = [
  { id: 'team' as const, label: 'Team', icon: Users },
  { id: 'rankings' as const, label: 'Rankings', icon: Trophy },
];

type TeamManagerTabBarProps = {
  active: TeamManagerTabId;
  onChange: (tab: TeamManagerTabId) => void;
};

export function TeamManagerTabBar({ active, onChange }: TeamManagerTabBarProps) {
  return (
    <PageSectionTabBar
      tabs={TABS}
      active={active}
      onChange={onChange}
      ariaLabel="Team page views"
    />
  );
}

export function parseTeamManagerTab(tab: string | null): TeamManagerTabId {
  if (tab === 'rankings') return 'rankings';
  return 'team';
}
