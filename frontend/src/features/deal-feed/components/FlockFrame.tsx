'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY } from '@/components/layout/enterprisePageChrome';
import { FloorRail } from '@/features/deal-feed/components/FloorRail';
import { flockCopy } from '@/lib/wording/flock';

export function FlockFrame({ children }: { children: ReactNode }) {
  return <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>{children}</div>;
}

/** X-style layout: a timeline column and a fixed-width rail beside it. On desktop the page fills
 *  the window and each column scrolls on its own, so a long Drop never pushes the rail away. */
export function FlockShell({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  return (
    <div
      className={cn(
        ENTERPRISE_MAIN_SCROLL_CLASS,
        ENTERPRISE_PAGE_TYPOGRAPHY,
        'lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:pb-4',
        flush && 'pb-0 pt-0 sm:pb-0 sm:pt-0',
      )}
    >
      <div className="mx-auto grid w-full max-w-[1140px] items-start gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,760px)_minmax(300px,350px)] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch lg:justify-center lg:gap-7">
        <div className="sn-v3-scrollbar flex min-w-0 flex-col gap-4 sm:gap-5 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:rounded-[20px] lg:[&>*]:shrink-0">
          {children}
        </div>
        <FloorRail className={cn(flush && 'lg:pt-3')} />
      </div>
    </div>
  );
}

/** The rounded timeline card every Flock page sits in. */
export const FLOCK_COLUMN =
  '-mx-5 min-h-[calc(100dvh-6rem)] lg:min-h-full overflow-clip border-[color:var(--line)] bg-[color:var(--s1)] sm:mx-0 sm:rounded-[20px] sm:border sm:shadow-[0_1px_2px_rgba(15,23,42,0.05)]';

export const FLOCK_TOP_BAR =
  'sticky top-0 z-20 border-b border-[color:var(--line)] bg-[color-mix(in_srgb,var(--s1)_94%,transparent)] backdrop-blur-xl backdrop-saturate-150 sm:rounded-t-[20px]';

/** Goes to the previous page when there is one inside the app, otherwise to `fallback`. */
export function FlockBackButton({ fallback = '/flock', label = flockCopy.back }: { fallback?: string; label?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="-ml-2 flex size-9 shrink-0 items-center justify-center rounded-full text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
      onClick={() => {
        const cameFromApp = document.referrer.startsWith(window.location.origin);
        if (cameFromApp && window.history.length > 1) router.back();
        else router.push(fallback);
      }}
    >
      <ArrowLeft className="size-5" aria-hidden />
    </button>
  );
}

/** X-style sticky page header: back arrow, title, a quiet line under it, and an optional action on the right. */
export function FlockTopBar({
  title,
  subtitle,
  back = true,
  backHref,
  backLabel,
  action,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: boolean;
  backHref?: string;
  backLabel?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className={FLOCK_TOP_BAR}>
      <div className="flex min-h-[53px] items-center gap-6 px-4 py-1.5">
        {back ? <FlockBackButton fallback={backHref} label={backLabel} /> : null}
        <div className="min-w-0 flex-1">
          <h1 className="truncate !text-[18px] font-semibold !leading-6 tracking-[-0.01em] text-[color:var(--t1)]">{title}</h1>
          {subtitle ? <p className="truncate text-[13px] leading-4 text-[color:var(--t3)]">{subtitle}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </header>
  );
}

export function flockButtonClass(active = false) {
  return cn(
    'rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors',
    active
      ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--blue)]'
      : 'border-[color:var(--line2)] bg-transparent text-[color:var(--t1)] hover:bg-[color:var(--s3)]',
  );
}
