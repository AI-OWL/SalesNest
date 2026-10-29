import type { ReactNode } from 'react';
import Link from 'next/link';
import { flockCopy } from '@/lib/wording/flock';

export const PANEL =
  'overflow-hidden rounded-[20px] border border-[color:var(--line)] bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(15,23,42,0.05)]';
export const PANEL_ROW = 'block px-4 py-3 transition-colors hover:bg-[color:var(--s3)]';

export function RailPanel({
  title,
  busy,
  children,
  moreHref,
}: {
  title: string;
  busy?: boolean;
  children: ReactNode;
  moreHref?: string;
}) {
  return (
    <section className={PANEL} aria-busy={busy}>
      <h3 className="px-4 pb-1.5 pt-3.5 text-[15px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">{title}</h3>
      {children}
      {moreHref ? (
        <Link
          href={moreHref}
          className="block border-t border-[color:var(--line)] px-4 py-3 text-[13px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s3)]"
        >
          {flockCopy.news.showMore}
        </Link>
      ) : null}
    </section>
  );
}

/** One "What's happening" row: a small icon + context line, a bold title, an optional quiet line. */
export function RailRow({
  href,
  icon,
  meta,
  title,
  sub,
  capitalize,
}: {
  href: string;
  icon: ReactNode;
  meta: string;
  title: string;
  sub?: string;
  capitalize?: boolean;
}) {
  return (
    <li>
      <Link href={href} className={PANEL_ROW}>
        <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-[color:var(--t3)]">
          <span className="shrink-0 text-[color:var(--t3)]">{icon}</span>
          <span className="truncate">{meta}</span>
        </span>
        <span className={`mt-0.5 line-clamp-2 text-[14px] font-semibold leading-5 text-[color:var(--t1)] ${capitalize ? 'capitalize' : ''}`}>
          {title}
        </span>
        {sub ? <span className="mt-0.5 block truncate text-[13px] text-[color:var(--t3)]">{sub}</span> : null}
      </Link>
    </li>
  );
}

export function PanelState({
  loading,
  failed,
  empty,
  emptyText,
  emptyIcon,
  onRetry,
}: {
  loading: boolean;
  failed: boolean;
  empty: boolean;
  emptyText: string;
  emptyIcon?: ReactNode;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div className="flex flex-col gap-4 px-4 pb-4 pt-2" aria-live="polite">
        <span className="sr-only">{flockCopy.loading}</span>
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex animate-pulse flex-col gap-1.5">
            <div className="h-2.5 w-1/3 rounded-full bg-[color:var(--s4)]" />
            <div className="h-3.5 w-11/12 rounded-full bg-[color:var(--s4)]" />
          </div>
        ))}
      </div>
    );
  }
  if (failed) {
    return (
      <p className="px-4 pb-3 text-sm text-[color:var(--t2)]">
        {flockCopy.loadError}{' '}
        <button type="button" className="font-medium text-[color:var(--blue)]" onClick={onRetry}>
          {flockCopy.retry}
        </button>
      </p>
    );
  }
  if (empty) {
    return (
      <p className="flex items-center gap-2 px-4 pb-3 text-sm text-[color:var(--t3)]">
        {emptyIcon ? <span className="shrink-0">{emptyIcon}</span> : null}
        <span>{emptyText}</span>
      </p>
    );
  }
  return null;
}
