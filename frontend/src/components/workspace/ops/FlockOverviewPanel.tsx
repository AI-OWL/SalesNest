'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AtSign,
  ChevronLeft,
  ChevronRight,
  Flame,
  Info,
  MessageCircle,
  MoreHorizontal,
  Newspaper,
  Settings,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type { Drop, NewsItem } from '@/features/deal-feed/api';
import {
  floorHandle,
  floorInitials,
  newsAuthor,
  newsHref,
  newsInitials,
  newsTone,
  shortAge,
} from '@/features/deal-feed/model';
import { SourceAvatar } from '@/features/deal-feed/components/NewsPost';
import { notificationHref } from '@/lib/notifications/notificationHref';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { OpsActivityItem } from './useWorkspaceOpsData';

/** Matches Recent activity's page size so the two cards land at the same height. */
const PAGE_SIZE = 6;

/** Short hover/focus tip — same idiom as `CardInfoTip` in WorkspaceOpsSection.tsx. */
function FlockInfoTip({ tip }: { tip: string }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
            aria-label="About Flock"
          >
            <Info className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] px-2.5 py-1.5">
          <p className="text-xs leading-snug text-popover-foreground">{tip}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

type FlockTab = 'all' | 'mentions';

type FlockRow =
  | { kind: 'drop'; id: string; at: string; drop: Drop }
  | { kind: 'news'; id: string; at: string; news: NewsItem }
  | { kind: 'notif'; id: string; at: string; notif: OpsActivityItem };

type FlockOverviewPanelProps = {
  drops: Drop[];
  news: NewsItem[];
  mentionDrops: Drop[];
  mentionNotifications: OpsActivityItem[];
  loading?: boolean;
  className?: string;
};

const ICON_TONE = {
  blue: 'text-[color:var(--blue)]',
  sky: 'text-sky-500',
  amber: 'text-amber-500',
  emerald: 'text-emerald-500',
  rose: 'text-rose-500',
} as const;

function dropIcon(drop: Drop): { Icon: typeof Sparkles; tone: keyof typeof ICON_TONE } {
  const tag = `${drop.win_tag} ${drop.win_tag_label}`.toLowerCase();
  if (tag.includes('win') || tag.includes('closed') || tag.includes('deal')) {
    return { Icon: Trophy, tone: 'amber' };
  }
  if (drop.reaction_counts.fire > 0 || tag.includes('fire')) {
    return { Icon: Flame, tone: 'rose' };
  }
  if ((drop.mentions ?? []).length > 0) {
    return { Icon: AtSign, tone: 'sky' };
  }
  return { Icon: MessageCircle, tone: 'blue' };
}

function notifIcon(type: string): { Icon: typeof Sparkles; tone: keyof typeof ICON_TONE } {
  const t = type.toLowerCase();
  if (t.includes('mention') || t.includes('tagged')) return { Icon: AtSign, tone: 'sky' };
  if (t.includes('like') || t.includes('share')) return { Icon: Flame, tone: 'rose' };
  if (t.includes('reply') || t.includes('comment')) return { Icon: MessageCircle, tone: 'blue' };
  return { Icon: MessageCircle, tone: 'emerald' };
}

function sortByTime(rows: FlockRow[]): FlockRow[] {
  return [...rows].sort((a, b) => {
    const ta = new Date(a.at).getTime();
    const tb = new Date(b.at).getTime();
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });
}

function buildAllRows(drops: Drop[], news: NewsItem[]): { rows: FlockRow[]; source: 'team' | 'news' } {
  if (drops.length > 0) {
    return {
      source: 'team',
      rows: sortByTime(
        drops.map((drop) => ({
          kind: 'drop' as const,
          id: drop.id,
          at: drop.created_at,
          drop,
        })),
      ),
    };
  }
  return {
    source: 'news',
    rows: sortByTime(
      news.map((item) => ({
        kind: 'news' as const,
        id: `news-${item.kind}-${item.id}`,
        at: item.at,
        news: item,
      })),
    ),
  };
}

function buildMentionRows(
  mentionDrops: Drop[],
  mentionNotifications: OpsActivityItem[],
): FlockRow[] {
  const dropRows: FlockRow[] = mentionDrops.map((drop) => ({
    kind: 'drop',
    id: `mention-drop-${drop.id}`,
    at: drop.created_at,
    drop,
  }));
  const notifRows: FlockRow[] = mentionNotifications.map((notif) => ({
    kind: 'notif',
    id: `mention-notif-${notif.id}`,
    at: notif.created_at,
    notif,
  }));
  return sortByTime([...dropRows, ...notifRows]);
}

