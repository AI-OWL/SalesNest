'use client';

import type { ReactNode } from 'react';

export type RepPageHeaderProps = {
  /** Blue eyebrow , matches admin `WorkspacePageHeader` (e.g. Rep, Analytics). */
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

/** Rep-facing page title block , same rhythm as admin `WorkspacePageHeader`. */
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
    <header className="flex w-full min-w-0 shrink-0 items-start justify-between gap-4 bg-[color:var(--bg)] pb-8 pt-7 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="min-w-0 flex-1">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
          {roleLabel}
        </p>
        <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
          {heading}
        </h1>
        {subtitle ? (
          <p className="text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
            {subtitle}
          </p>
        ) : null}
        {belowSubtitle ? <div className="flex flex-wrap gap-2 pt-1">{belowSubtitle}</div> : null}
        {contextLine?.trim() ? (
          <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t3)]">{contextLine.trim()}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}
