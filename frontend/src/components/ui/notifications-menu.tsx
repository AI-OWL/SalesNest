'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, Trash2, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { humanizeNotificationText } from '@/lib/copy/humanize';

/** Narrow feed by notification type (matches backend tab filters). */
export type NotificationCategoryFilter =
  | 'all'
  | 'achievements'
  | 'streak'
  | 'team'
  | 'system';

export function matchesNotificationCategory(type: string, category: NotificationCategoryFilter): boolean {
  if (category === 'all') return true;
  if (category === 'achievements') {
    return [
      'achievement',
      'badge',
      'points',
      'call_completed',
      'call_score_ready',
      'perfect_call',
      'persona_ready',
    ].includes(type);
  }
  if (category === 'streak') return ['streak', 'streak_risk', 'streak_milestone'].includes(type);
  if (category === 'team') {
    return ['team', 'invite_accepted', 'invite_received', 'invite_expired', 'workspace_rep_gap'].includes(type);
  }
  if (category === 'system') {
    return [
      'system',
      'security',
      'update',
      'research',
      'coaching_alert',
      'coaching_course_ready',
      'module_generation_ready',
      'rep_stalled',
      'dna_gaps',
      'billing_seats',
      'team_milestone',
      'module_completed_weekly',
    ].includes(type);
  }
  return true;
}

export type InboxNotification = {
  id: string;
  type: string;
  title: string;
  body?: string;
  action_url?: string;
  action_label?: string;
  is_read: boolean;
  created_at: string;
};

type RowProps = {
  notification: InboxNotification;
  typeIcon: LucideIcon;
  typeIconClassName: string;
  relativeTimeLabel: string;
  absoluteTimeLabel: string;
  onRead: (id: string) => void;
  onToggleReadState?: (id: string, markAsRead: boolean) => void;
  onDelete: (id: string) => void;
};

