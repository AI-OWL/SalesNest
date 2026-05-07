'use client';

import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

const DASHBOARD_FOOTER_TRAINING_FULL =
  'Training notice. SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other professional advice. The product is for practice and skill development only. You are responsible for how you use SalesNest and for following applicable laws, regulations, and your organization\'s policies.';

type DashboardAppFooterProps = {
  className?: string;
  /** @deprecated All surfaces use the same token footer (Section 16). */
  variant?: 'default' | 'sessionsInk';
  /** Solid dark surfaces (e.g. Company DNA create) — fixed hex text/border instead of theme tokens */
  tone?: 'default' | 'dnaInk';
};

/**
 * Full-width program footer — border-top only, no card (Section 16).
 */
export function DashboardAppFooter({ className, tone = 'default' }: DashboardAppFooterProps) {
  const { role } = useAuthStore();
  if (role === 'salesrep') return null;

  const isDnaInk = tone === 'dnaInk'
  const rowMuted = isDnaInk ? 'text-[#9CA3AF]' : 'text-[color:var(--t3)]'
  const linkRow = isDnaInk
    ? 'text-[#9CA3AF] hover:text-[#C4CBD4]'
    : 'text-[color:var(--t3)] hover:text-[color:var(--t2)]'
  const noticeLine = isDnaInk
    ? 'text-[color:color-mix(in_oklab,#9CA3AF_82%,transparent)]'
    : 'text-[color:color-mix(in_oklab,var(--t3)_82%,transparent)]'
  const noticeLead = isDnaInk ? 'text-[#ADB3BD]' : 'text-[color:var(--t3)]'
  const railBorder = isDnaInk ? 'border-[#32343A]' : 'border-[color:var(--line)]'
  const railBg = isDnaInk ? 'bg-[#141417]' : 'bg-transparent'

  return (
    <footer
      className={cn(
        'sn-app-footer-rail flex w-full flex-col border-t px-[18px] pb-[14px] pt-[14px]',
        railBorder,
        railBg,
        className
      )}
      role="contentinfo"
      aria-label="Legal notice"
    >
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-1">
        <div className="flex min-h-0 items-center justify-between gap-3">
          <p className={cn('m-0 min-w-0 flex-1 truncate text-[11px] font-normal tracking-tight', rowMuted)}>
            SalesNest © {new Date().getFullYear()} SalesNest, Inc.
          </p>
          <nav
            className="flex shrink-0 flex-nowrap items-center gap-x-4 gap-y-0 overflow-x-auto whitespace-nowrap [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Footer links"
          >
            {['Privacy', 'Terms', 'Help', 'Status', 'Security'].map((label) => (
              <span
                key={label}
                className={cn(
                  'cursor-pointer text-[11px] font-normal tracking-tight transition-colors duration-150',
                  linkRow,
                )}
              >
                {label}
              </span>
            ))}
          </nav>
        </div>
        <p className={cn('m-0 min-h-0 max-w-[1120px] truncate text-[10px] leading-snug', noticeLine)} title={DASHBOARD_FOOTER_TRAINING_FULL}>
          <span className={cn('font-medium', noticeLead)}>Training notice.</span>{' '}
          SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be incomplete,
          approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other professional advice. The
          product is for practice and skill development only. You are responsible for how you use SalesNest and for
          following applicable laws, regulations, and your organization&apos;s policies.
        </p>
      </div>
    </footer>
  );
}
