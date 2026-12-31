'use client';

import { Headphones, PhoneCall, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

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

function tabPillClass(selected: boolean) {
  return cn(
    'inline-flex items-center gap-2 rounded-[8px] px-3.5 py-2 text-sn-sm font-semibold transition-all duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--s1)]',
    selected
      ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  );
}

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
    <div
      role="tablist"
      aria-label="Practice history views"
      className="inline-flex flex-wrap items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5"
    >
      {visible.map((tab) => {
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

export function parsePracticeHistoryTab(
  tab: string | null,
  options?: { allowTeam?: boolean },
): PracticeHistoryTabId {
  const allowTeam = Boolean(options?.allowTeam);
  if (tab === 'calls') return 'calls';
  if (tab === 'team' && allowTeam) return 'team';
  return 'practice';
}
