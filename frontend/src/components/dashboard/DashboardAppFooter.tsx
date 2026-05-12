'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';

const DASHBOARD_FOOTER_TRAINING_FULL =
  'Training notice. SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other professional advice. The product is for practice and skill development only. You are responsible for how you use SalesNest and for following applicable laws, regulations, and your organization\'s policies.';

/** Primary nav — in-app routes where we have screens; mailto for policies not yet on-site. */
const FOOTER_LINKS: { label: string; href: string }[] = [
  { label: 'Privacy', href: '/settings?tab=privacy' },
  { label: 'Terms', href: 'mailto:info@salesnest.org?subject=Terms%20%28SalesNest%29' },
  { label: 'Help', href: '/help' },
  { label: 'Status', href: 'mailto:info@salesnest.org?subject=Service%20status%20inquiry' },
  { label: 'Security', href: 'mailto:info@salesnest.org?subject=Security%20%28SalesNest%29' },
];

type DashboardAppFooterProps = {
  className?: string;
  /** @deprecated All surfaces use the same token footer (Section 16). */
  variant?: 'default' | 'sessionsInk';
  /** Solid dark surfaces (e.g. Company DNA create) — tuned hex on charcoal */
  tone?: 'default' | 'dnaInk';
};

/**
 * Full-width program footer — border-top only, no card (Section 16).
 */
export function DashboardAppFooter({ className, tone = 'default' }: DashboardAppFooterProps) {
  const isDnaInk = tone === 'dnaInk';

  const copyrightCls = isDnaInk
    ? 'text-[13px] font-medium text-[#D1D5DC]'
    : 'text-[13px] font-medium text-[color:color-mix(in_oklab,var(--t2)_28%,var(--t1)_72%)]';

  const navCls = isDnaInk
    ? 'text-[12px] font-medium text-[#B8BCC5] underline-offset-4 hover:text-[#E8EAED] hover:underline'
    : 'text-[12px] font-medium text-[color:color-mix(in_oklab,var(--t2)_38%,var(--t1)_62%)] underline-offset-4 hover:text-[color:var(--t1)] hover:underline';

  const noticeBodyCls = isDnaInk
    ? 'text-[12px] leading-relaxed text-[#B0B6C0]'
    : 'text-[12px] leading-relaxed text-[color:color-mix(in_oklab,var(--t2)_44%,var(--t1)_56%)]';

  const noticeLeadCls = isDnaInk ? 'font-semibold text-[#CED4DD]' : 'font-semibold text-[color:color-mix(in_oklab,var(--t2)_22%,var(--t1)_78%)]';

  const railBorder = isDnaInk ? 'border-[#32343A]' : 'border-[color:var(--line)]';
  const railBg = isDnaInk ? 'bg-[#141417]' : 'bg-transparent';

  return (
    <footer
      className={cn(
        'sn-app-footer-rail flex w-full shrink-0 flex-col border-t px-5 pb-[max(18px,env(safe-area-inset-bottom,0px))] pt-5 sm:px-8',
        railBorder,
        railBg,
        className,
      )}
      role="contentinfo"
      aria-label="Legal notice"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <p className={cn('m-0 min-w-0', copyrightCls)}>
            SalesNest © {new Date().getFullYear()} SalesNest, Inc.
          </p>
          <nav
            className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 sm:justify-end"
            aria-label="Footer links"
          >
            {FOOTER_LINKS.map(({ label, href }) => {
              const isMail = href.startsWith('mailto:');
              const shared = cn(
                'transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
                navCls,
              );
              if (isMail) {
                return (
                  <a key={label} href={href} className={shared}>
                    {label}
                  </a>
                );
              }
              return (
                <Link key={label} href={href} className={shared}>
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <p className={cn('m-0 max-w-[88ch]', noticeBodyCls)} title={DASHBOARD_FOOTER_TRAINING_FULL}>
          <span className={noticeLeadCls}>Training notice.</span>{' '}
          SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be incomplete,
          approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other professional advice. The
          product is for practice and skill development only. You are responsible for how you use SalesNest and for
          following applicable laws, regulations, and your organization&apos;s policies.
        </p>
      </div>
    </footer>
  );
}
