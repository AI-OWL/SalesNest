'use client';

import type { ReactNode } from 'react';

export type RepPageHeaderProps = {
  /** Blue eyebrow — matches admin `WorkspacePageHeader` (e.g. Rep, Analytics). */
  roleLabel?: string;
  /** Greeting line when using the home pattern (Good morning, Alex). */
  greeting?: string;
  displayFirstName?: string;
  /** Standalone page title when not using greeting (Practice, Leaderboard). */
  pageTitle?: string;
  subtitle?: string;
  contextLine?: string | null;
  /** Quick links or meta row under the subtitle (e.g. Course / Analytics tabs). */
  belowSubtitle?: ReactNode;
  actions?: ReactNode;
};

/** Rep-facing page title block — same rhythm as admin `WorkspacePageHeader`. */
export function RepPageHeader({
  roleLabel = 'Rep',
  greeting,
  displayFirstName,
  pageTitle,
  subtitle,
  contextLine,
  belowSubtitle,
  actions,
}: RepPageHeaderProps) {
  const heading =
    pageTitle ??
    `${greeting ?? 'Welcome'}${displayFirstName ? `, ${displayFirstName}` : ''}`;

  return (
    <header className="flex w-full min-w-0 shrink-0 flex-wrap items-start justify-between gap-4 sm:flex-nowrap bg-[color:var(--bg)] pb-8 pt-7 antialiased">
      <div className="min-w-0 flex-1 basis-full sm:basis-0">
        <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
          {roleLabel}
        </p>
        <h1
          className={`sn-page-title mb-2 text-[color:var(--t1)]${pageTitle ? '' : ' sn-dashboard-welcome'}`}
        >
          {heading}
        </h1>
        {subtitle ? (
          <p className="sn-measure text-sn-sm font-normal leading-snug tracking-[-0.01em] text-[color:var(--text-dim)]">
            {subtitle}
          </p>
        ) : null}
        {belowSubtitle ? <div className="flex flex-wrap gap-2 pt-1">{belowSubtitle}</div> : null}
      </div>
      {actions ? <div className="flex max-w-full shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}
