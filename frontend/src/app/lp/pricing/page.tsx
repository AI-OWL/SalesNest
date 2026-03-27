'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { STRIPE_PLANS } from '@/config/stripe-config';
import { Check, Zap, Crown, Building2 } from 'lucide-react';

const icons = {
  FREE: Zap,
  PRO: Crown,
  ENTERPRISE: Building2,
} as const;

export default function MarketingPricingPage() {
  return (
    <div className="px-6 py-16 sm:py-24">
      <div className="mx-auto max-w-5xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Simple pricing for every stage
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-muted-foreground text-base sm:text-lg not-italic">
          Start free, upgrade when your team is ready. Volume and security needs? We&apos;ll tailor
          Enterprise to your org.
        </p>
      </div>

      <div className="mx-auto mt-14 grid max-w-6xl gap-6 md:grid-cols-3">
        {(['FREE', 'PRO', 'ENTERPRISE'] as const).map((key) => {
          const plan = STRIPE_PLANS[key];
          const Icon = icons[key];
          const isPro = key === 'PRO';
          const isEnterprise = key === 'ENTERPRISE';

          return (
            <div
              key={key}
              className={`relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm not-italic ${
                isPro
                  ? 'border-primary/50 ring-2 ring-primary/20 md:scale-[1.02]'
                  : 'border-border'
              }`}
            >
              <div className="mb-4 flex items-center gap-2">
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    isEnterprise ? 'text-sky-400' : isPro ? 'text-primary' : 'text-foreground'
                  }`}
                />
                <span
                  className={`text-sm font-bold tracking-wide ${
                    isEnterprise ? 'text-sky-400' : isPro ? 'text-primary' : 'text-foreground'
                  }`}
                >
                  {plan.name.toUpperCase()}
                </span>
              </div>

              <div className="mb-6">
                {key === 'FREE' && (
                  <p className="text-3xl font-bold text-foreground">$0</p>
                )}
                {key === 'PRO' && (
                  <p className="text-3xl font-bold text-foreground">${plan.price}/mo</p>
                )}
                {key === 'ENTERPRISE' && (
                  <>
                    <p className="text-3xl font-bold text-foreground">Custom</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Seats, SSO, and contracts built for your org
                    </p>
                  </>
                )}
              </div>

              <ul className="mb-8 flex-1 space-y-3 text-left text-sm">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.5} />
                    <span className="text-muted-foreground">{f}</span>
                  </li>
                ))}
              </ul>

              {key === 'FREE' && (
                <Button className="w-full rounded-xl" asChild>
                  <Link href="/onboarding">Start free</Link>
                </Button>
              )}
              {key === 'PRO' && (
                <Button className="w-full rounded-xl" asChild>
                  <Link href="/auth/login?redirect=/pricing">Get Pro</Link>
                </Button>
              )}
              {key === 'ENTERPRISE' && (
                <Button variant="outline" className="w-full rounded-xl border-border bg-transparent" asChild>
                  <Link href="/lp/request-demo">Contact sales</Link>
                </Button>
              )}
            </div>
          );
        })}
      </div>

      <p className="mx-auto mt-12 max-w-2xl text-center text-sm text-muted-foreground not-italic">
        Logged in? Manage billing anytime from{' '}
        <Link href="/home" className="font-medium text-primary hover:underline">
          your account
        </Link>
        .
      </p>
    </div>
  );
}
