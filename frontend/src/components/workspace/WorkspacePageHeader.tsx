'use client';

import {
  REP_OVERVIEW_PAGE_SUBTITLE,
  REP_OVERVIEW_PAGE_TITLE,
} from '@/features/home/repHomePageChrome';

export type WorkspacePageHeaderProps = {
  roleLabel?: string;
  greeting: string;
  displayFirstName: string;
  company: string;
  industryLine?: string | null;
  /** Client context line — DNA %, new-hire course, module count. */
  contextLine?: string | null;
  /** Short supporting line under the greeting (rep overview). */
  subtitle?: string | null;
};

/** Rep overview welcome — hierarchy tuned for `/home` overview only. */
export function WorkspacePageHeader({
  roleLabel,
  greeting,
  displayFirstName,
  subtitle,
}: WorkspacePageHeaderProps) {
  return (
    <header className="flex w-full min-w-0 shrink-0 items-start justify-between gap-4 bg-[color:var(--bg)] pb-8 pt-7 antialiased">
      <div className="min-w-0 flex-1">
        {roleLabel ? (
          <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
            {roleLabel}
          </p>
        ) : null}
        <h1 className={`mb-2 ${REP_OVERVIEW_PAGE_TITLE}`}>
          {greeting}, {displayFirstName}
        </h1>
        {subtitle ? <p className={REP_OVERVIEW_PAGE_SUBTITLE}>{subtitle}</p> : null}
      </div>
    </header>
  );
}
