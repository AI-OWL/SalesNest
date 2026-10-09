'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, CreditCard, ExternalLink, Loader2, ReceiptText } from 'lucide-react';
import { AdjustPlanDialog } from '@/features/billing/AdjustPlanDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';
import { cn } from '@/lib/utils';
import { ANNUAL_DISCOUNT_PCT, MIN_SEATS, SALESNEST_PLANS } from '@/config/stripe-config';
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

function formatPeriodRange(start: string | null, end: string | null): string {
  if (!start || !end) return 'Current billing cycle';
  return `${formatDate(start)} – ${formatDate(end)}`;
}

function usagePercent(used: number, included: number | null): string {
  if (included == null || included <= 0) return '—';
  return `${Math.min(100, Math.round((used / included) * 100))}%`;
}

function statusLabel(status: string): string {
  return status.replace(/_/g, ' ');
}

const panelClassName = 'rounded-xl border border-border bg-card/40';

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
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [usageCycle, setUsageCycle] = useState('current');

  const plans = data.plans.length
    ? data.plans
    : (Object.values(SALESNEST_PLANS) as unknown as BillingPlan[]);

  const coveredIds = useMemo(() => new Set(selected), [selected]);

  const currentPlan = plans.find((p) => p.id === data.plan_type);
  const displayPerSeat =
    data.interval === 'year'
      ? currentPlan?.annual_effective_month ?? data.monthly_cost
      : currentPlan?.price_per_seat_month ?? data.monthly_cost;

  const usageRows = [
    { name: 'Voice minutes', meter: data.voice },
    { name: 'Call capture reviews', meter: data.call_capture },
    { name: 'Hatch courses', meter: data.courses },
  ];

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
    <>
    <div
      className={cn(
        'mx-auto max-w-4xl space-y-6 pb-8 transition-[filter,opacity] duration-200',
        adjustOpen && 'pointer-events-none blur-[10px] brightness-[0.88] saturate-90',
      )}
      aria-hidden={adjustOpen}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Billing &amp; invoices</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isOwner
              ? 'Manage your subscription, usage, and invoices for selected rooftops.'
              : `${data.organization_name} · ${data.inherited ? 'Covered by owner' : 'Dealership billing'}`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onRefresh} className="shrink-0">
          Refresh
        </Button>
      </div>

      {data.interval !== 'year' ? (
        <button
          type="button"
          onClick={() => {
            setInterval('year');
            setAdjustOpen(true);
          }}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#4f8ef7]/35 bg-[#4f8ef7]/10 px-4 py-3.5 text-left text-sm shadow-sm transition-colors hover:bg-[#4f8ef7]/15 dark:border-[color:var(--bb)] dark:bg-[color:var(--bt)] dark:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--bt))]"
        >
          <span className="font-medium text-[#2563eb] dark:text-[color:var(--blue)]">
            Switch to annual billing and save {ANNUAL_DISCOUNT_PCT}%
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#2563eb] dark:text-[color:var(--blue)]">
            Adjust plan <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </button>
      ) : (
        <div
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#4f8ef7]/35 bg-[#4f8ef7]/10 px-4 py-3.5 text-sm shadow-sm dark:border-[color:var(--bb)] dark:bg-[color:var(--bt)]"
          role="status"
        >
          <span className="font-medium text-[#2563eb] dark:text-[color:var(--blue)]">
            Annual billing is active — you&apos;re saving {ANNUAL_DISCOUNT_PCT}% vs monthly.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 border-[color:var(--bb)] bg-background/80 text-[color:var(--blue)] hover:bg-background"
            onClick={() => setAdjustOpen(true)}
          >
            View plans
          </Button>
        </div>
      )}

      {data.inherited && (
        <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Covered by {data.inherited_from_name || 'your owner'} on the {data.plan_label} plan.
          {data.checkout_blocked_reason ? ` ${data.checkout_blocked_reason}` : ''}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <section className={cn(panelClassName, 'p-5')}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{data.plan_label}</h2>
              <Badge variant={data.access_allowed ? 'default' : 'secondary'} className="capitalize">
                {statusLabel(data.status)}
              </Badge>
            </div>
            {displayPerSeat != null && !currentPlan?.contact_sales && (
              <p className="text-sm text-muted-foreground">
                <span className="text-2xl font-semibold tabular-nums text-foreground">${displayPerSeat}</span>
                <span className="text-muted-foreground"> /rep/mo</span>
                {data.interval === 'year' ? ' · billed annually' : ''}
              </p>
            )}
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
              {data.seat_used} of {data.seat_quantity} seats in use
              {data.monthly_cost != null ? ` · about $${data.monthly_cost.toLocaleString()}/mo estimated` : ''}.
              {data.current_period_end
                ? ` Your subscription renews on ${formatDate(data.current_period_end)}.`
                : ' Payment activates access after Stripe confirms checkout.'}
            </p>
          </div>
          <Button
            variant="outline"
            className="shrink-0"
            onClick={() => setAdjustOpen(true)}
            disabled={!data.can_checkout && !data.access_allowed}
          >
            Adjust plan
          </Button>
        </div>
      </section>

      <section className={cn(panelClassName, 'flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between')}>
        <div>
          <h2 className="text-sm font-semibold text-foreground">Payment</h2>
          <p className="text-sm text-muted-foreground">Update card and billing details in Stripe.</p>
          {data.billed_email ? (
            <p className="mt-1 text-xs text-muted-foreground">Billing contact: {data.billed_email}</p>
          ) : null}
        </div>
        <Button variant="outline" onClick={openPortal} disabled={portalLoading || !data.billing_account_id}>
          {portalLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
          Manage in Stripe
        </Button>
      </section>

      {isOwner && data.locations.length > 0 && (
        <section className={cn(panelClassName, 'space-y-4 p-5')}>
          <div>
            <h2 className="text-sm font-semibold">Billing scope</h2>
            <p className="text-sm text-muted-foreground">Choose what this subscription covers before checkout.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Who you pay for</Label>
              <Select value={mode} onValueChange={(v) => setMode(v as BillingMode)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="portfolio">Selected branches (portfolio)</SelectItem>
                  <SelectItem value="dealership">Current rooftop only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {mode === 'portfolio' && (
            <div className="overflow-hidden rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-12">Bill</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead className="hidden sm:table-cell">Type</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.locations.map((loc) => (
                    <TableRow key={loc.id}>
                      <TableCell>
                        <input
                          type="checkbox"
                          className="size-4 rounded border-border"
                          checked={coveredIds.has(loc.id)}
                          onChange={() => {
                            setSelected((prev) =>
                              prev.includes(loc.id) ? prev.filter((id) => id !== loc.id) : [...prev, loc.id],
                            );
                          }}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{loc.name}</TableCell>
                      <TableCell className="hidden capitalize text-muted-foreground sm:table-cell">{loc.kind}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      )}

      <section className={cn(panelClassName, 'overflow-hidden')}>
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">Included usage</h2>
            <p className="text-xs text-muted-foreground">
              {formatPeriodRange(data.current_period_start, data.current_period_end)}
            </p>
          </div>
          <Select value={usageCycle} onValueChange={setUsageCycle}>
            <SelectTrigger className="w-full sm:w-[220px]" size="sm">
              <SelectValue placeholder="Billing cycle" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="current">
                Cycle ending {formatDate(data.current_period_end)}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Item</TableHead>
              <TableHead className="text-right">Used</TableHead>
              <TableHead className="text-right">Included</TableHead>
              <TableHead className="text-right">Usage</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {usageRows.map((row) => (
              <TableRow key={row.name}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.meter.used} {row.meter.unit}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {row.meter.included != null ? `${row.meter.included} ${row.meter.unit}` : 'Unlimited'}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {usagePercent(row.meter.used, row.meter.included)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className={cn(panelClassName, 'overflow-hidden')}>
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <ReceiptText className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">Invoices</h2>
        </div>
        {data.invoices.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            Invoices appear here after Stripe confirms payment. A copy is emailed to the billing contact.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Invoice</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="w-[100px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.invoices.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-medium">{inv.invoice_number}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(inv.issued_at)}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize font-normal">
                      {statusLabel(inv.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatCents(inv.total_cents, inv.currency)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="ghost" className="h-8 gap-1" onClick={() => openInvoice(inv.id)}>
                      View <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
        Access turns on after Stripe confirms payment — not when you return from Checkout. Questions:{' '}
        <Link href="mailto:billing@salesnest.org" className="text-primary hover:underline">
          billing@salesnest.org
        </Link>
      </p>
    </div>

      <AdjustPlanDialog
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        plans={plans}
        currentPlanId={data.plan_type}
        accessAllowed={data.access_allowed}
        canCheckout={data.can_checkout}
        interval={interval}
        onIntervalChange={setInterval}
        seats={seats}
        onSeatsChange={setSeats}
        seatUsed={data.seat_used}
        loadingPlan={loadingPlan}
        onChoosePlan={(planId, contactSales) => void checkout(planId, contactSales)}
      />
    </>
  );
}
