'use client';

import Link from 'next/link';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';

const footerColumns = [
  {
    title: 'Product',
    links: [
      { label: 'Features', href: '#features' },
      { label: 'Pricing', href: '#pricing' },
      { label: 'Request demo', href: '#demo' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '#about' },
      { label: 'Team', href: '#team' },
      { label: 'Resources', href: '#resources' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Log in', href: '/auth/login' },
      { label: 'Get started', href: '/onboarding' },
    ],
  },
];

export function LandingFooter() {
  return (
    <footer className="border-t border-border bg-muted/15">
      <div className="max-w-6xl mx-auto px-6 py-12 sm:py-14">
        <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-xs">
            <a href="#about" aria-label="Go to About SalesNest section" className="inline-block">
              <SalesNestLogo className="h-7 w-auto" />
            </a>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              AI-powered sales training with voice personas, lead intelligence, CRM integrations,
              and session scoring—built for teams that sell for real.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 sm:gap-12">
            {footerColumns.map((col) => (
              <div key={col.title}>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {col.title}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      {link.href.startsWith('#') ? (
                        <a
                          href={link.href}
                          className="text-sm text-foreground/80 hover:text-primary transition-colors"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <Link
                          href={link.href}
                          className="text-sm text-foreground/80 hover:text-primary transition-colors"
                        >
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-border pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} SalesNest. All rights reserved.
          </p>
          <p className="text-xs text-muted-foreground">
            Proprietary platform · Supabase-secured · Voice via OpenAI Realtime
          </p>
        </div>
      </div>
    </footer>
  );
}
