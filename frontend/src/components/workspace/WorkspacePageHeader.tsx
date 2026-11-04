'use client';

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

export function WorkspacePageHeader({
  roleLabel,
  greeting,
  displayFirstName,
  subtitle,
}: WorkspacePageHeaderProps) {
  return (
    <header className="w-full min-w-0 shrink-0 bg-[color:var(--bg)] pb-8 pt-7 antialiased">
      <div className="min-w-0">
        {roleLabel ? (
          <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">{roleLabel}</p>
        ) : null}
        <h1 className="sn-dashboard-welcome mb-2 text-[color:var(--t1)]">
          {greeting}, {displayFirstName}
        </h1>
        {subtitle ? (
          <p className="max-w-xl text-sn-sm leading-relaxed text-[color:var(--t2)]">{subtitle}</p>
        ) : null}
      </div>
    </header>
  );
}
