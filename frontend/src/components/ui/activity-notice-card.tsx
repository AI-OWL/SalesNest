'use client';

import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Activity, Bell, Check, ChevronLeft, ChevronRight, Package, Trash2, User } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export type ActivityNoticeTone = 'green' | 'blue' | 'violet' | 'amber' | 'red';

export type ActivityNoticeItem = {
  id: string;
  title: string;
  subtitle?: string;
  /** Right-side label, usually a relative time. */
  meta?: string | null;
  tone: ActivityNoticeTone;
  icon?: LucideIcon;
  href?: string;
  onSelect?: () => void;
  active?: boolean;
  unread?: boolean;
};

const TONE_CLASS: Record<ActivityNoticeTone, string> = {
  green:
    'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 dark:bg-[color:color-mix(in_oklab,var(--g)_18%,var(--s3))] dark:text-[color:var(--g)] dark:ring-0',
  blue:
    'bg-blue-50 text-blue-700 ring-1 ring-blue-100 dark:bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s3))] dark:text-[color:var(--blue)] dark:ring-0',
  violet:
    'bg-violet-50 text-violet-700 ring-1 ring-violet-100 dark:bg-[color:color-mix(in_oklab,#7c3aed_18%,var(--s3))] dark:text-[#c4b5fd] dark:ring-0',
  amber:
    'bg-amber-50 text-amber-800 ring-1 ring-amber-100 dark:bg-[color:color-mix(in_oklab,var(--a)_20%,var(--s3))] dark:text-[color:var(--a)] dark:ring-0',
  red:
    'bg-rose-50 text-rose-700 ring-1 ring-rose-100 dark:bg-[color:color-mix(in_oklab,var(--r)_18%,var(--s3))] dark:text-[color:var(--r)] dark:ring-0',
};

const DEFAULT_ICON: Record<ActivityNoticeTone, LucideIcon> = {
  green: Check,
  blue: User,
  violet: Package,
  amber: Activity,
  red: Bell,
};

