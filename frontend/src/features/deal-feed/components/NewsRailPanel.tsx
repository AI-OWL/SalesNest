'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Newspaper } from 'lucide-react';
import { newsPage, type NewsItem, type NewsLens } from '@/features/deal-feed/api';
import { longAge, newsHref, newsLensHref } from '@/features/deal-feed/model';
import { LensIcon, SourceAvatar } from '@/features/deal-feed/components/NewsPost';
import { PanelState, RailPanel } from '@/features/deal-feed/components/RailPanel';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { flockCopy } from '@/lib/wording/flock';

const RAIL_REFRESH_MS = 120_000;
export const TODAY_NEWS_ITEMS = 5;

export function useRailNews(lens: NewsLens, enabled = true, limit = TODAY_NEWS_ITEMS) {
  const role = useAuthRole();
  return useQuery({
    queryKey: ['flock', 'news', lens, 'rail', limit],
    queryFn: () => newsPage(lens, undefined, limit),
    enabled: role != null && enabled,
    refetchInterval: (query) => (query.state.data && query.state.data.items.length === 0 ? 30_000 : RAIL_REFRESH_MS),
  });
}

function TodayRow({ item }: { item: NewsItem }) {
  return (
    <li>
      <Link href={newsHref(item.kind, item.id)} className="block px-4 py-3 transition-colors hover:bg-[color:var(--s3)]">
        <span className="line-clamp-2 text-[14px] font-semibold leading-5 text-[color:var(--t1)]">{item.headline}</span>
        <span className="mt-1.5 flex min-w-0 items-center gap-2 text-[13px] text-[color:var(--t3)]">
          <span className="flex shrink-0 -space-x-1.5" aria-hidden>
            <span className="rounded-full ring-2 ring-[color:var(--s1)]">
              <SourceAvatar card={item} size="xs" />
            </span>
            <span className="flex size-5 items-center justify-center rounded-full bg-[color:var(--s3)] text-[color:var(--t2)] ring-2 ring-[color:var(--s1)]">
              <LensIcon lens={item.lens} className="size-3" />
            </span>
          </span>
          <span className="truncate">{flockCopy.news.railMeta(longAge(item.at), item.lens_label, item.drop_count)}</span>
        </span>
      </Link>
    </li>
  );
}

/** One panel of the newest items across every lens, laid out like X's "Today's News". */
export function TodayNewsPanel() {
  const news = useRailNews('all');
  const items = news.data?.items ?? [];
  return (
    <RailPanel title={flockCopy.news.todayTitle} busy={news.isLoading} moreHref={items.length ? newsLensHref('all') : undefined}>
      <PanelState
        loading={news.isLoading}
        failed={news.isError}
        empty={news.isSuccess && items.length === 0}
        emptyText={flockCopy.news.empty.all}
        emptyIcon={<Newspaper className="size-4" aria-hidden />}
        onRetry={() => void news.refetch()}
      />
      {items.length ? (
        <ol>
          {items.map((item) => (
            <TodayRow key={`${item.kind}:${item.id}`} item={item} />
          ))}
        </ol>
      ) : null}
    </RailPanel>
  );
}
