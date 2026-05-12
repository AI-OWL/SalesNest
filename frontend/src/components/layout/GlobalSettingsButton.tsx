'use client';

import Link from 'next/link';
import { Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Same chrome as {@link GlobalNotificationButton} — links to app settings. */
export function GlobalSettingsButton({ className }: { className?: string }) {
  return (
    <Link
      href="/settings"
      prefetch
      aria-label="Settings"
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] transition hover:bg-[color:var(--s3)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40',
        className,
      )}
    >
      <Settings className="size-5" strokeWidth={1.5} aria-hidden />
    </Link>
  );
}
