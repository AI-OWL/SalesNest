'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Marker, MarkerContent } from '@/components/ui/timeline-3-utils/marker';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { ActivityNoticeTone } from '@/components/ui/activity-notice-card';
import type { ActivityTimelineEvent, ActivityTimelineGroup } from '@/lib/notifications/activityTimeline';

export type { ActivityTimelineEvent, ActivityTimelineGroup };

const ICON_TONE_CLASS: Record<ActivityNoticeTone, string> = {
  green:
    'bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400',
  blue: 'bg-sky-500/15 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400',
  violet: 'bg-violet-500/15 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400',
  red: 'bg-rose-500/15 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400',
};

type ActivityTimelineProps = {
  title?: string;
  description?: string;
  groups: ActivityTimelineGroup[];
  updateCount?: number;
  viewAllHref?: string;
  viewAllLabel?: string;
  loading?: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
  className?: string;
  /** Compact card chrome for overview / ops panels. */
  embedded?: boolean;
  /** When a parent section already has title + (i), hide this header to avoid duplicate tooltips. */
  hideHeader?: boolean;
  onEventSelect?: (event: ActivityTimelineEvent) => void;
  /** 1-based page when paginating. */
  page?: number;
  pageCount?: number;
  onPageChange?: (page: number) => void;
};

function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  return reduceMotion;
}

