'use client';

import { Trophy, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TeamManagerTabId = 'team' | 'rankings';

const TABS: { id: TeamManagerTabId; label: string; icon: typeof Users }[] = [
  { id: 'team', label: 'Team', icon: Users },
  { id: 'rankings', label: 'Rankings', icon: Trophy },
];

type TeamManagerTabBarProps = {
  active: TeamManagerTabId;
  onChange: (tab: TeamManagerTabId) => void;
};

export function TeamManagerTabBar({ active, onChange }: TeamManagerTabBarProps) {
  return (
    <div className="mb-6 border-b border-[color:var(--line)] bg-[color:var(--bg)] px-7">
      <div
        role="tablist"
        aria-label="Team page views"
        className="mx-auto flex w-full max-w-[1400px] gap-1"
      >
        {TABS.map((tab) => {
          const selected = active === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(tab.id)}
              className={cn(
                'relative -mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3.5 text-[13px] font-semibold transition-colors',
                selected
                  ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                  : 'border-transparent text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:text-[color:var(--t1)]',
              )}
            >
              <Icon className="size-4 shrink-0 opacity-90" aria-hidden />
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