function Face({
  name,
  userId,
  color,
}: {
  name: string;
  userId?: string;
  color?: string;
}) {
  const initials = floorInitials(name) || newsInitials(name) || '?';
  const node = (
    <span
      className="flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
      style={{ backgroundColor: color || 'var(--blue)' }}
      aria-hidden
    >
      {initials}
    </span>
  );
  if (!userId) return node;
  return (
    <Link href={`/flock/profile/${userId}`} className="shrink-0" onClick={(e) => e.stopPropagation()}>
      {node}
    </Link>
  );
}

function DropRow({ drop }: { drop: Drop }) {
  const { Icon, tone } = dropIcon(drop);
  const media = drop.media.find((m) => m.type === 'image' && m.url);
  const href = `/flock?drop=${encodeURIComponent(drop.id)}`;
  const age = shortAge(drop.created_at);

  return (
    <Link
      href={href}
      className="flex gap-3 border-b border-border/70 px-4 py-4 transition-colors hover:bg-muted/40 sm:px-5"
    >
      <Icon className={cn('mt-1 size-5 shrink-0', ICON_TONE[tone])} aria-hidden />
      <Face name={drop.author_name} userId={drop.author_id} color={newsTone(drop.author_name)} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] leading-snug text-foreground">
              <span className="font-bold">{drop.author_name}</span>
              <span className="text-muted-foreground"> {floorHandle(drop.author_name)}</span>
              {age ? <span className="text-muted-foreground"> · {age}</span> : null}
            </p>
            {drop.win_tag_label ? (
              <p className="mt-0.5 text-[13px] font-medium text-muted-foreground">{drop.win_tag_label}</p>
            ) : null}
            <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap text-[15px] leading-relaxed text-muted-foreground">
              {drop.text}
            </p>
          </div>
          {media?.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={media.url}
              alt=""
              className="mt-0.5 size-16 shrink-0 rounded-xl object-cover ring-1 ring-border/60"
            />
          ) : (
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center text-muted-foreground/70">
              <MoreHorizontal className="size-4" aria-hidden />
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

function NewsRow({ news }: { news: NewsItem }) {
  const author = newsAuthor(news);
  const age = shortAge(news.at);
  const href = newsHref(news.kind, news.id);

  return (
    <Link
      href={href}
      className="flex gap-3 border-b border-border/70 px-4 py-4 transition-colors hover:bg-muted/40 sm:px-5"
    >
      <Newspaper className={cn('mt-1 size-5 shrink-0', ICON_TONE.sky)} aria-hidden />
      <SourceAvatar card={news} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] leading-snug text-foreground">
              <span className="font-bold">{author}</span>
              {age ? <span className="text-muted-foreground"> · {age}</span> : null}
            </p>
            <p className="mt-0.5 text-[13px] font-medium text-muted-foreground">
              {news.lens_label}
              {news.category_label ? ` · ${news.category_label}` : ''}
            </p>
            <p className="mt-1.5 line-clamp-3 text-[15px] font-medium leading-snug text-foreground">
              {news.headline}
            </p>
            {news.summary ? (
              <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-muted-foreground">
                {news.summary}
              </p>
            ) : null}
          </div>
          <span
            className="mt-0.5 flex size-16 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
            style={{ backgroundColor: newsTone(author) }}
            aria-hidden
          >
            {newsInitials(author)}
          </span>
        </div>
      </div>
    </Link>
  );
}

function NotifRow({ notif }: { notif: OpsActivityItem }) {
  const { Icon, tone } = notifIcon(notif.type);
  const age = shortAge(notif.created_at);
  const href = notificationHref(notif) ?? notif.action_url ?? '/flock';

  return (
    <Link
      href={href}
      className="flex gap-3 border-b border-border/70 px-4 py-4 transition-colors hover:bg-muted/40 sm:px-5"
    >
      <Icon className={cn('mt-1 size-5 shrink-0', ICON_TONE[tone])} aria-hidden />
      <Face name={notif.title} color={newsTone(notif.title)} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] leading-snug text-foreground">
              <span className="font-bold">{notif.title}</span>
              {age ? <span className="text-muted-foreground"> · {age}</span> : null}
            </p>
            {notif.body ? (
              <p className="mt-1.5 line-clamp-3 text-[15px] leading-relaxed text-muted-foreground">
                {notif.body}
              </p>
            ) : null}
          </div>
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center text-muted-foreground/70">
            <MoreHorizontal className="size-4" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
  );
}

function Row({ row }: { row: FlockRow }) {
  if (row.kind === 'drop') return <DropRow drop={row.drop} />;
  if (row.kind === 'news') return <NewsRow news={row.news} />;
  return <NotifRow notif={row.notif} />;
}

/**
 * Twitter/X-style Flock panel for workspace overview.
 * All = team posts, falling back to domain hot news.
 * Mentions = @mentions + flock engagement notifications for the signed-in manager.
 */
