'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Check, CreditCard, Loader2, ReceiptText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';
import { cn } from '@/lib/utils';
import { MIN_SEATS, SALESNEST_PLANS } from '@/config/stripe-config';
import { AgentStreamPanel } from '@/features/billing/AgentStreamPanel';
import {
  fetchBillingInvoice,
  fetchBillingSubscription,
  formatCents,
  startBillingCheckout,
  startBillingPortal,
  type BillingInterval,
  type BillingMode,
  type BillingPlan,
  type BillingSubscription,
} from '@/features/billing/api';

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function BillingWorkspace() {
  const query = useQuery({
    queryKey: ['billing-subscription'],
    queryFn: async () => {
      const res = await fetchBillingSubscription();
      if (res.error || !res.data) throw new Error(res.error || 'Could not load billing');
      return res.data;
    },
    staleTime: 30_000,
  });

  const initialLoading = query.isLoading && !query.data;
  useAppTopLoader(initialLoading);

  if (initialLoading) {
    return null;
  }

  if (query.error || !query.data) {
    return (
      <div className="rounded-xl border border-border bg-background p-6 text-sm text-muted-foreground">
        {query.error instanceof Error ? query.error.message : 'Could not load billing.'}
      </div>
    );
  }

  return <BillingLoaded data={query.data} onRefresh={() => query.refetch()} />;
}

