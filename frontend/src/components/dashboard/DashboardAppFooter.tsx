'use client';

import { cn } from '@/lib/utils';

type DashboardAppFooterProps = {
  className?: string;
  /** @deprecated All surfaces use the same token footer (Section 16). */
  variant?: 'default' | 'sessionsInk';
};

/**
 * Full-width program footer — border-top only, no card (Section 16).
 */
export function DashboardAppFooter({ className }: DashboardAppFooterProps) {
  return (
    <footer
      className={cn('w-full shrink-0 border-t border-[color:var(--line)] bg-transparent', className)}
      role="contentinfo"
      aria-label="Legal notice"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 pb-4 pt-6">
        <p className="m-0 text-[11px] font-normal tracking-tight text-[color:var(--t3)]">
          SalesNest © {new Date().getFullYear()} SalesNest, Inc.
        </p>
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Footer links">
          {['Privacy', 'Terms', 'Help', 'Status', 'Security'].map((label) => (
            <span
              key={label}
              className="cursor-pointer text-[11px] font-normal tracking-tight text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              {label}
            </span>
          ))}
        </nav>
      </div>
      <div className="px-6 pb-8 pt-1">
        <p className="m-0 max-w-[1120px] text-[10px] leading-relaxed text-[color:color-mix(in_oklab,var(--t3)_82%,transparent)]">
          <span className="font-medium text-[color:var(--t3)]">Training notice.</span>{' '}
          SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be incomplete,
          approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other professional advice. The
          product is for practice and skill development only. You are responsible for how you use SalesNest and for
          following applicable laws, regulations, and your organization&apos;s policies.
        </p>
      </div>
    </footer>
  );
}
