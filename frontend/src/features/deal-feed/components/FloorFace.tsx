'use client';

import Link from 'next/link';
import { avatarTone } from '@/components/ui/tweet-card';
import { floorHandle, floorInitials } from '@/features/deal-feed/model';
import { cn } from '@/lib/utils';

export function FloorFace({
  name,
  userId,
  time,
  meta,
}: {
  name: string;
  userId: string;
  time?: string;
  meta?: string | null;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Link
        href={`/flock/profile/${userId}`}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tracking-wide',
          avatarTone(name),
        )}
        aria-hidden
      >
        {floorInitials(name) || 'F'}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1 text-[15px] leading-5">
          <Link href={`/flock/profile/${userId}`} className="truncate font-semibold text-[color:var(--t1)] hover:underline">
            {name}
          </Link>
          <span className="truncate text-[color:var(--t3)]">{floorHandle(name)}</span>
          {time ? <span className="shrink-0 whitespace-nowrap text-[color:var(--t3)]">· {time}</span> : null}
        </div>
        {meta ? <p className="text-[13px] leading-4 text-[color:var(--t3)]">{meta}</p> : null}
      </div>
    </div>
  );
}

export function faceRowClass(extra?: string) {
  return cn('flex min-w-0 gap-3', extra);
}
