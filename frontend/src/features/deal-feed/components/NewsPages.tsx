"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  listDrops,
  newsItem,
  removeDrop,
  type NewsKind,
  type NewsLens,
} from "@/features/deal-feed/api";
import { Composer } from "@/features/deal-feed/components/Composer";
import { DropCard } from "@/features/deal-feed/components/DropCard";
import {
  DROP_COLUMN_FRAME,
  DropColumn,
  DropSkeletons,
} from "@/features/deal-feed/components/DropColumn";
import {
  FlockShell,
  flockButtonClass,
} from "@/features/deal-feed/components/FlockFrame";
import { NewsList } from "@/features/deal-feed/components/NewsList";
import { NewsPostDetail } from "@/features/deal-feed/components/NewsPost";
import { NEWS_LENSES, newsLensHref } from "@/features/deal-feed/model";
import { useAuthRole } from "@/lib/auth/useAuthRole";
import { flockCopy } from "@/lib/wording/flock";
import { cn } from "@/lib/utils";

function StickyHeader({
  title,
  subtitle,
  backHref,
  backLabel,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="sticky top-0 z-20 flex items-center gap-4 rounded-t-2xl border-b border-[color:var(--line)] bg-[color:color-mix(in_srgb,var(--s1)_88%,transparent)] px-4 py-2 backdrop-blur-md">
      {backHref ? (
        <Link
          href={backHref}
          aria-label={backLabel}
          className="rounded-full p-2 text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
      ) : null}
      <div className="min-w-0">
        <h1 className="truncate text-xl font-bold text-[color:var(--t1)]">
          {title}
        </h1>
        {subtitle ? (
          <p className="truncate text-[13px] text-[color:var(--t3)]">
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** One lens of news, paged as you scroll. */
export function NewsBrowser({ lens }: { lens: NewsLens }) {
  return (
    <FlockShell>
      <div className={cn(DROP_COLUMN_FRAME, "overflow-visible")}>
        <StickyHeader
          title={flockCopy.news.title}
          subtitle={flockCopy.news.ledes[lens]}
        />
        <nav
          className="flex overflow-x-auto border-b border-[color:var(--line)] [scrollbar-width:none]"
          aria-label={flockCopy.news.title}
        >
          {NEWS_LENSES.map((id) => {
            const active = id === lens;
            return (
              <Link
                key={id}
                href={newsLensHref(id)}
                aria-current={active ? "page" : undefined}
                className="flex min-w-[6rem] flex-1 justify-center px-3 transition-colors hover:bg-[color:var(--s3)]"
              >
                <span
                  className={cn(
                    "relative whitespace-nowrap py-4 text-[15px]",
                    active
                      ? "font-bold text-[color:var(--t1)]"
                      : "font-medium text-[color:var(--t3)]",
                  )}
                >
                  {flockCopy.news.lenses[id]}
                  {active ? (
                    <span
                      className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-[color:var(--blue)]"
                      aria-hidden
                    />
                  ) : null}
                </span>
              </Link>
            );
          })}
        </nav>
        <NewsList lens={lens} />
      </div>
    </FlockShell>
  );
}

/** The item, a box to share it to your floor, the Drops already about it, then more news to scroll. */
export function NewsDetail({ kind, id }: { kind: NewsKind; id: string }) {
  const role = useAuthRole();
  const queryClient = useQueryClient();
  const item = useQuery({
    queryKey: ["flock", "news", "item", kind, id],
    queryFn: () => newsItem(kind, id),
    enabled: role != null,
    retry: false,
  });
  const about = { kind, id };
  const drops = useInfiniteQuery({
    queryKey: ["flock", "drops", "news", kind, id],
    queryFn: ({ pageParam }) =>
      listDrops(pageParam || undefined, undefined, "floor", about),
    initialPageParam: "" as string,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: role != null && item.isSuccess,
  });
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ["flock", "drops"] });
  const remove = useMutation({
    mutationFn: (dropId: string) => removeDrop(dropId),
    onSuccess: refresh,
  });

  const first = drops.data?.pages[0];
  const list = drops.data?.pages.flatMap((page) => page.drops) ?? [];
  const shareBox = useRef<HTMLDivElement>(null);
  const dropsHeading = useRef<HTMLHeadingElement>(null);

  function focusShare() {
    shareBox.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    shareBox.current?.querySelector("textarea")?.focus({ preventScroll: true });
  }

  const loaded = Boolean(item.data && first);
  useEffect(() => {
    if (!loaded) return;
    if (window.location.hash === "#share") focusShare();
    else if (window.location.hash === "#drops")
      dropsHeading.current?.scrollIntoView({ block: "start" });
  }, [loaded]);

  return (
    <FlockShell>
      <div className={cn(DROP_COLUMN_FRAME, "overflow-visible")}>
        <StickyHeader
          title={flockCopy.news.title}
          backHref="/flock/news"
          backLabel={flockCopy.news.back}
        />

        {item.isLoading ? <DropSkeletons count={1} /> : null}
        {item.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-6">
            <p className="text-[15px] text-[color:var(--t2)]">
              {item.error instanceof Error && item.error.message
                ? item.error.message
                : flockCopy.news.notFound}
            </p>
            <Link href="/flock/news" className={flockButtonClass()}>
              {flockCopy.news.back}
            </Link>
          </div>
        ) : null}

        {item.data ? (
          <>
            <div className="border-b border-[color:var(--line)]">
              <NewsPostDetail item={item.data} onShare={focusShare} />
            </div>
            <div ref={shareBox} className="scroll-mt-20">
              {first ? (
                <Composer
                  canWrite={first.can_write}
                  dealers={first.dealers}
                  needsAssignment={first.needs_assignment}
                  news={item.data}
                  placeholder={flockCopy.news.sharePlaceholder}
                />
              ) : null}
            </div>

            <h2
              ref={dropsHeading}
              className="scroll-mt-16 border-b border-[color:var(--line)] px-4 py-3 text-[17px] font-bold text-[color:var(--t1)]"
            >
              {flockCopy.news.dropsAbout}
            </h2>
            {drops.isLoading ? <DropSkeletons count={2} /> : null}
            {drops.isError ? (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                <p className="text-sm text-[color:var(--t2)]">
                  {flockCopy.loadError}
                </p>
                <button
                  type="button"
                  className={flockButtonClass()}
                  onClick={() => void drops.refetch()}
                >
                  {flockCopy.retry}
                </button>
              </div>
            ) : null}
            {drops.isSuccess && list.length === 0 ? (
              <p className="border-b border-[color:var(--line)] px-4 py-6 text-[15px] text-[color:var(--t2)]">
                {flockCopy.news.dropsAboutEmpty}
              </p>
            ) : null}
            {list.length ? (
              <DropColumn className="flex flex-col divide-y divide-[color:var(--line)] border-b border-[color:var(--line)]">
                {list.map((drop) => (
                  <DropCard
                    key={drop.id}
                    drop={drop}
                    variant="row"
                    showRooftop={Boolean(first?.cross_dealership)}
                    onRemove={() => remove.mutate(drop.id)}
                  />
                ))}
              </DropColumn>
            ) : null}
            {drops.hasNextPage ? (
              <button
                type="button"
                className="w-full border-b border-[color:var(--line)] px-4 py-4 text-[15px] font-medium text-[color:var(--blue)] hover:bg-[color:var(--s2)] disabled:opacity-60"
                disabled={drops.isFetchingNextPage}
                onClick={() => void drops.fetchNextPage()}
              >
                {drops.isFetchingNextPage ? flockCopy.loading : flockCopy.older}
              </button>
            ) : null}

            <NewsList
              lens="all"
              excludeId={id}
              header={
                <h2 className="border-b border-[color:var(--line)] px-4 py-3 text-[17px] font-bold text-[color:var(--t1)]">
                  {flockCopy.news.moreNews}
                </h2>
              }
            />
          </>
        ) : null}
      </div>
    </FlockShell>
  );
}
