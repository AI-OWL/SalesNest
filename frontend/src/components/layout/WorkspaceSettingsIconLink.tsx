'use client';

import Link from 'next/link';
import { Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Icon-button link to `/settings` — matches rep home header chrome (notifications, etc.). */
export function WorkspaceSettingsIconLink({ className }: { className?: string }) {
  return (
    <Link
      href="/settings"
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]',
        'border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] shadow-sm',
        'transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]',
        className,
      )}
      aria-label="Settings"
      title="Settings"
      prefetch
    >
      <Settings className="h-4 w-4" aria-hidden />
    </Link>
  );
}
