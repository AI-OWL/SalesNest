'use client';

import { TodayNewsPanel } from '@/features/deal-feed/components/NewsRailPanel';
import { PeopleSearch } from '@/features/deal-feed/components/PeopleSearch';
import { TrendsPanel } from '@/features/deal-feed/components/TrendsPanel';

/** Search, today's news, and what is trending. Two requests, so the rail never holds up the timeline. */
export function FloorRail() {
  return (
    <aside className="flex w-full flex-col gap-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pb-4 lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden">
      <PeopleSearch />
      <TodayNewsPanel />
      <TrendsPanel />
    </aside>
  );
}
