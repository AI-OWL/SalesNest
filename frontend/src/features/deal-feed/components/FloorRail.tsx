'use client';

import { TodayNewsPanel } from '@/features/deal-feed/components/NewsRailPanel';
import { PeopleSearch } from '@/features/deal-feed/components/PeopleSearch';
import { TrendsPanel } from '@/features/deal-feed/components/TrendsPanel';
import { WhoToFollowPanel } from '@/features/deal-feed/components/WhoToFollowPanel';
import { cn } from '@/lib/utils';

/** Search, today's news, what's happening, and who to follow. Separate requests, so the rail never holds up the timeline. */
export function FloorRail({ className }: { className?: string }) {
  return (
    <aside
      className={cn(
        'hidden w-full min-w-0 flex-col gap-4 lg:flex lg:min-h-0 lg:overflow-y-auto lg:[&>*]:shrink-0 lg:overscroll-contain lg:pb-4 lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      <div className="sticky top-0 z-10 bg-[color:var(--bg)] pb-1 pt-1">
        <PeopleSearch />
      </div>
      <TodayNewsPanel />
      <TrendsPanel />
      <WhoToFollowPanel />
    </aside>
  );
}
