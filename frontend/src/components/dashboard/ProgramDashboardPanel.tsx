'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Compact SaaS tile: header row, flexible body (stretch in grid), optional footer.
 */
export function ProgramDashboardPanel({
  href,
  eyebrow,
  title,
  actionLabel = 'View all',
  children,
  footer,
  className,
}: {
  href: string;
  eyebrow: string;
  title: string;
  actionLabel?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-left shadow-[var(--shd-xs)] transition-shadow hover:shadow-[var(--shd-sm)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className,
      )}
    >
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>
          <p className="mt-1 text-sm font-semibold tracking-tight text-foreground sm:text-base">{title}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary group-hover:underline sm:text-sm">
          <span className="max-w-[7rem] truncate sm:max-w-none">{actionLabel}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-4 py-3.5 sm:px-5 sm:py-4">{children}</div>
      {footer ? (
        <div className="shrink-0 border-t border-border bg-muted/20 px-4 py-3 sm:px-5">{footer}</div>
      ) : null}
    </Link>
  );
}