export function SalesNestInboxNotificationRow({
  notification,
  typeIcon: Icon,
  typeIconClassName,
  relativeTimeLabel,
  absoluteTimeLabel,
  onRead,
  onToggleReadState,
  onDelete,
}: RowProps) {
  const router = useRouter();
  const [openModal, setOpenModal] = React.useState(false);
  const isSecurity = typeIconClassName.includes('destructive');
  const isRead = notification.is_read;

  const handleRowOpen = () => {
    setOpenModal(true);
  };

  const handleToggleRead = () => {
    if (isRead) {
      onToggleReadState?.(notification.id, false);
      return;
    }
    onRead(notification.id);
    onToggleReadState?.(notification.id, true);
  };

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={handleRowOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleRowOpen();
          }
        }}
        className={cn(
          'group relative w-full cursor-pointer px-4 py-4 text-left outline-none transition-colors duration-200 sm:px-5 sm:py-4.5',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--blue)_42%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
          isRead
            ? 'bg-transparent hover:bg-[color:var(--s3)]/40'
            : 'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)]',
        )}
      >
        {!isRead ? (
          <span
            className="absolute left-1.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-[color:var(--blue)] sm:left-2"
            aria-hidden
          />
        ) : null}
        <div className="flex items-center gap-3.5">
          <Avatar className="size-10 shrink-0 rounded-[12px] border-0 shadow-none after:border-0 sm:size-11">
            <AvatarFallback
              className={cn(
                'rounded-[12px] ring-1 ring-[color:var(--line2)]',
                isSecurity
                  ? 'bg-[color:var(--rt)]/25 text-[color:var(--r)]'
                  : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
              )}
            >
              <Icon
                className={cn(
                  'size-[1.125rem] sm:size-5',
                  isSecurity ? 'text-[color:var(--r)]' : 'text-[color:var(--t2)]',
                )}
                aria-hidden
              />
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span
                    className={cn(
                      'text-[11px] uppercase tracking-[0.06em]',
                      !isRead
                        ? 'font-semibold text-[color:var(--blue)]'
                        : 'font-medium text-[color:var(--t3)]',
                    )}
                  >
                    {formatTypeLabel(notification.type)}
                  </span>
                </div>
                <p
                  className={cn(
                    'mt-0.5 text-[17px] leading-snug tracking-[-0.02em]',
                    !isRead
                      ? 'font-bold text-[color:var(--t1)]'
                      : 'font-normal text-[color:var(--t2)]',
                  )}
                >
                  {humanizeNotificationText(notification.title)}
                </p>
              </div>
              <div className="hidden shrink-0 text-right md:block">
                <p
                  className={cn(
                    'text-[13px] tabular-nums',
                    !isRead
                      ? 'font-semibold text-[color:var(--blue)]'
                      : 'font-normal text-[color:var(--t3)]',
                  )}
                >
                  {relativeTimeLabel}
                </p>
                <p className="mt-0.5 text-[12px] tabular-nums text-[color:var(--t3)]">
                  {absoluteTimeLabel}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:transition-opacity sm:duration-200 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <button
                  type="button"
                  className="flex size-9 items-center justify-center rounded-[10px] text-[color:var(--t2)] transition-colors duration-200 hover:bg-[color:var(--rt)] hover:text-[color:var(--r)]"
                  title="Remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(notification.id);
                  }}
                >
                  <Trash2 className="size-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {notification.body ? (
              <p
                className={cn(
                  'line-clamp-2 text-[13px] leading-relaxed sm:text-sm',
                  !isRead
                    ? 'font-medium text-[color:var(--t1)]'
                    : 'font-normal text-[color:var(--t3)]',
                )}
              >
                {humanizeNotificationText(notification.body)}
              </p>
            ) : null}

            <div
              className={cn(
                'flex items-center gap-1.5 text-[12px] tabular-nums md:hidden',
                !isRead ? 'font-semibold text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
              )}
            >
              <span>{absoluteTimeLabel}</span>
              <span className="text-[color:var(--line2)]" aria-hidden>
                ·
              </span>
              <span>{relativeTimeLabel}</span>
            </div>

            {notification.action_label ? (
              <span className="inline-flex items-center gap-0.5 pt-0.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors duration-200 group-hover:text-[color:var(--blue)]">
                {notification.action_label}
                <ChevronRight
                  className="size-3.5 text-[color:var(--t3)] transition-[transform,color] duration-200 group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
                  aria-hidden
                />
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent
          showCloseButton={false}
          className={cn(
            'gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-0',
            'text-[color:var(--t1)] shadow-[0_24px_64px_rgba(0,0,0,0.42)] ring-0',
            'sm:max-w-[min(100%,28rem)]',
          )}
          overlayClassName="bg-black/55 supports-backdrop-filter:backdrop-blur-md"
        >
          <DialogHeader className="relative space-y-0 border-b border-[color:var(--line2)] px-5 pb-4 pt-5 text-left">
            <button
              type="button"
              className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-[10px] text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              aria-label="Close"
              onClick={() => setOpenModal(false)}
            >
              <X className="size-4" strokeWidth={2} aria-hidden />
            </button>

            <div className="flex items-start gap-3 pr-8">
              <Avatar className="size-10 shrink-0 rounded-[12px] border-0 shadow-none after:border-0">
                <AvatarFallback
                  className={cn(
                    'rounded-[12px] ring-1',
                    isSecurity
                      ? 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s3))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_25%,var(--line2))]'
                      : 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] text-[color:var(--blue)] ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]',
                  )}
                >
                  <Icon className="size-[1.125rem]" aria-hidden />
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  {formatTypeLabel(notification.type)}
                </p>
                <DialogTitle className="mt-1 text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
                  {humanizeNotificationText(notification.title)}
                </DialogTitle>
                <p className="mt-1.5 text-[12px] tabular-nums text-[color:var(--t3)]">
                  {absoluteTimeLabel}
                  <span className="mx-1.5 text-[color:var(--line2)]" aria-hidden>
                    ·
                  </span>
                  {relativeTimeLabel}
                </p>
              </div>
            </div>
          </DialogHeader>

          {notification.body ? (
            <div className="px-5 py-4">
              <DialogDescription className="text-[14px] leading-[1.6] text-[color:var(--t2)]">
                {humanizeNotificationText(notification.body)}
              </DialogDescription>
            </div>
          ) : null}

          <div className="flex flex-col gap-2.5 border-t border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s3)_35%,var(--s2))] px-5 py-4">
            {notification.action_url ? (
              <Button
                type="button"
                className="h-10 w-full rounded-[10px] border-0 bg-[color:var(--blue)] text-[13px] font-semibold text-white shadow-[0_2px_12px_color-mix(in_oklab,var(--blue)_35%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--blue)_88%,black)]"
                onClick={() => {
                  if (!isRead) onRead(notification.id);
                  setOpenModal(false);
                  router.push(notification.action_url as string);
                }}
              >
                {notification.action_label || 'Open'}
                <ChevronRight className="ml-1 size-4" aria-hidden />
              </Button>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                className="h-9 rounded-[10px] px-3 text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                onClick={() => {
                  handleToggleRead();
                }}
              >
                {isRead ? 'Mark as unread' : 'Mark as read'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-9 rounded-[10px] px-3 text-[13px] font-medium text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                onClick={() => setOpenModal(false)}
              >
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

const TYPE_LABELS: Record<string, string> = {
  achievement: 'Achievement',
  badge: 'Achievement',
  streak: 'Streak',
  streak_risk: 'Streak',
  streak_milestone: 'Streak',
  points: 'Points',
  xp_milestone: 'Points',
  call_completed: 'Call',
  call_score_ready: 'Call',
  perfect_call: 'Call',
  persona_ready: 'Persona',
  leaderboard: 'Leaderboard',
  team: 'Team',
  invite_accepted: 'Team',
  invite_received: 'Team',
  invite_expired: 'Team',
  research: 'Research',
  coaching_alert: 'Coaching',
  coaching_course_ready: 'Coaching',
  module_generation_ready: 'Coaching',
  module_completed: 'Team',
  module_completed_weekly: 'Team',
  workspace_rep_gap: 'Team',
  team_milestone: 'Team',
  rep_stalled: 'Team',
  dna_gaps: 'Coaching',
  billing_seats: 'Billing',
  call_insight_pending: 'Call insight',
  module_completed_rep: 'Module',
  certification_passed: 'Certification',
  certification_failed: 'Certification',
  manager_feedback: 'Feedback',
  system: 'Update',
  update: 'Update',
  security: 'Security',
};

function formatTypeLabel(type: string): string {
  if (TYPE_LABELS[type]) return TYPE_LABELS[type];
  return type
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
