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
    <footer className={cn('w-full shrink-0 bg-transparent', className)} role="contentinfo" aria-label="Legal notice">
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line)] px-6 py-3.5">
        <p style={{ fontSize: '11px', fontWeight: 400, letterSpacing: '-0.01em', color: '#505058', margin: 0 }}>
          SalesNest © {new Date().getFullYear()} SalesNest, Inc.
        </p>
        <nav className="flex flex-wrap gap-4" aria-label="Footer links">
          {['Privacy', 'Terms', 'Help', 'Status', 'Security'].map((label) => (
            <span
              key={label}
              className="cursor-pointer text-[#505058] transition-colors duration-150 hover:text-[#8E8E9A]"
              style={{ fontSize: '11px', fontWeight: 400, letterSpacing: '-0.01em' }}
            >
              {label}
            </span>
          ))}
        </nav>
      </div>
      <div className="border-t border-[color:var(--line)] px-6 pb-4 pt-2.5">
        <p className="m-0 max-w-[1000px]" style={{ fontSize: '10px', lineHeight: 1.5, color: '#505058' }}>
          <span className="font-medium" style={{ color: '#8E8E9A' }}>
            Training notice.
          </span>{' '}
          SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be incomplete,
          approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other professional advice. The
          product is for practice and skill development only. You are responsible for how you use SalesNest and for
          following applicable laws, regulations, and your organization&apos;s policies.
        </p>
      </div>
    </footer>
  );
}
