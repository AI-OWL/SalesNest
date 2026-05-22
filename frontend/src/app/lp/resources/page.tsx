'use client';

import Link from 'next/link';
import { Layers, HelpCircle, BookOpen, Sparkles } from 'lucide-react';

const cards = [
  {
    icon: Layers,
    title: 'Product tour',
    body: 'See Hatch roleplay, scoring, and team practice in the overview above — or start a free account to try it live.',
    href: '/lp/product',
    cta: 'Explore features',
  },
  {
    icon: HelpCircle,
    title: 'Help center',
    body: 'Guides for training, billing, integrations, and troubleshooting.',
    href: 'mailto:sales@salesnest.com?subject=Help%20center',
    cta: 'Visit help',
  },
  {
    icon: BookOpen,
    title: 'For revenue teams',
    body: 'Rollout playbooks, admin reporting, and security for B2B orgs.',
    href: '/lp/company',
    cta: 'Teams & enterprise',
  },
  {
    icon: Sparkles,
    title: "What's next",
    body: 'We ship improvements weekly. Request a demo to see the roadmap and upcoming releases.',
    href: '/lp/request-demo',
    cta: 'Request a demo',
  },
] as const;

export default function MarketingResourcesPage() {
  return (
    <div className="lp-page">
      <header className="lp-page-header max-w-3xl">
        <h1 className="lp-h1">Resources</h1>
        <p className="lp-lead">
          Everything you need to evaluate SalesNest, onboard reps, and get support.
        </p>
      </header>

      <div className="mx-auto mt-12 grid max-w-5xl gap-4 sm:grid-cols-2">
        {cards.map(({ icon: Icon, title, body, href, cta }) => {
          const isMail = href.startsWith('mailto:');
          const linkClass = 'lp-surface-footer mt-4 inline-flex items-center hover:underline';
          return (
            <div key={title} className="lp-surface flex flex-col p-6 not-italic">
              <div className="lp-icon-tile mb-4" aria-hidden>
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="lp-surface-title text-lg">{title}</h2>
              <p className="lp-surface-body flex-1">{body}</p>
              {isMail ? (
                <a href={href} className={linkClass}>
                  {cta} →
                </a>
              ) : (
                <Link href={href} className={linkClass}>
                  {cta} →
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
