'use client';

import { Headphones, PhoneCall, Users } from 'lucide-react';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';

export type PracticeHistoryTabId = 'practice' | 'team' | 'calls';

const TABS: {
  id: PracticeHistoryTabId;
  label: string;
  icon: typeof Headphones;
  adminOnly?: boolean;
}[] = [
  { id: 'practice', label: 'My practice', icon: Headphones },
  { id: 'team', label: 'Team practice', icon: Users, adminOnly: true },
  { id: 'calls', label: 'Call analysis', icon: PhoneCall },
];

export function PracticeHistoryTabBar({
  active,
  onChange,
  showTeamTab = false,
}: {
  active: PracticeHistoryTabId;
  onChange: (tab: PracticeHistoryTabId) => void;
  showTeamTab?: boolean;
}) {
  const visible = TABS.filter((tab) => !(tab.adminOnly && !showTeamTab));

  return (
    <PageSectionTabBar tabs={visible} active={active} onChange={onChange} ariaLabel="Practice history views" className="gap-5 overflow-x-auto whitespace-nowrap border-b border-[color:var(--line2)] pb-px sm:gap-7" />
  );
}

export function parsePracticeHistoryTab(
  tab: string | null,
  options?: { allowTeam?: boolean },
): PracticeHistoryTabId {
  const allowTeam = Boolean(options?.allowTeam);
  if (tab === 'calls') return 'calls';
  if (tab === 'team' && allowTeam) return 'team';
  return 'practice';
}
