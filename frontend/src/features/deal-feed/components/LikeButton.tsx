'use client';

import { Heart } from 'lucide-react';
import { likeEntity, unlikeEntity, type LikeableType } from '@/features/deal-feed/api';
import { useOptimisticToggle } from '@/features/deal-feed/useOptimisticToggle';
import { flockCopy } from '@/lib/wording/flock';

export function LikeButton({
  likeableType,
  likeableId,
  initiallyLiked,
  initialCount,
  disabled,
  onSaved,
}: {
  likeableType: LikeableType;
  likeableId: string;
  initiallyLiked: boolean;
  initialCount: number;
  disabled?: boolean;
  onSaved?: () => void;
}) {
  const like = useOptimisticToggle({
    active: initiallyLiked,
    count: initialCount,
    run: (next) => (next ? likeEntity(likeableType, likeableId) : unlikeEntity(likeableType, likeableId)),
    onSaved,
    failedMessage: flockCopy.likeFailed,
  });
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        aria-pressed={like.active}
        aria-label={flockCopy.reactions.like}
        disabled={disabled || like.pending}
        onClick={() => void like.toggle()}
        className={`inline-flex items-center gap-1 text-sm transition-colors disabled:opacity-60 ${
          like.active ? 'text-pink-500' : 'text-[color:var(--t2)] hover:text-pink-500'
        }`}
      >
        <Heart className="h-4 w-4" fill={like.active ? 'currentColor' : 'none'} aria-hidden />
        <span className="tabular-nums">{like.count}</span>
      </button>
      {like.error ? (
        <span role="alert" className="text-xs text-[color:var(--t2)]">
          {like.error}
        </span>
      ) : null}
    </span>
  );
}