export function FlockOverviewPanel({
  drops,
  news,
  mentionDrops,
  mentionNotifications,
  loading = false,
  className,
}: FlockOverviewPanelProps) {
  const [tab, setTab] = useState<FlockTab>('all');
  const [page, setPage] = useState(1);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const allBundle = useMemo(() => buildAllRows(drops, news), [drops, news]);
  const mentionRows = useMemo(
    () => buildMentionRows(mentionDrops, mentionNotifications),
    [mentionDrops, mentionNotifications],
  );

  const activeRows = tab === 'all' ? allBundle.rows : mentionRows;
  const pageCount = Math.max(1, Math.ceil(activeRows.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [tab]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const pageRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return activeRows.slice(start, start + PAGE_SIZE);
  }, [activeRows, page]);

  const showingNewsFallback = tab === 'all' && allBundle.source === 'news' && allBundle.rows.length > 0;

  return (
    <section
      aria-label="Flock"
      className={cn(
        'flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]',
        'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3 px-5 pb-2 pt-5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 ring-1 ring-inset ring-violet-500/25 dark:text-violet-300">
            <Users className="size-[18px]" aria-hidden />
          </span>
          <div className="flex min-w-0 items-center gap-1">
            <h3 className="text-xl font-bold tracking-tight text-foreground">Flock</h3>
            <FlockInfoTip
              tip={
                showingNewsFallback
                  ? 'No team posts yet. Showing hot news in your domain.'
                  : 'Team wins, mentions, and floor updates.'
              }
            />
          </div>
        </div>
        <Link
          href="/flock"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Open Flock settings"
          title="Open Flock"
        >
          <Settings className="size-5" aria-hidden />
        </Link>
      </header>

      <div className="flex border-b border-border/70 px-2 sm:px-3" role="tablist" aria-label="Flock filters">
        {(
          [
            { id: 'all' as const, label: 'All' },
            { id: 'mentions' as const, label: 'Mentions' },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          const count = t.id === 'all' ? allBundle.rows.length : mentionRows.length;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cn(
                'relative min-w-0 flex-1 px-3 py-3.5 text-center text-[15px] font-semibold transition-colors',
                active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
              {count > 0 ? (
                <span className="ml-1.5 text-sn-xs font-medium tabular-nums text-muted-foreground">
                  {count}
                </span>
              ) : null}
              {active ? (
                <motion.span
                  layoutId="flock-tab-indicator"
                  className="absolute inset-x-6 bottom-0 h-1 rounded-full bg-[color:var(--blue)]"
                  transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 35 }}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading && pageRows.length === 0 ? (
          <ul className="divide-y divide-border/60" aria-busy="true" aria-label="Loading Flock">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="flex gap-3 px-5 py-4">
                <span className="size-5 shrink-0 animate-pulse rounded bg-muted" />
                <span className="size-10 shrink-0 animate-pulse rounded-full bg-muted" />
                <span className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="h-3.5 w-1/3 animate-pulse rounded bg-muted" />
                  <span className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                  <span className="h-3 w-1/2 animate-pulse rounded bg-muted" />
                </span>
              </li>
            ))}
          </ul>
        ) : pageRows.length === 0 ? (
          <div className="flex min-h-[12rem] flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <span className="flex size-11 items-center justify-center rounded-full bg-violet-500/15 text-violet-500">
              {tab === 'mentions' ? (
                <AtSign className="size-5" aria-hidden />
              ) : (
                <Sparkles className="size-5" aria-hidden />
              )}
            </span>
            <p className="text-[15px] font-semibold text-foreground">
              {tab === 'mentions' ? 'No mentions yet' : 'Nothing on the floor yet'}
            </p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {tab === 'mentions'
                ? 'When teammates @mention you or engage on your posts, they show up here.'
                : 'Team posts and domain news will appear as your floor gets active.'}
            </p>
            <Link
              href="/flock"
              className="mt-2 text-sn-sm font-semibold text-[color:var(--blue)] hover:opacity-80"
            >
              Open Flock
            </Link>
          </div>
        ) : (
          <ul>
            <AnimatePresence mode="popLayout" initial={false}>
              {pageRows.map((row, idx) => (
                <motion.li
                  key={row.id}
                  layout
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, delay: reduceMotion ? 0 : idx * 0.035, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Row row={row} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {activeRows.length > PAGE_SIZE ? (
        <div className="flex items-center justify-between gap-3 border-t border-border/70 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-sn-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
            Prev
          </button>
          <span className="text-sn-sm tabular-nums text-muted-foreground">
            {page} / {pageCount}
          </span>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-sn-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            Next
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </section>
  );
}
