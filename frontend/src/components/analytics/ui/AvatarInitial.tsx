'use client';

import { cn } from '@/lib/utils';

const TINTS = [
  'color-mix(in oklab, var(--blue) 82%, white)',
  'color-mix(in oklab, var(--blue) 68%, #8eb6ff)',
  'color-mix(in oklab, var(--blue) 74%, #6d8cff)',
  'color-mix(in oklab, var(--blue) 58%, #b9d2ff)',
] as const;

function hashName(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return hash % TINTS.length;
}

export function initialsFromName(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function AvatarInitial({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const tint = TINTS[hashName(name || '?')] ?? TINTS[0];
  return (
    <span
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sn-xs font-semibold tracking-wide text-white',
        className,
      )}
      style={{ background: tint }}
      aria-hidden
    >
      {initialsFromName(name || '?')}
    </span>
  );
}
