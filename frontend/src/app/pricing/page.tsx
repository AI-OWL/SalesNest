'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useSubscription } from '@/hooks/useSubscription';
import { useAuthStore } from '@/store/authStore';
import { STRIPE_PLANS, PlanType } from '@/config/stripe-config';
import { Check, Zap, Crown, Building2, Loader2, Sparkles } from 'lucide-react';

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
      const response = await fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planType,
          interval,
          userId: user.id,
        }),
      });

      const data = await response.json();

      if (data.error) {
        alert(data.error);
        setLoadingPlan(null);
        return;
      }

      if (data.url) {
        window.location.href = data.url;
      }
    } catch (error: any) {
      alert('Something went wrong. Please try again later.');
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

  const getPlanGradient = (planType: PlanType) => {
    switch (planType) {
      case 'FREE':
        return 'from-gray-500 to-gray-600';
      case 'PRO':
        return 'from-primary to-primary-hover';
      case 'ENTERPRISE':
        return 'from-secondary to-secondary-hover';
    }
  };

  const isCurrentPlan = (planType: PlanType) => {
    return subscription?.plan_type === planType;
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-gradient-to-br from-surface via-background to-surface-alt p-8">
          {/* Header */}
          <div className="max-w-6xl mx-auto text-center mb-12">
            <div className="inline-flex items-center gap-2 mb-4">
              <Sparkles className="w-6 h-6 text-primary animate-pulse" />
              <span className="text-sm font-semibold text-primary uppercase tracking-wider">
                Pricing Plans
              </span>
            </div>

            <h1 className="text-5xl font-bold mb-4">
              <span className="text-gradient-primary">Choose Your Plan</span>
            </h1>

            <p className="text-xl text-muted-foreground mb-8">
              Unlock your full sales potential with AI-powered practice
            </p>

            {/* Interval Toggle */}
            <div className="inline-flex items-center bg-surface rounded-full p-1 shadow-soft border border-border">
              <button
                onClick={() => setInterval('month')}
                className={`px-6 py-2 rounded-full font-semibold transition-all ${
                  interval === 'month'
                    ? 'bg-gradient-primary text-white shadow-glow'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Monthly
              </button>
              <button
                onClick={() => setInterval('year')}
                className={`px-6 py-2 rounded-full font-semibold transition-all flex items-center gap-2 ${
                  interval === 'year'
                    ? 'bg-gradient-primary text-white shadow-glow'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Annual
                <Badge className="bg-gradient-success text-white text-xs border-0">
                  Save 20%
                </Badge>
              </button>
            </div>
          </div>

          {/* Pricing Cards */}
          <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
            {(Object.keys(STRIPE_PLANS) as PlanType[]).map((planType) => {
              const plan = STRIPE_PLANS[planType];
              const Icon = getPlanIcon(planType);
              const price = interval === 'year' && 'annualPrice' in plan ? plan.annualPrice : plan.price;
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
                  className={`relative border-2 transition-all duration-300 hover:shadow-elevated ${
                    isCurrent
                      ? 'border-primary shadow-glow scale-105'
                      : isPopular
                      ? 'border-primary/50'
                      : 'border-border hover:border-border-strong'
                  } ${isPopular ? 'md:-mt-4 md:mb-4' : ''}`}
                >
                  {isPopular && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-10">
                      <Badge className="bg-gradient-warm text-white px-4 py-1 shadow-glow-streak border-0">
                        Most Popular
                      </Badge>
                    </div>
                  )}

                  <CardContent className="p-8">
                    {/* Icon */}
                    <div
                      className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${getPlanGradient(
                        planType
                      )} flex items-center justify-center mb-6 shadow-soft`}
                    >
                      <Icon className="w-8 h-8 text-white" />
                    </div>

                    {/* Plan Name */}
                    <h3 className="text-2xl font-bold text-foreground mb-2">{plan.name}</h3>

                    {/* Price */}
                    <div className="mb-6">
                      {planType === 'FREE' ? (
                        <div className="text-4xl font-bold text-gradient-primary">Free</div>
                      ) : (
                        <>
                          <div className="text-4xl font-bold text-foreground">
                            ${pricePerMonth}
                            <span className="text-lg text-muted-foreground">/mo</span>
                          </div>
                          {'annualPrice' in plan && plan.annualPrice && interval === 'year' && (
                            <p className="text-sm text-muted-foreground mt-1">
                              ${price} billed annually
                            </p>
                          )}
                        </>
                      )}
                    </div>

                    {/* Features */}
                    <ul className="space-y-3 mb-8">
                      {plan.features.map((feature, index) => (
                        <li key={index} className="flex items-start gap-3">
                          <div className="w-5 h-5 rounded-full bg-gradient-success flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Check className="w-3 h-3 text-white" />
                          </div>
                          <span className="text-sm text-foreground">{feature}</span>
                        </li>
                      ))}
                    </ul>

                    {/* CTA Button */}
                    <Button
                      onClick={() => handleSubscribe(planType)}
                      disabled={isDisabled}
                      className={`w-full py-6 font-bold text-lg rounded-xl transition-all ${
                        isCurrent
                          ? 'bg-muted text-muted-foreground cursor-not-allowed'
                          : isPremium
                          ? 'btn-gamified'
                          : 'bg-gradient-to-r from-foreground to-foreground/80 hover:shadow-soft text-background'
                      }`}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin mr-2" />
                          Processing...
                        </>
                      ) : isCurrent ? (
                        'Current Plan'
                      ) : planType === 'FREE' ? (
                        'Get Started'
                      ) : (
                        'Upgrade Now'
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Footer Info */}
          <div className="max-w-4xl mx-auto mt-16 text-center space-y-2">
            <p className="text-muted-foreground">
              All plans include a 14-day free trial. Cancel anytime.
            </p>
            <p className="text-muted-foreground">
              Questions? Contact us at{' '}
              <a href="mailto:support@salesnest.com" className="text-primary hover:underline">
                support@salesnest.com
              </a>
            </p>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}