export function formatActivityAgo(iso?: string | null): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return null;
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return days === 1 ? '1 day ago' : `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ActivityNoticeCard({
  title = 'Recent activity',
  viewAllLabel = 'View all',
  viewAllHref,
  onViewAll,
  items,
  onDelete,
  pageSize = 4,
  page: pageProp,
  totalItems,
  onPageChange,
  serverPaged = false,
  loading = false,
  hideHeader = false,
  emptyTitle = 'All clear',
  emptySubtitle = 'Nothing new to review.',
  spacious = false,
  className,
}: {
  title?: string;
  viewAllLabel?: string;
  viewAllHref?: string;
  onViewAll?: () => void;
  items: ActivityNoticeItem[];
  /** Called after the person confirms delete. */
  onDelete?: (id: string) => void | Promise<void>;
  pageSize?: number;
  page?: number;
  totalItems?: number;
  onPageChange?: (page: number) => void;
  /** Items are already one page from the server. */
  serverPaged?: boolean;
  /** First load in flight — show placeholder rows instead of the empty state. */
  loading?: boolean;
  hideHeader?: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
  /** Larger type and more room, used on the full notifications page. */
  spacious?: boolean;
  className?: string;
}) {
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  const [pending, setPending] = useState<ActivityNoticeItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const visible = items.filter((item) => !gone.has(item.id));
  const [innerPage, setInnerPage] = useState(1);
  const controlled = typeof onPageChange === 'function';
  const page = controlled ? Math.max(1, pageProp ?? 1) : innerPage;
  const total = serverPaged ? Math.max(visible.length, totalItems ?? visible.length) : visible.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageItems = serverPaged
    ? visible
    : visible.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    if (!controlled && innerPage > pageCount) setInnerPage(pageCount);
  }, [controlled, innerPage, pageCount]);

  function changePage(next: number) {
    const clamped = Math.min(pageCount, Math.max(1, next));
    if (controlled) onPageChange?.(clamped);
    else setInnerPage(clamped);
  }
  const viewAllClass =
    'shrink-0 text-sn-sm font-medium text-blue-600 transition-opacity hover:opacity-80 dark:text-[color:var(--blue)]';

  function askDelete(item: ActivityNoticeItem) {
    setError(null);
    setPending(item);
  }

  async function confirmDelete() {
    if (!pending || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await onDelete?.(pending.id);
      setGone((current) => new Set(current).add(pending.id));
      setPending(null);
    } catch {
      setError('Could not delete that. Try again.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section
      aria-label={title}
      className={cn(
        'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-[rgba(16,24,40,0.08)] bg-white text-[#0f1728] shadow-[0_1px_2px_rgba(16,24,40,0.05)] antialiased',
        'dark:border-[color:var(--line)] dark:bg-[color:var(--s2)] dark:text-[color:var(--t1)] dark:shadow-none',
        className,
      )}
    >
        {hideHeader ? null : (
      <header className="flex shrink-0 items-center justify-between gap-3 px-6 pb-1 pt-5">
        <h2 className="min-w-0 truncate text-[15px] font-semibold tracking-[-0.02em]">
          {title}
        </h2>
        {viewAllHref ? (
          <Link href={viewAllHref} className={viewAllClass}>
            {viewAllLabel}
          </Link>
        ) : onViewAll ? (
          <button type="button" onClick={onViewAll} className={viewAllClass}>
            {viewAllLabel}
          </button>
        ) : null}
      </header>
        )}

      {loading && pageItems.length === 0 ? (
        <ul className="flex min-h-[9.5rem] flex-1 flex-col gap-1 px-3 pb-3 pt-3" aria-busy="true" aria-label="Loading activity">
          {Array.from({ length: pageSize }, (_, index) => (
            <li key={index} className="flex items-center gap-3.5 px-3 py-3">
              <span className="size-9 shrink-0 animate-pulse rounded-[10px] bg-[#f2f4f7] dark:bg-white/[0.06]" />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="h-3 w-2/3 animate-pulse rounded bg-[#f2f4f7] dark:bg-white/[0.06]" />
                <span className="h-2.5 w-1/2 animate-pulse rounded bg-[#f2f4f7] dark:bg-white/[0.06]" />
              </span>
            </li>
          ))}
        </ul>
      ) : pageItems.length === 0 ? (
        <div className={cn('flex flex-1 items-center', spacious ? 'gap-4 px-6 py-8 sm:px-8 sm:pr-10' : 'gap-3 px-5 pb-5 pt-5')}>
          <span
            className={cn(
              'flex shrink-0 items-center justify-center',
              spacious ? 'size-12 rounded-xl' : 'size-9 rounded-[10px]',
              TONE_CLASS.green,
            )}
          >
            <Check className={spacious ? 'size-5' : 'size-4'} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className={cn('block font-semibold', spacious ? 'text-base' : 'text-sn-sm')}>{emptyTitle}</span>
            <span className={cn('block text-[#667085] dark:text-[color:var(--t3)]', spacious ? 'mt-1 text-sn-base leading-relaxed' : 'mt-0.5 text-sn-xs')}>
              {emptySubtitle}
            </span>
          </span>
        </div>
      ) : (
        <ActivityNoticeList items={pageItems} onAskDelete={askDelete} spacious={spacious} />
      )}

      {total > 0 ? (
        <div className={cn(
          'mt-auto flex shrink-0 items-center justify-between gap-3 border-t border-[rgba(16,24,40,0.06)] dark:border-white/10',
          spacious ? 'px-6 py-4 sm:px-8 sm:pr-10' : 'px-4 py-3',
        )}>
          <p className={cn('tabular-nums text-[#667085] dark:text-[color:var(--t3)]', spacious ? 'text-sn-sm' : 'text-sn-xs')}>
            {safePage} of {pageCount}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => changePage(safePage - 1)}
              disabled={safePage <= 1}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border border-[rgba(16,24,40,0.08)] bg-white font-medium text-[#344054] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-transparent dark:text-[color:var(--t2)]',
                spacious ? 'h-10 px-3.5 text-sn-sm' : 'h-8 px-2.5 text-sn-xs',
              )}
            >
              <ChevronLeft className={spacious ? 'size-4' : 'size-3.5'} aria-hidden />
              Prev
            </button>
            <button
              type="button"
              onClick={() => changePage(safePage + 1)}
              disabled={safePage >= pageCount}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border border-[rgba(16,24,40,0.08)] bg-white font-medium text-[#344054] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-transparent dark:text-[color:var(--t2)]',
                spacious ? 'h-10 px-3.5 text-sn-sm' : 'h-8 px-2.5 text-sn-xs',
              )}
            >
              Next
              <ChevronRight className={spacious ? 'size-4' : 'size-3.5'} aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      <Dialog open={pending != null} onOpenChange={(open) => !open && !deleting && setPending(null)}>
        <DialogContent className="bg-white text-[#0f1728] dark:bg-[color:var(--s2)] dark:text-[color:var(--t1)]">
          <DialogHeader>
            <DialogTitle>Delete this activity?</DialogTitle>
            <DialogDescription className="text-[#667085] dark:text-[color:var(--t2)]">
              {pending
                ? `“${pending.title}” will be removed from Recent activity.`
                : 'This item will be removed from Recent activity.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            {error ? <p className="mr-auto text-sn-xs text-rose-700 dark:text-[color:var(--r)]">{error}</p> : null}
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}>
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ActivityNoticeList({
  items,
  onAskDelete,
  spacious = false,
}: {
  items: ActivityNoticeItem[];
  onAskDelete: (item: ActivityNoticeItem) => void;
  spacious?: boolean;
}) {
  return (
    <ul
      className={cn(
        'flex min-h-[9.5rem] flex-1 flex-col overflow-y-auto',
        spacious ? 'gap-2.5 px-4 pb-5 pt-5 sm:px-6 sm:pr-8' : 'gap-1 px-3 pb-3 pt-3',
      )}
    >
      {items.map((item) => (
        <li key={item.id}>
          <ActivityNoticeRow spacious={spacious} item={item} onAskDelete={() => onAskDelete(item)} />
        </li>
      ))}
    </ul>
  );
}

function ActivityNoticeRow({
  item,
  onAskDelete,
  spacious = false,
}: {
  item: ActivityNoticeItem;
  onAskDelete: () => void;
  spacious?: boolean;
}) {
  const Icon = item.icon ?? DEFAULT_ICON[item.tone];
  const rowClass = cn(
    'group flex w-full items-center rounded-xl transition-colors',
    'hover:bg-[#f4f6f8] dark:hover:bg-white/[0.05]',
    item.active && 'bg-[#f4f6f8] dark:bg-white/[0.06]',
    spacious ? 'gap-3 px-3 py-4 sm:gap-4 sm:px-4 sm:py-5' : 'gap-2 px-2 py-3',
  );
  const mainClass = cn(
    'flex min-w-0 flex-1 items-center rounded-lg text-left',
    spacious ? 'gap-4 px-1 py-0.5' : 'gap-3.5 px-1',
  );
  const body = (
    <>
      <span
        className={cn(
          'flex shrink-0 items-center justify-center',
          spacious ? 'size-12 rounded-xl' : 'size-9 rounded-[10px]',
          TONE_CLASS[item.tone],
        )}
      >
        <Icon className={spacious ? 'size-5' : 'size-4'} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block', spacious ? 'text-base font-semibold leading-snug sm:text-[17px]' : 'truncate text-sn-sm font-medium leading-snug')}>
          {item.unread ? <span className={cn('inline-block translate-y-[-1px] rounded-full bg-blue-600 align-middle dark:bg-[color:var(--blue)]', spacious ? 'mr-2 size-2' : 'mr-1.5 size-1.5')} /> : null}
          {item.title}
        </span>
        {item.subtitle ? (
          <span className={cn('block text-[#667085] dark:text-[color:var(--t3)]', spacious ? 'mt-1.5 line-clamp-2 text-sn-base leading-relaxed' : 'mt-1 truncate text-sn-xs leading-snug')}>
            {item.subtitle}
          </span>
        ) : null}
      </span>
      {item.meta ? (
        <span className={cn('shrink-0 tabular-nums text-[#667085] dark:text-[color:var(--t3)]', spacious ? 'pl-5 pr-2 text-sn-sm' : 'pl-2 text-sn-xs')}>
          {item.meta}
        </span>
      ) : null}
    </>
  );

  return (
    <div className={rowClass}>
      {item.onSelect ? (
        <button type="button" onClick={item.onSelect} className={mainClass}>
          {body}
        </button>
      ) : item.href ? (
        <Link href={item.href} className={mainClass}>
          {body}
        </Link>
      ) : (
        <div className={mainClass}>{body}</div>
      )}
      <button
        type="button"
        aria-label={`Delete ${item.title}`}
        onClick={onAskDelete}
        className={cn(
          'flex shrink-0 items-center justify-center rounded-lg text-[#98a2b3] transition-[color,background-color,opacity] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:bg-rose-50 hover:text-rose-700 dark:text-[color:var(--t3)] dark:hover:bg-[color:color-mix(in_oklab,var(--r)_14%,transparent)] dark:hover:text-[color:var(--r)]',
          spacious ? 'size-10' : 'size-8',
        )}
      >
        <Trash2 className={spacious ? 'size-[18px]' : 'size-4'} aria-hidden />
      </button>
    </div>
  );
}