function BillingLoaded({
  data,
  onRefresh,
}: {
  data: BillingSubscription;
  onRefresh: () => void;
}) {
  const isOwner = data.payer_role === 'owner';
  const [interval, setInterval] = useState<BillingInterval>(data.interval === 'year' ? 'year' : 'month');
  const [seats, setSeats] = useState(Math.max(MIN_SEATS, data.seat_used || data.seat_quantity || MIN_SEATS));
  const [mode, setMode] = useState<BillingMode>(isOwner ? 'portfolio' : 'dealership');
  const [selected, setSelected] = useState<string[]>(
    data.locations.filter((loc) => loc.covered).map((loc) => loc.id),
  );
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invoiceHtml, setInvoiceHtml] = useState<string | null>(null);

  const plans = data.plans.length
    ? data.plans
    : (Object.values(SALESNEST_PLANS) as unknown as BillingPlan[]);

  const coveredIds = useMemo(() => new Set(selected), [selected]);

  async function checkout(planId: string, contactSales: boolean) {
    if (contactSales) {
      window.location.href = 'mailto:info@salesnest.org?subject=SalesNest%20Enterprise';
      return;
    }
    setError(null);
    setLoadingPlan(planId);
    try {
      const res = await startBillingCheckout({
        plan_type: planId,
        interval,
        seat_quantity: Math.max(MIN_SEATS, seats),
        billing_mode: isOwner ? mode : 'dealership',
        location_ids: isOwner && mode === 'portfolio' ? Array.from(coveredIds) : undefined,
        success_path: '/billing/success',
        cancel_path: '/billing',
      });
      if (res.error || !res.data?.url) {
        throw new Error(res.error || 'Checkout did not return a URL');
      }
      window.location.href = res.data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
      setLoadingPlan(null);
    }
  }

  async function openPortal() {
    setError(null);
    setPortalLoading(true);
    try {
      const res = await startBillingPortal();
      if (res.error || !res.data?.url) throw new Error(res.error || 'Portal unavailable');
      window.location.href = res.data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open billing portal');
      setPortalLoading(false);
    }
  }

  async function openInvoice(id: string) {
    const res = await fetchBillingInvoice(id);
    if (res.data?.html) setInvoiceHtml(res.data.html);
    else if (res.data?.hosted_invoice_url) window.open(res.data.hosted_invoice_url, '_blank');
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
            Billing
          </p>
          <h1 className="text-sn-xl font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
            Billing
          </h1>
          <p className="mt-2 text-sn-sm leading-snug text-[color:var(--t2)]">
            {isOwner
              ? 'Pay once for the branches you select, or leave a rooftop to its own admin.'
              : `Subscription for ${data.organization_name}. Your owner can also cover this location from the group bill.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onRefresh}>
            Refresh
          </Button>
          <Button variant="outline" onClick={openPortal} disabled={portalLoading || !data.billing_account_id}>
            {portalLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
            Manage payment method
          </Button>
        </div>
      </div>

      {data.inherited && (
        <div className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
          Covered by {data.inherited_from_name || 'your owner'} on the {data.plan_label} plan.
          {data.checkout_blocked_reason ? ` ${data.checkout_blocked_reason}` : ''}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            Current subscription
            <Badge variant={data.access_allowed ? 'default' : 'secondary'}>{data.status}</Badge>
          </CardTitle>
          <CardDescription>
            {data.plan_label} · {data.seat_used} of {data.seat_quantity} seats used
            {data.monthly_cost != null ? ` · about $${data.monthly_cost.toLocaleString()}/mo` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <Meter label="Voice minutes" meter={data.voice} />
          <Meter label="Call capture" meter={data.call_capture} />
          <Meter label="Hatch courses" meter={data.courses} />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="seat-count">Seats to buy (minimum {MIN_SEATS})</Label>
          <Input
            id="seat-count"
            type="number"
            min={MIN_SEATS}
            value={seats}
            onChange={(e) => setSeats(Math.max(MIN_SEATS, Number(e.target.value) || MIN_SEATS))}
          />
          <p className="text-xs text-muted-foreground">Price is per rep. You currently use {data.seat_used} seats.</p>
        </div>
        <div className="space-y-2">
          <Label>Billing period</Label>
          <div className="inline-flex rounded-full border border-border bg-muted/50 p-1">
            <button
              type="button"
              onClick={() => setInterval('month')}
              className={cn(
                'rounded-full px-4 py-2 text-sm font-semibold',
                interval === 'month' ? 'bg-background shadow-sm' : 'text-muted-foreground',
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval('year')}
              className={cn(
                'rounded-full px-4 py-2 text-sm font-semibold',
                interval === 'year' ? 'bg-background shadow-sm' : 'text-muted-foreground',
              )}
            >
              Annual
              <Badge variant="secondary" className="ml-2 text-sn-xs">
                −10%
              </Badge>
            </button>
          </div>
        </div>
      </div>

      {isOwner && data.locations.length > 0 && (
        <div className="space-y-3 rounded-xl border border-border p-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === 'portfolio' ? 'default' : 'outline'}
              onClick={() => setMode('portfolio')}
            >
              Pay for selected branches
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'dealership' ? 'default' : 'outline'}
              onClick={() => setMode('dealership')}
            >
              Pay for current rooftop only
            </Button>
          </div>
          {mode === 'portfolio' && (
            <ul className="grid gap-2 sm:grid-cols-2">
              {data.locations.map((loc) => {
                const checked = coveredIds.has(loc.id);
                return (
                  <li key={loc.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setSelected((prev) =>
                            prev.includes(loc.id) ? prev.filter((id) => id !== loc.id) : [...prev, loc.id],
                          );
                        }}
                      />
                      <span>{loc.name}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const isCurrent = data.plan_type === plan.id && data.access_allowed;
          const price = interval === 'year' ? plan.annual_effective_month : plan.price_per_seat_month;
          const billed = interval === 'year' ? plan.annual_per_seat : plan.price_per_seat_month;
          return (
            <Card
              key={plan.id}
              className={cn(
                'flex flex-col border-border shadow-soft',
                isCurrent && 'ring-2 ring-primary',
                plan.id === 'growth' && !isCurrent && 'border-primary/40',
              )}
            >
              <CardHeader className="pt-6">
                {plan.id === 'growth' && (
                  <Badge className="mb-2 w-fit">Most used</Badge>
                )}
                <CardTitle>{plan.name}</CardTitle>
                {plan.contact_sales ? (
                  <p className="text-2xl font-bold">Custom</p>
                ) : (
                  <>
                    <p className="text-3xl font-bold">
                      ${price}
                      <span className="text-base font-normal text-muted-foreground">/rep/mo</span>
                    </p>
                    {interval === 'year' && (
                      <CardDescription>${billed} billed once per year, per seat</CardDescription>
                    )}
                  </>
                )}
              </CardHeader>
              <CardContent className="flex flex-1 flex-col">
                <ul className="mb-6 flex-1 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  disabled={!data.can_checkout || isCurrent || loadingPlan === plan.id}
                  onClick={() => checkout(plan.id, plan.contact_sales)}
                >
                  {loadingPlan === plan.id ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  {isCurrent ? 'Current plan' : plan.contact_sales ? 'Contact sales' : 'Continue to payment'}
                </Button>
                {!plan.contact_sales && !plan.stripe_price_ready && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Stripe Price ID not set yet — checkout will explain if you try.
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ReceiptText className="h-4 w-4" />
          <h2 className="text-lg font-semibold">Invoices</h2>
        </div>
        {data.invoices.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Invoices appear here after Stripe confirms a payment. A copy is also emailed to the billing contact.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="sn-table-05 w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Invoice</th>
                  <th className="px-3 py-2 font-medium">Issued</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Total</th>
                  <th className="px-3 py-2 font-medium"> </th>
                </tr>
              </thead>
              <tbody>
                {data.invoices.map((inv) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="px-3 py-2 font-medium">{inv.invoice_number}</td>
                    <td className="px-3 py-2">{formatDate(inv.issued_at)}</td>
                    <td className="px-3 py-2 uppercase">{inv.status}</td>
                    <td className="px-3 py-2">{formatCents(inv.total_cents, inv.currency)}</td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant="outline" onClick={() => openInvoice(inv.id)}>
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {invoiceHtml && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="font-semibold">SalesNest invoice</p>
              <Button variant="ghost" size="sm" onClick={() => setInvoiceHtml(null)}>
                Close
              </Button>
            </div>
            <iframe title="Invoice" className="min-h-[70vh] w-full bg-white" srcDoc={invoiceHtml} />
          </div>
        </div>
      )}

      <AgentStreamPanel accessAllowed={data.access_allowed} />

      <p className="text-xs text-muted-foreground">
        Access is turned on after Stripe confirms payment — not when you return from Checkout.
        Questions:{' '}
        <Link href="mailto:billing@salesnest.org" className="text-primary hover:underline">
          billing@salesnest.org
        </Link>
      </p>
    </div>
  );
}

function Meter({
  label,
  meter,
}: {
  label: string;
  meter: BillingSubscription['voice'];
}) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">
        {meter.used}
        {meter.included != null ? ` / ${meter.included}` : ''}
        <span className="ml-1 text-sm font-normal text-muted-foreground">{meter.unit}</span>
      </p>
    </div>
  );
}
