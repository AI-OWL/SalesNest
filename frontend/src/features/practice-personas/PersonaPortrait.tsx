'use client';

import Image from 'next/image';
import { useState } from 'react';

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}

export function personaPortraitSrc(name: string, portraitUrl?: string | null) {
  if (portraitUrl) return portraitUrl;
  const slug = name.trim().toLowerCase().split(/\s+/).filter(Boolean).join('-');
  return slug ? `/personas/${slug}.jpg` : '';
}

export function PersonaPortrait({
  name,
  portraitUrl,
  className,
}: {
  name: string;
  portraitUrl?: string | null;
  className: string;
}) {
  const src = personaPortraitSrc(name, portraitUrl);
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span className={`flex shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] font-semibold text-[color:var(--t1)] ${className}`}>
        {initials(name)}
      </span>
    );
  }
  return (
    <span className={`relative inline-flex shrink-0 overflow-hidden rounded-full ${className}`}>
      <Image
        src={src}
        alt=""
        fill
        sizes="96px"
        unoptimized
        className="object-cover"
        onError={() => setBroken(true)}
      />
    </span>
  );
}
