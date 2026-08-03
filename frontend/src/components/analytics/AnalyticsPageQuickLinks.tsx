'use client';

import Link from 'next/link';
import { BarChart3, GraduationCap, Layers3, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

type AnalyticsPageQuickLinksProps = {
  variant?: 'overview' | 'skills';
  className?: string;
};

export function AnalyticsPageQuickLinks({ variant = 'overview', className }: AnalyticsPageQuickLinksProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4 text-[13px] text-[color:var(--t2)]',
        className,
      )}
    >
      <span>Set up your workspace to unlock live analytics on this page.</span>
      <div className="inline-flex flex-wrap items-center gap-3">
        <Link
          href="/team"
          className="inline-flex items-center gap-1 font-semibold text-[color:var(--blue)] transition-opacity hover:opacity-80"
        >
          <Users className="size-4" aria-hidden />
          Team
        </Link>
        {variant === 'overview' ? (
          <Link
            href="/analytics?tab=skills"
            className="inline-flex items-center gap-1 font-semibold text-[color:var(--t1)] transition-colors hover:text-[color:var(--blue)]"
          >
            <GraduationCap className="size-4" aria-hidden />
            Skills
          </Link>
        ) : (
          <Link
            href="/analytics"
            className="inline-flex items-center gap-1 font-semibold text-[color:var(--t1)] transition-colors hover:text-[color:var(--blue)]"
          >
            <BarChart3 className="size-4" aria-hidden />
            Overview
          </Link>
        )}
        <Link
          href="/library"
          className="inline-flex items-center gap-1 font-semibold text-[color:var(--t1)] transition-colors hover:text-[color:var(--blue)]"
        >
          <Layers3 className="size-4" aria-hidden />
          Library
        </Link>
      </div>
    </div>
  );
}
