'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Flag, MessageSquareQuote, MoreHorizontal, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useQueryClient } from '@tanstack/react-query';
import TweetCard from '@/components/ui/tweet-card';
import { flockCopy } from '@/lib/wording/flock';
import { dropStatusLine, floorHandle, formatFloorTime, hubHref } from '@/features/deal-feed/model';
import { FloorText } from '@/features/deal-feed/components/FloorText';
import { ReportDialog } from '@/features/deal-feed/components/ReportDialog';
import { FloorMediaGrid } from '@/features/deal-feed/components/FloorMedia';
import { NewsEmbed } from '@/features/deal-feed/components/NewsPost';
import { ReactionBar } from '@/features/deal-feed/components/ReactionBar';
import { ShareNoteDialog } from '@/features/deal-feed/components/ShareNoteDialog';
import { likeEntity, sharePost, unlikeEntity, unsharePost, type Drop } from '@/features/deal-feed/api';
import { useOptimisticToggle } from '@/features/deal-feed/useOptimisticToggle';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

/** "row" sits inside a divided feed column (X style); "card" stands alone, e.g. at the top of a thread. */
export type DropCardVariant = 'row' | 'card';

export function DropCard({
  drop,
  showRooftop,
  onRemove,
  onReply,
  variant = 'card',
}: {
  drop: Drop;
  variant?: DropCardVariant;
  showRooftop?: boolean;
  onRemove?: () => void;
  onReply?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [copied, setCopied] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
    void queryClient.invalidateQueries({ queryKey: ['flock', 'thread', drop.id] });
    void queryClient.invalidateQueries({ queryKey: ['flock', 'shares'] });
  };
  const like = useOptimisticToggle({
    active: drop.my_reactions.includes('like'),
    count: drop.reaction_counts.like,
    run: (next) => (next ? likeEntity('post', drop.id) : unlikeEntity('post', drop.id)),
    onSaved: refresh,
    failedMessage: flockCopy.likeFailed,
  });
  const reshare = useOptimisticToggle({
    active: drop.shared_by_me,
    count: drop.share_count,
    run: (next) => (next ? sharePost(drop.id, null) : unsharePost(drop.id)),
    onSaved: refresh,
    failedMessage: flockCopy.shareFailed,
  });
  const notice = dropStatusLine(drop.safety_status, flockCopy.pending, flockCopy.rejected);
  const engage = drop.can_engage && drop.safety_status === 'approved';
  const canReport = drop.safety_status === 'approved' && Boolean(user?.id) && user?.id !== drop.author_id;
  const avatar =
    user?.id === drop.author_id && typeof user?.user_metadata?.avatar_url === 'string'
      ? user.user_metadata.avatar_url
      : undefined;

  async function share() {
    const url = `${window.location.origin}/flock/${drop.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: drop.author_name, text: drop.text, url });
      } else {
        await navigator.clipboard.writeText(url);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        setCopied(false);
      }
    }
  }

  return (
    <TweetCard
      className={cn(
        'max-w-none',
        variant === 'row' &&
          'rounded-none border-0 bg-transparent px-4 py-3 shadow-none backdrop-blur-none transition-colors hover:bg-[color:var(--s2)] dark:border-0 dark:bg-transparent',
      )}
      author={{
        name: drop.author_name,
        handle: floorHandle(drop.author_name).replace(/^@/, ''),
        avatarSrc: avatar,
        userId: drop.author_id,
        role: drop.author_role,
        exp: drop.author_xp,
      }}
      content={<FloorText text={drop.text} mentions={drop.mentions} />}
      contentHref={`/flock/${drop.id}`}
      timestamp={formatFloorTime(drop.created_at)}
      stats={{
        replies: drop.reply_count,
        retweets: reshare.count,
        likes: like.count,
        views: '',
      }}
      headerBadge={
        showRooftop ? (
          <span
            className="inline-flex max-w-[14rem] items-center truncate rounded-full border border-[color:var(--sn-teal-border)] bg-[color:var(--sn-teal-soft)] px-2 py-0.5 text-xs font-semibold text-[color:var(--sn-teal)]"
            title={`${flockCopy.dealerLabel}: ${drop.dealership_name}`}
          >
            {drop.dealership_name}
          </span>
        ) : undefined
      }
      tags={
        drop.win_tag_label || drop.entity_tags.length
          ? [
              ...(drop.win_tag_label ? [drop.win_tag_label] : []),
              ...drop.entity_tags.map((tag) => ({
                label: `${flockCopy.entityTypes[tag.entity_type]}: ${tag.entity_id}`,
                href: hubHref(tag.entity_type, tag.entity_id),
              })),
            ]
          : undefined
      }
      liked={like.active}
      retweeted={reshare.active}
      actionsDisabled={!engage}
      shareLabel={copied ? flockCopy.shared : undefined}
      onReply={() => {
        if (onReply) onReply();
        else router.push(`/flock/${drop.id}`);
      }}
      onLike={() => {
        if (engage) void like.toggle();
      }}
      onRetweet={() => {
        if (engage) void reshare.toggle();
      }}
      onShare={() => void share()}
      moreMenu={
        engage || canReport || (drop.can_delete && onRemove) ? (
          // Non-modal so the share-note and report dialogs can take focus after the menu closes.
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={flockCopy.moreActions}
                className="-mr-2 -mt-1 rounded-full p-1.5 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)]"
                onClick={(event) => event.stopPropagation()}
              >
                <MoreHorizontal className="size-5" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-64 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-0 py-1 text-[color:var(--t1)] shadow-xl"
            >
              {engage ? (
                <DropdownMenuItem className={MENU_ITEM} disabled={reshare.pending} onSelect={() => setNoteOpen(true)}>
                  <MessageSquareQuote className="size-4" aria-hidden />
                  {reshare.active ? flockCopy.editShareNote : flockCopy.shareNote}
                </DropdownMenuItem>
              ) : null}
              {canReport ? (
                <DropdownMenuItem className={MENU_ITEM} onSelect={() => setReportOpen(true)}>
                  <Flag className="size-4" aria-hidden />
                  {flockCopy.reportAction}
                </DropdownMenuItem>
              ) : null}
              {drop.can_delete && onRemove ? (
                <DropdownMenuItem
                  className={cn(MENU_ITEM, 'text-[color:var(--r)] focus:text-[color:var(--r)]')}
                  onSelect={() => {
                    if (window.confirm(flockCopy.removeDropConfirm)) onRemove();
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                  {flockCopy.removeDrop}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : undefined
      }
      media={
        drop.media.length || drop.news ? (
          <>
            {drop.news ? <NewsEmbed card={drop.news} /> : null}
            {drop.media.length ? <FloorMediaGrid media={drop.media} /> : null}
          </>
        ) : undefined
      }
      footer={
        <>
          {drop.reply_audience === 'tracked' || drop.reply_audience === 'managers' ? (
            <p className="mt-2 text-xs font-medium text-[color:var(--t3)]">{flockCopy.replyAudiencePill[drop.reply_audience]}</p>
          ) : null}
          {notice ? <p className="mt-2 text-sm text-[color:var(--t3)]">{notice}</p> : null}
          {like.error || reshare.error ? (
            <p role="alert" className="mt-2 text-sm text-[color:var(--t1)]">
              {like.error || reshare.error}
            </p>
          ) : null}
          {reshare.active && drop.my_share_quote ? (
            <p className="mt-2 text-sm text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">{flockCopy.yourNote}: </span>
              {drop.my_share_quote}
            </p>
          ) : null}
          {canReport ? (
            <ReportDialog open={reportOpen} onOpenChange={setReportOpen} targetType="post" targetId={drop.id} />
          ) : null}
          <ShareNoteDialog
            open={noteOpen}
            onOpenChange={setNoteOpen}
            postId={drop.id}
            alreadyShared={reshare.active}
            currentNote={drop.my_share_quote}
            onSaved={refresh}
          />
          <div className="mt-1">
            <ReactionBar
              dropId={drop.id}
              counts={drop.reaction_counts}
              mine={drop.my_reactions}
              disabled={!engage}
              own={Boolean(user?.id) && user?.id === drop.author_id}
              onSaved={refresh}
            />
          </div>
        </>
      }
    />
  );
}

const MENU_ITEM = 'cursor-pointer gap-3 rounded-none px-4 py-2.5 text-[15px] font-semibold focus:bg-[color:var(--s3)]';
