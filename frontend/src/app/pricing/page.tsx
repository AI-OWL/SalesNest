'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSubscription } from '@/hooks/useSubscription';
import { useAuthStore } from '@/store/authStore';
import { STRIPE_PLANS, PlanType } from '@/config/stripe-config';
import { createCheckoutSession } from '@/lib/stripe/client';
import { Check, Zap, Crown, Building2, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function PricingPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { subscription } = useSubscription();
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [loadingPlan, setLoadingPlan] = useState<PlanType | null>(null);

  const handleSubscribe = async (planType: PlanType) => {
    if (!user) {
      router.push('/auth');
      return;
    }

    if (planType === 'FREE') {
      router.push('/training');
      return;
    }

    setLoadingPlan(planType);

    try {
      await createCheckoutSession({
        planType,
        interval,
        userId: user.id,
      });
    } catch (error: any) {
      console.error('[Pricing] Checkout error:', error);
      alert(error.message || 'Something went wrong. Please try again later.');
      setLoadingPlan(null);
    }
  };

  const getPlanIcon = (planType: PlanType) => {
    switch (planType) {
      case 'FREE':
        return Zap;
      case 'PRO':
        return Crown;
      case 'ENTERPRISE':
        return Building2;
    }
  };

  const isCurrentPlan = (planType: PlanType) => {
    return subscription?.plan_type === planType;
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-background">
          <div className="mx-auto max-w-[1280px] px-8 py-8">
            <div className="space-y-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold text-foreground tracking-tight">Pricing</h1>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground mt-1">
                    Choose your plan
                  </p>
                  <p className="text-muted-foreground mt-1 max-w-xl">
                    Unlock your full sales potential with AI-powered practice. Switch billing period anytime before
                    checkout.
                  </p>
                </div>
                <div
                  className="inline-flex shrink-0 items-center rounded-full border border-border bg-muted/50 p-1"
                  role="group"
                  aria-label="Billing period"
                >
                  <button
                    type="button"
                    onClick={() => setInterval('month')}
                    className={cn(
                      'rounded-full px-4 py-2 text-sm font-semibold transition-colors',
                      interval === 'month'
                        ? 'bg-background text-foreground shadow-sm border border-border'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setInterval('year')}
                    className={cn(
                      'rounded-full px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2',
                      interval === 'year'
                        ? 'bg-background text-foreground shadow-sm border border-border'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Annual
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-semibold border-0">
                      −20%
                    </Badge>
                  </button>
                </div>
              </div>

              <div className="h-px bg-border" />

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6 pt-2">
                {(Object.keys(STRIPE_PLANS) as PlanType[]).map((planType) => {
                  const plan = STRIPE_PLANS[planType];
                  const Icon = getPlanIcon(planType);
                  const price =
                    interval === 'year' && 'annualPrice' in plan ? plan.annualPrice : plan.price;
                  const pricePerMonth =
                    interval === 'year' && 'annualPrice' in plan
                      ? Math.round(plan.annualPrice / 12)
                      : plan.price;
                  const isCurrent = isCurrentPlan(planType);
                  const isLoading = loadingPlan === planType;
                  const isPremium = planType !== 'FREE';
                  const isPopular = planType === 'PRO';
                  const isDisabled = isCurrent || isLoading;

                  return (
                    <Card
                      key={planType}
                      className={cn(
                        'relative flex flex-col border-border shadow-soft transition-shadow hover:shadow-md',
                        isCurrent && 'ring-2 ring-primary border-primary',
                        isPopular && !isCurrent && 'border-primary/40 ring-1 ring-primary/20',
                      )}
                    >
                      {isPopular && (
                        <div className="absolute -top-2.5 left-1/2 z-10 -translate-x-1/2">
                          <Badge className="bg-primary text-primary-foreground text-xs font-semibold shadow-sm border-0">
                            Most popular
                          </Badge>
                        </div>
                      )}

                      <CardHeader className="pb-2 pt-8">
                        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary mb-3">
                          <Icon className="h-5 w-5" aria-hidden />
                        </div>
                        <CardTitle className="text-lg font-semibold">{plan.name}</CardTitle>
                        <div className="pt-2">
                          {planType === 'FREE' ? (
                            <p className="text-3xl font-bold text-foreground tracking-tight">Free</p>
                          ) : (
                            <>
                              <p className="text-3xl font-bold text-foreground tracking-tight">
                                ${pricePerMonth}
                                <span className="text-base font-normal text-muted-foreground">/mo</span>
                              </p>
                              {'annualPrice' in plan && plan.annualPrice && interval === 'year' && (
                                <CardDescription className="mt-1 text-xs">
                                  ${price} billed annually
                                </CardDescription>
                              )}
                            </>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="flex flex-1 flex-col pt-0">
                        <ul className="mb-6 flex-1 space-y-2.5">
                          {plan.features.map((feature, index) => (
                            <li key={index} className="flex items-start gap-2.5 text-sm text-foreground">
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                                <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden />
                              </span>
                              <span className="leading-snug">{feature}</span>
                            </li>
                          ))}
                        </ul>

                        <Button
                          onClick={() => handleSubscribe(planType)}
                          disabled={isDisabled}
                          size="lg"
                          className={cn('w-full rounded-lg font-semibold', isCurrent && 'pointer-events-none')}
                          variant={isCurrent ? 'secondary' : isPremium ? 'default' : 'outline'}
                        >
                          {isLoading ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Processing…
                            </>
                          ) : isCurrent ? (
                            'Current plan'
                          ) : planType === 'FREE' ? (
                            'Get started'
                          ) : (
                            'Upgrade now'
                          )}
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              <div className="border-t border-border pt-8 space-y-2 text-sm text-muted-foreground">
                <p>All plans include a 14-day free trial. Cancel anytime.</p>
                <p>
                  Questions?{' '}
                  <a href="mailto:info@salesnest.org" className="text-primary font-medium hover:underline">
                    info@salesnest.org
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
