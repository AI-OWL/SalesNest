'use client';

import { TodayNewsPanel } from '@/features/deal-feed/components/NewsRailPanel';
import { PeopleSearch } from '@/features/deal-feed/components/PeopleSearch';
import { TrendsPanel } from '@/features/deal-feed/components/TrendsPanel';
import { cn } from '@/lib/utils';

/** Search, today's news, and what is trending. Two requests, so the rail never holds up the timeline. */
export function FloorRail({ className }: { className?: string }) {
  return (
    <aside
      className={cn(
        'hidden w-full flex-col gap-4 lg:sticky lg:top-0 lg:flex lg:max-h-screen lg:overflow-y-auto lg:pb-6 lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      <div className="sticky top-0 z-10 bg-[color:var(--bg)] pb-1 pt-1">
        <PeopleSearch />
      </div>
      <TodayNewsPanel />
      <TrendsPanel />
    </aside>
  );
}
