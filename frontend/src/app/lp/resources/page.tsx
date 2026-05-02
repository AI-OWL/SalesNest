'use client';

import Link from 'next/link';
import { Layers, HelpCircle, BookOpen, Sparkles } from 'lucide-react';

const cards = [
  {
    icon: Layers,
    title: 'Product tour',
    body: 'See AI roleplay, scoring, and team practice in the overview above — or start a free account to try it live.',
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
    <div className="px-6 py-16 sm:py-24">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl not-italic">
          Resources
        </h1>
        <p className="mx-auto mt-4 text-muted-foreground text-base sm:text-lg not-italic">
          Everything you need to evaluate SalesNest, onboard reps, and get support.
        </p>
      </div>

      <div className="mx-auto mt-14 grid max-w-5xl gap-6 sm:grid-cols-2">
        {cards.map(({ icon: Icon, title, body, href, cta }) => {
          const isMail = href.startsWith('mailto:');
          const linkClass =
            'mt-4 inline-flex items-center text-sm font-semibold text-primary hover:underline';
          return (
            <div
              key={title}
              className="relative flex flex-col rounded-2xl border border-border bg-card p-6 shadow-sm not-italic"
            >
              <div
                className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"
                aria-hidden
              >
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-bold text-foreground">{title}</h2>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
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
