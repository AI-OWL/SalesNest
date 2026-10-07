'use client';

import { useRef, type ReactNode } from 'react';
import { ArrowUp } from 'lucide-react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { newsPage, type NewsLens } from '@/features/deal-feed/api';
import { DropColumn, DropSkeletons } from '@/features/deal-feed/components/DropColumn';
import { NewsPost, useInfiniteSentinel } from '@/features/deal-feed/components/NewsPost';
import { flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { countNewer } from '@/features/deal-feed/model';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { flockCopy } from '@/lib/wording/flock';

/** News arrives in the background after the first visit, so an empty list checks back on its own. */
const EMPTY_RECHECK_MS = 30_000;
/** How often an open list looks for newer items. New items wait behind a pill, like X. */
const HEAD_CHECK_MS = 60_000;
const HEAD_SIZE = 10;

export function NewsList({
  lens,
  excludeId,
  header,
  emptyText,
}: {
  lens: NewsLens;
  excludeId?: string;
  header?: ReactNode;
  emptyText?: string;
}) {
  const role = useAuthRole();
  const queryClient = useQueryClient();
  const top = useRef<HTMLDivElement>(null);
  const listKey = ['flock', 'news', lens];
  const news = useInfiniteQuery({
    queryKey: listKey,
    queryFn: ({ pageParam }) => newsPage(lens, pageParam || undefined),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: role != null,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => {
      const pages = query.state.data?.pages;
      return pages && pages.length === 1 && pages[0].items.length === 0 ? EMPTY_RECHECK_MS : false;
    },
  });
  const head = useQuery({
    queryKey: ['flock', 'news', lens, 'head'],
    queryFn: () => newsPage(lens, undefined, HEAD_SIZE),
    enabled: role != null && news.isSuccess,
    refetchInterval: HEAD_CHECK_MS,
  });
  const sentinel = useInfiniteSentinel(
    () => {
      if (news.hasNextPage && !news.isFetchingNextPage) void news.fetchNextPage();
    },
    Boolean(news.hasNextPage),
  );
  const first = news.data?.pages[0];
  const items = (news.data?.pages.flatMap((page) => page.items) ?? []).filter((item) => item.id !== excludeId);
  const fresh = countNewer(head.data?.items ?? [], first?.items[0]);
  const empty =
    lens === 'industry' && first && !first.configured ? flockCopy.news.notConfigured : emptyText ?? flockCopy.news.empty[lens];

  function showNewest() {
    void queryClient.resetQueries({ queryKey: listKey, exact: true });
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <section aria-busy={news.isLoading}>
      <div ref={top} className="scroll-mt-16" />
      {header}
      {fresh > 0 ? (
        <div className="pointer-events-none sticky top-16 z-10 flex h-0 justify-center">
          <button
            type="button"
            onClick={showNewest}
            className="pointer-events-auto mt-2 inline-flex items-center gap-1.5 rounded-full bg-[color:var(--blue)] px-4 py-2 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-[color:var(--blue-h)]"
          >
            <ArrowUp className="size-4" aria-hidden />
            {flockCopy.news.newItems(fresh)}
          </button>
        </div>
      ) : null}
      {news.isLoading ? <DropSkeletons /> : null}
      {news.isError && !news.isFetching ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
          <p className="text-sm text-[color:var(--t2)]">
            {news.error instanceof Error && news.error.message ? news.error.message : flockCopy.loadError}
          </p>
          <button type="button" className={flockButtonClass()} onClick={() => void news.refetch()}>
            {flockCopy.retry}
          </button>
        </div>
      ) : null}
      {news.isSuccess && items.length === 0 ? (
        <p className="px-6 py-10 text-center text-[15px] leading-relaxed text-[color:var(--t2)]">{empty}</p>
      ) : null}
      {items.length ? (
        <DropColumn>
          {items.map((item) => (
            <NewsPost key={`${item.kind}:${item.id}`} item={item} />
          ))}
        </DropColumn>
      ) : null}
      <div ref={sentinel} aria-hidden />
      {news.isFetchingNextPage ? <DropSkeletons count={2} /> : null}
      {!news.hasNextPage && items.length ? (
        <p className="border-t border-[color:var(--line)] px-4 py-6 text-center text-sm text-[color:var(--t3)]">{flockCopy.news.end}</p>
      ) : null}
    </section>
  );
}
