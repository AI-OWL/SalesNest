'use client';

import Image from 'next/image';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { personaPortraitSrc } from '@/features/training/personaPortraits';

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

export function PersonaPortrait({
  name,
  gender,
  className,
  sizes = '96px',
}: {
  name: string;
  gender?: string | null;
  className?: string;
  sizes?: string;
}) {
  const src = personaPortraitSrc(name, gender);
  const [broken, setBroken] = useState(false);

  if (!src || broken) {
    return (
      <span
        className={cn(
          'flex shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] font-semibold text-[color:var(--t1)]',
          className,
        )}
        aria-hidden
      >
        {initials(name)}
      </span>
    );
  }

  return (
    <span className={cn('relative inline-flex shrink-0 overflow-hidden rounded-full', className)}>
      <Image
        src={src}
        alt=""
        fill
        sizes={sizes}
        unoptimized
        className="object-cover"
        onError={() => setBroken(true)}
      />
    </span>
  );
}
