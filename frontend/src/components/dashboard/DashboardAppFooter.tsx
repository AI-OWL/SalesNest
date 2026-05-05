'use client';

import { cn } from '@/lib/utils';

const DASHBOARD_FOOTER_TRAINING_FULL =
  'Training notice. SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other professional advice. The product is for practice and skill development only. You are responsible for how you use SalesNest and for following applicable laws, regulations, and your organization\'s policies.';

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
      className={cn(
        'sn-app-footer-rail flex w-full flex-col border-t border-[color:var(--line)] bg-transparent px-[18px] pb-[14px] pt-[14px]',
        className
      )}
      role="contentinfo"
      aria-label="Legal notice"
    >
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-1">
        <div className="flex min-h-0 items-center justify-between gap-3">
          <p className="m-0 min-w-0 flex-1 truncate text-[11px] font-normal tracking-tight text-[color:var(--t3)]">
            SalesNest © {new Date().getFullYear()} SalesNest, Inc.
          </p>
          <nav
            className="flex shrink-0 flex-nowrap items-center gap-x-4 gap-y-0 overflow-x-auto whitespace-nowrap [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Footer links"
          >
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
        <p
          className="m-0 min-h-0 max-w-[1120px] truncate text-[10px] leading-snug text-[color:color-mix(in_oklab,var(--t3)_82%,transparent)]"
          title={DASHBOARD_FOOTER_TRAINING_FULL}
        >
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
