'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ANNUAL_DISCOUNT_PCT, MIN_SEATS } from '@/config/stripe-config';
import { cn } from '@/lib/utils';
import type { BillingInterval, BillingPlan } from '@/features/billing/api';

const PLAN_TAGLINES: Record<string, string> = {
  starter: 'Core practice, Hatch, and Company Information for a single rooftop.',
  growth: 'More voice minutes and call capture — the plan most teams choose.',
  pro: 'Highest included usage for teams practicing and reviewing calls daily.',
  enterprise: 'Custom limits, security, and rollout support for large groups.',
};

const ADJUST_PLAN_BACKDROP_CLASS =
  'absolute inset-0 bg-black/45 backdrop-blur-md [backdrop-filter:blur(12px)] [-webkit-backdrop-filter:blur(12px)]';

type AdjustPlanDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plans: BillingPlan[];
  currentPlanId: string;
  accessAllowed: boolean;
  canCheckout: boolean;
  interval: BillingInterval;
  onIntervalChange: (interval: BillingInterval) => void;
  seats: number;
  onSeatsChange: (seats: number) => void;
  seatUsed: number;
  loadingPlan: string | null;
  onChoosePlan: (planId: string, contactSales: boolean) => void;
};

export function AdjustPlanDialog({
  open,
  onOpenChange,
  plans,
  currentPlanId,
  accessAllowed,
  canCheckout,
  interval,
  onIntervalChange,
  seats,
  onSeatsChange,
  seatUsed,
  loadingPlan,
  onChoosePlan,
}: AdjustPlanDialogProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onOpenChange]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto p-4 pt-8 sm:p-6 sm:pt-10"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adjust-plan-title"
    >
      <button
        type="button"
        className={ADJUST_PLAN_BACKDROP_CLASS}
        aria-label="Close adjust plan"
        onClick={() => onOpenChange(false)}
      />
      <div
        className="relative z-10 w-full max-w-[min(1120px,100%)] max-h-[min(92vh,calc(100%-2rem))] overflow-y-auto rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 text-[color:var(--t1)] shadow-2xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-2 right-2 rounded-xl"
          onClick={() => onOpenChange(false)}
        >
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </Button>

        <header className="flex flex-col items-center gap-3 pt-2 text-center">
          <h2 id="adjust-plan-title" className="text-xl font-semibold tracking-tight">
            Adjust your plan
          </h2>
          <div className="inline-flex rounded-full border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => onIntervalChange('month')}
              className={cn(
                'rounded-full px-5 py-1.5 text-sm font-medium transition-colors',
                interval === 'month' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => onIntervalChange('year')}
              className={cn(
                'rounded-full px-5 py-1.5 text-sm font-medium transition-colors',
                interval === 'year' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
              )}
            >
              Annual
            </button>
          </div>
          <p className="text-xs font-medium text-[color:var(--blue)]">
            Save {ANNUAL_DISCOUNT_PCT}% when billed annually
          </p>
        </header>

        <div className="mx-auto mb-4 mt-4 flex max-w-xs flex-col gap-1.5">
          <Label htmlFor="adjust-plan-seats" className="text-xs text-muted-foreground">
            Seats (minimum {MIN_SEATS})
          </Label>
          <Input
            id="adjust-plan-seats"
            type="number"
            min={MIN_SEATS}
            value={seats}
            className="rounded-xl"
            onChange={(e) => onSeatsChange(Math.max(MIN_SEATS, Number(e.target.value) || MIN_SEATS))}
          />
          <p className="text-xs text-muted-foreground">{seatUsed} seats in use today</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = currentPlanId === plan.id && accessAllowed;
            const price = interval === 'year' ? plan.annual_effective_month : plan.price_per_seat_month;
            const billed = interval === 'year' ? plan.annual_per_seat : plan.price_per_seat_month;
            const highlight = plan.id === 'growth' && !isCurrent;

            return (
              <div
                key={plan.id}
                className={cn(
                  'flex flex-col rounded-2xl border border-border bg-card/50 p-4',
                  isCurrent && 'ring-1 ring-primary',
                  highlight && 'border-primary/35',
                )}
              >
                <div className="mb-2 flex min-h-[1.25rem] items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{plan.name}</p>
                  {isCurrent ? (
                    <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
                      Current
                    </Badge>
                  ) : plan.id === 'growth' ? (
                    <Badge className="text-[10px] uppercase tracking-wide">Popular</Badge>
                  ) : null}
                </div>
                {plan.contact_sales ? (
                  <p className="text-2xl font-bold tracking-tight">Custom</p>
                ) : (
                  <>
                    <p className="text-2xl font-bold tracking-tight">
                      ${price}
                      <span className="text-sm font-normal text-muted-foreground"> /rep/mo</span>
                    </p>
                    {interval === 'year' && (
                      <p className="mt-0.5 text-xs text-muted-foreground">${billed} billed yearly per seat</p>
                    )}
                  </>
                )}
                <p className="mt-2 min-h-[2.5rem] text-xs leading-relaxed text-muted-foreground">
                  {PLAN_TAGLINES[plan.id] ?? ''}
                </p>
                <ul className="mt-3 flex-1 space-y-2 border-t border-border pt-3">
                  {plan.features.slice(0, 5).map((feature) => (
                    <li key={feature} className="flex gap-2 text-xs leading-snug text-muted-foreground">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  className="mt-4 w-full rounded-xl"
                  variant={isCurrent ? 'outline' : 'default'}
                  disabled={!canCheckout || isCurrent || loadingPlan === plan.id}
                  onClick={() => onChoosePlan(plan.id, plan.contact_sales)}
                >
                  {loadingPlan === plan.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {isCurrent ? 'Your current plan' : plan.contact_sales ? 'Contact sales' : 'Choose plan'}
                </Button>
                {!plan.contact_sales && !plan.stripe_price_ready && (
                  <p className="mt-2 text-center text-[10px] text-muted-foreground">Stripe price pending</p>
                )}
              </div>
            );
          })}
        </div>

        <p className="pt-4 text-center text-xs text-muted-foreground">
          Need a multi-rooftop rollout?{' '}
          <a href="mailto:info@salesnest.org?subject=SalesNest%20Enterprise" className="underline underline-offset-2">
            Talk to us about Enterprise
          </a>
        </p>
      </div>
    </div>,
    document.body,
  );
}
