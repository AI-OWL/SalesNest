'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, Star, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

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
  if (category === 'team') return ['team', 'invite_accepted', 'invite_received'].includes(type);
  if (category === 'system') return ['system', 'security', 'update', 'research'].includes(type);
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
  isStarred: boolean;
  onRead: (id: string) => void;
  onToggleReadState?: (id: string, markAsRead: boolean) => void;
  onDelete: (id: string) => void;
  onToggleStar: (id: string) => void;
};

export function SalesNestInboxNotificationRow({
  notification,
  typeIcon: Icon,
  typeIconClassName,
  relativeTimeLabel,
  absoluteTimeLabel,
  isStarred,
  onRead,
  onToggleReadState,
  onDelete,
  onToggleStar,
}: RowProps) {
  const router = useRouter();
  const [openModal, setOpenModal] = React.useState(false);
  const isSecurity = typeIconClassName.includes('destructive');
  const isWarning = typeIconClassName.includes('warning');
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
            ? 'bg-[color:var(--s3)] hover:bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3)_90%)]'
            : 'bg-[color:color-mix(in_oklab,var(--s2)_75%,var(--s3)_25%)] hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3)_86%)]',
        )}
      >
        <div className="flex items-center gap-3.5">
          <Avatar className="size-10 shrink-0 rounded-[12px] border-0 shadow-none after:border-0 sm:size-11">
            <AvatarFallback
              className={cn(
                'rounded-[12px] ring-1 ring-[color:var(--line2)]',
                isSecurity && 'bg-[color:var(--rt)]/25 text-[color:var(--r)]',
                !isSecurity &&
                  isWarning &&
                  'bg-[hsl(var(--warning)_/_0.16)] text-[hsl(var(--warning))]',
                !isSecurity && !isWarning && 'bg-[color:var(--s2)] text-[color:var(--t2)]',
              )}
            >
              <Icon
                className={cn(
                  'size-[1.125rem] sm:size-5',
                  isSecurity ? 'text-[color:var(--r)]' : typeIconClassName || 'text-[color:var(--t2)]',
                )}
                aria-hidden
              />
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                    {formatTypeLabel(notification.type)}
                  </span>
                  {!isRead ? (
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]/80"
                      title="Unread"
                      aria-label="Unread"
                    />
                  ) : null}
                </div>
                <p
                  className={cn(
                    'mt-0.5 text-[17px] leading-snug tracking-[-0.02em] text-[color:var(--t1)]',
                    !isRead ? 'font-semibold' : 'font-medium',
                  )}
                >
                  {notification.title}
                </p>
              </div>
              <div className="hidden shrink-0 text-right md:block">
                <p className="text-[13px] font-medium tabular-nums text-[color:color-mix(in_oklab,var(--t1)_88%,var(--t2)_12%)]">
                  {relativeTimeLabel}
                </p>
                <p className="mt-0.5 text-[12px] tabular-nums text-[color:color-mix(in_oklab,var(--t1)_70%,var(--t2)_30%)]">
                  {absoluteTimeLabel}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:transition-opacity sm:duration-200 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <button
                  type="button"
                  className={cn(
                    'flex size-9 items-center justify-center rounded-[10px] text-[color:var(--t2)] transition-colors duration-200 hover:bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)] hover:text-[color:var(--blue)]',
                    isStarred && 'text-[color:var(--t1)]',
                  )}
                  title={isStarred ? 'Remove star' : 'Star'}
                  aria-pressed={isStarred}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleStar(notification.id);
                  }}
                >
                  <Star
                    className={cn(
                      'size-4',
                      isStarred && 'fill-[color:color-mix(in_oklab,var(--blue)_22%,transparent)] text-[color:var(--blue)]',
                    )}
                    strokeWidth={1.75}
                  />
                </button>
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
              <p className="line-clamp-2 text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-sm">{notification.body}</p>
            ) : null}

            <div className="flex items-center gap-1.5 text-[12px] tabular-nums text-[color:color-mix(in_oklab,var(--t1)_78%,var(--t2)_22%)] md:hidden">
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
          className="max-w-[680px] rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] ring-0"
          overlayClassName="bg-black/45 supports-backdrop-filter:backdrop-blur-sm"
        >
          <DialogHeader className="border-b border-[color:var(--line2)] px-5 py-4">
            <div className="flex items-start gap-3">
              <Avatar className="size-9 shrink-0 rounded-[10px] border-0 shadow-none after:border-0">
                <AvatarFallback
                  className={cn(
                    'rounded-[10px] ring-1 ring-[color:var(--line2)]',
                    isSecurity && 'bg-[color:var(--rt)]/25 text-[color:var(--r)]',
                    !isSecurity &&
                      isWarning &&
                      'bg-[hsl(var(--warning)_/_0.16)] text-[hsl(var(--warning))]',
                    !isSecurity && !isWarning && 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                  )}
                >
                  <Icon
                    className={cn(
                      'size-4',
                      isSecurity ? 'text-[color:var(--r)]' : typeIconClassName || 'text-[color:var(--t2)]',
                    )}
                  />
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  {formatTypeLabel(notification.type)}
                </p>
                <DialogTitle className="mt-0.5 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--t1)]">
                  {notification.title}
                </DialogTitle>
                <p className="mt-1 text-[12px] text-[color:var(--t3)]">
                  {absoluteTimeLabel} · {relativeTimeLabel}
                </p>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 px-5 py-4">
            <div className="rounded-[12px] bg-[color:var(--s3)] px-4 py-3 text-sm leading-relaxed text-[color:var(--t2)]">
              {notification.body || 'No additional details were provided for this notification.'}
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 rounded-b-[14px] border-t border-[color:var(--line2)] bg-[color:var(--s2)] p-4 sm:justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:border-[color:var(--blue)]/40 hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] hover:text-[color:var(--t1)]"
                onClick={() => {
                  handleToggleRead();
                }}
              >
                {isRead ? 'Mark as unread' : 'Mark as read'}
              </Button>
              {notification.action_url ? (
                <Button
                  type="button"
                  className="h-9 bg-[color:var(--blue)] text-white hover:bg-[color:color-mix(in_oklab,var(--blue)_85%,black)]"
                  onClick={() => {
                    if (!isRead) onRead(notification.id);
                    setOpenModal(false);
                    router.push(notification.action_url as string);
                  }}
                >
                  {notification.action_label || 'Open'}
                </Button>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              className="h-9 text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              onClick={() => setOpenModal(false)}
            >
              Close
            </Button>
          </DialogFooter>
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
  call_completed: 'Call',
  call_score_ready: 'Call',
  perfect_call: 'Call',
  persona_ready: 'Persona',
  leaderboard: 'Leaderboard',
  team: 'Team',
  invite_accepted: 'Team',
  invite_received: 'Team',
  research: 'Research',
  system: 'Update',
  update: 'Update',
  security: 'Security',
  course_completed: 'Course',
  activity_completed: 'Activity',
  improper_activity: 'Review',
  attention_needed: 'Attention',
  training_time_deficit: 'Training time',
};

function formatTypeLabel(type: string): string {
  if (TYPE_LABELS[type]) return TYPE_LABELS[type];
  return type
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
