'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';

type TeamPageEmptyPanelProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
};

export function TeamPageEmptyPanel({
  icon: Icon,
  title,
  description,
  action,
  className,
}: TeamPageEmptyPanelProps) {
  return (
    <div
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'flex flex-col items-center px-6 py-12 text-center sm:px-10 sm:py-14',
        className,
      )}
    >
      <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_28%,transparent)]">
        <Icon className="size-7 text-[color:var(--blue)]" aria-hidden />
      </span>
      <h3 className="text-[17px] font-semibold tracking-tight text-[color:var(--t1)]">{title}</h3>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-[color:var(--t2)]">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
