'use client';

import Link from 'next/link';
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
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-sm font-semibold text-[color:var(--t1)]"
        aria-hidden
      >
        {floorInitials(name) || 'F'}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <Link href={`/flock/profile/${userId}`} className="truncate text-base font-semibold text-[color:var(--t1)]">
            {name}
          </Link>
          <span className="truncate text-sm text-[color:var(--t2)]">{floorHandle(name)}</span>
          {time ? <span className="text-sm text-[color:var(--t2)]">· {time}</span> : null}
        </div>
        {meta ? <p className="text-sm text-[color:var(--t2)]">{meta}</p> : null}
      </div>
    </div>
  );
}

export function faceRowClass(extra?: string) {
  return cn('flex min-w-0 gap-3', extra);
}