function EventRow({
  event,
  index,
  onSelect,
}: {
  event: ActivityTimelineEvent;
  index: number;
  onSelect?: (event: ActivityTimelineEvent) => void;
}) {
  const reduceMotion = useReduceMotion();
  const Icon = event.icon as LucideIcon;
  const body = (
    <>
      <span className="relative z-[1] shrink-0">
        <span
          className={cn(
            'flex size-9 items-center justify-center rounded-xl',
            ICON_TONE_CLASS[event.tone] ?? ICON_TONE_CLASS.blue,
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </span>

      <p className="min-w-0 flex-1 text-sm leading-snug text-muted-foreground">
        <span className="font-medium text-foreground">{event.actor}</span>{' '}
        {event.action !== '·' ? (
          <>
            {event.action}{' '}
            <span className="font-medium text-foreground">{event.target}</span>
          </>
        ) : (
          <span className="font-medium text-foreground">{event.target}</span>
        )}
        {event.unread ? (
          <span
            className="ml-1.5 inline-block size-1.5 translate-y-[-1px] rounded-full bg-[color:var(--blue)]"
            aria-label="Unread"
          />
        ) : null}
      </p>

      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{event.time}</span>
    </>
  );

  const rowClass = cn(
    'relative flex items-center gap-3 rounded-xl px-1.5 py-2 transition-colors',
    (event.href || onSelect) && 'cursor-pointer hover:bg-[color:var(--s3)]',
  );

  const motionProps = {
    layout: true,
    initial: reduceMotion ? false : { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 },
    transition: { duration: 0.2, delay: reduceMotion ? 0 : index * 0.035, ease: [0.22, 1, 0.36, 1] as const },
  };

  if (onSelect) {
    return (
      <motion.li {...motionProps}>
        <button type="button" className={cn(rowClass, 'w-full text-left')} onClick={() => onSelect(event)}>
          {body}
        </button>
      </motion.li>
    );
  }

  if (event.href) {
    return (
      <motion.li {...motionProps}>
        <Link href={event.href} className={rowClass}>
          {body}
        </Link>
      </motion.li>
    );
  }

  return (
    <motion.li {...motionProps} className={rowClass}>
      {body}
    </motion.li>
  );
}

export function ActivityTimeline({
  title = 'Activity',
  description = 'Alerts across team, practice, billing, and coaching.',
  groups,
  updateCount,
  viewAllHref,
  viewAllLabel = 'View all',
  loading = false,
  emptyTitle = 'All clear',
  emptySubtitle = 'No alerts yet. Notifications, billing, reps, and call updates will show here.',
  className,
  embedded = false,
  hideHeader = false,
  onEventSelect,
  page,
  pageCount,
  onPageChange,
}: ActivityTimelineProps) {
  const totalEvents = groups.reduce((n, g) => n + g.events.length, 0);
  const badgeCount = updateCount ?? totalEvents;
  const showPager =
    typeof page === 'number' &&
    typeof pageCount === 'number' &&
    typeof onPageChange === 'function' &&
    pageCount > 1;

  return (
    <section
      aria-label={title}
      className={cn(
        'flex h-full min-h-0 w-full flex-col text-foreground',
        !embedded && 'bg-background',
        className,
      )}
    >
      {hideHeader ? (
        viewAllHref || badgeCount > 0 ? (
          <div className="mb-3 flex shrink-0 items-center justify-end gap-2">
            {badgeCount > 0 ? (
              <Badge variant="secondary" className="shrink-0">
                {badgeCount} {badgeCount === 1 ? 'Update' : 'Updates'}
              </Badge>
            ) : null}
            {viewAllHref ? (
              <Link
                href={viewAllHref}
                className="text-sn-xs font-medium text-[color:var(--blue)] hover:opacity-80"
              >
                {viewAllLabel}
              </Link>
            ) : null}
          </div>
        ) : null
      ) : (
        <div className={cn('mb-4 flex shrink-0 items-start justify-between gap-4')}>
          <div className="flex min-w-0 items-center gap-1">
            <h2
              className={cn(
                'font-semibold tracking-tight text-foreground',
                embedded ? 'text-sn-sm' : 'text-xl font-bold',
              )}
            >
              {title}
            </h2>
            {description ? (
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
                      aria-label={`About ${title}`}
                    >
                      <Info className="size-3.5" strokeWidth={2} aria-hidden />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-[240px] px-2.5 py-1.5">
                    <p className="text-xs leading-snug text-popover-foreground">{description}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {badgeCount > 0 ? (
              <Badge variant="secondary" className="shrink-0">
                {badgeCount} {badgeCount === 1 ? 'Update' : 'Updates'}
              </Badge>
            ) : null}
            {viewAllHref ? (
              <Link
                href={viewAllHref}
                className="text-sn-xs font-medium text-[color:var(--blue)] hover:opacity-80"
              >
                {viewAllLabel}
              </Link>
            ) : null}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {loading && totalEvents === 0 ? (
          <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading activity">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="size-9 shrink-0 animate-pulse rounded-xl bg-muted" />
                <span className="h-3 flex-1 animate-pulse rounded bg-muted" />
                <span className="h-3 w-12 shrink-0 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : totalEvents === 0 ? (
          <div className="flex h-full min-h-[8rem] items-center justify-center rounded-xl bg-[color:var(--s3)]/60 px-4 py-8 text-center">
            <div>
              <p className="text-sm font-semibold text-foreground">{emptyTitle}</p>
              <p className="mt-1 text-sm text-muted-foreground">{emptySubtitle}</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map((group) => (
              <div key={group.label} className="flex flex-col gap-2.5">
                <Marker variant="separator">
                  <MarkerContent>{group.label}</MarkerContent>
                </Marker>

                <ol className="flex flex-col gap-1">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {group.events.map((event, idx) => (
                      <EventRow key={event.id} event={event} index={idx} onSelect={onEventSelect} />
                    ))}
                  </AnimatePresence>
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>

      {showPager ? (
        <div className="mt-3 flex shrink-0 items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={(page ?? 1) <= 1}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const current = page ?? 1;
              if (current <= 1) return;
              onPageChange?.(current - 1);
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sn-xs font-medium text-muted-foreground transition-colors',
              'hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40',
            )}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-3.5" aria-hidden />
            Prev
          </button>
          <span className="text-sn-xs tabular-nums text-muted-foreground">
            {page} / {pageCount}
          </span>
          <button
            type="button"
            disabled={(page ?? 1) >= (pageCount ?? 1)}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const current = page ?? 1;
              const last = pageCount ?? 1;
              if (current >= last) return;
              onPageChange?.(current + 1);
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sn-xs font-medium text-muted-foreground transition-colors',
              'hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40',
            )}
            aria-label="Next page"
          >
            Next
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** Demo-compatible default export (empty until wired with live data). */
export default function TimelineBlock() {
  return (
    <ActivityTimeline
      groups={[]}
      emptyTitle="No demo data"
      emptySubtitle="Use ActivityTimeline with notifications from the API."
    />
  );
}
