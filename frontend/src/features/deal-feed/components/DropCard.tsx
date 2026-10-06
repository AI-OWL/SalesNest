'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import TweetCard from '@/components/ui/tweet-card';
import { flockCopy } from '@/lib/wording/flock';
import { dropStatusLine, floorHandle, formatFloorTime } from '@/features/deal-feed/model';
import { FloorMedia } from '@/features/deal-feed/components/FloorMedia';
import { ReactionBar } from '@/features/deal-feed/components/ReactionBar';
import type { Drop } from '@/features/deal-feed/api';
import { useAuthStore } from '@/store/authStore';

export function DropCard({
  drop,
  showRooftop,
  onToggle,
  onRemove,
  onReply,
}: {
  drop: Drop;
  showRooftop?: boolean;
  onToggle: (kind: 'fire' | 'clutch' | 'learned' | 'like' | 'save') => void;
  onRemove?: () => void;
  onReply?: () => void;
}) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [copied, setCopied] = useState(false);
  const notice = dropStatusLine(drop.safety_status, flockCopy.pending, flockCopy.rejected);
  const engage = drop.can_engage && drop.safety_status === 'approved';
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
      className="max-w-none"
      author={{
        name: drop.author_name,
        handle: floorHandle(drop.author_name).replace(/^@/, ''),
        avatarSrc: avatar,
        userId: drop.author_id,
        role: drop.author_role,
        exp: drop.author_xp,
      }}
      content={drop.text}
      contentHref={`/flock/${drop.id}`}
      timestamp={formatFloorTime(drop.created_at)}
      stats={{
        replies: drop.reply_count,
        retweets: 0,
        likes: drop.reaction_counts.like,
        views: '',
      }}
      tags={drop.win_tag_label ? [drop.win_tag_label] : undefined}
      liked={drop.my_reactions.includes('like')}
      actionsDisabled={!engage}
      shareLabel={copied ? flockCopy.shared : undefined}
      onReply={() => {
        if (onReply) onReply();
        else router.push(`/flock/${drop.id}`);
      }}
      onLike={() => {
        if (engage) onToggle('like');
      }}
      onShare={() => void share()}
      onMore={
        drop.can_delete && onRemove
          ? () => {
              if (window.confirm(flockCopy.removeDropConfirm)) onRemove();
            }
          : undefined
      }
      media={
        drop.media.length
          ? drop.media.map((item) => <FloorMedia key={item.url} item={item} />)
          : undefined
      }
      footer={
        <>
          <p className="mt-3 text-sm font-medium text-sky-600 dark:text-sky-400">
            {flockCopy.replyAudiences[drop.reply_audience === 'tracked' || drop.reply_audience === 'managers' ? drop.reply_audience : 'floor']}
          </p>
          {showRooftop ? (
            <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
              {flockCopy.rooftop} · {drop.dealership_name}
            </p>
          ) : null}
          {notice ? <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{notice}</p> : null}
          <div className="mt-1 flex flex-wrap">
            <ReactionBar
              counts={drop.reaction_counts}
              mine={drop.my_reactions}
              disabled={!engage}
              kinds={['fire', 'clutch', 'learned', 'save']}
              onToggle={onToggle}
            />
          </div>
        </>
      }
    />
  );
}
