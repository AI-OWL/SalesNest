'use client';

import { type ReactNode, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronRight,
  CreditCard,
  ExternalLink,
  Gift,
  Loader2,
  ReceiptText,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { AdjustPlanDialog } from '@/features/billing/AdjustPlanDialog';
import {
  BILLING_CARD_ACTION_CLASS,
  BILLING_CONTROL_ROUND,
  BILLING_LIST_PANEL_CLASS,
  BILLING_PANEL_HEADER_BAND_CLASS,
  BILLING_SELECT_TRIGGER_CLASS,
  BILLING_TABLE_HEAD_CLASS,
  BILLING_UPGRADE_CTA_CLASS,
  BILLING_UPGRADE_STRIP_CLASS,
  BILLING_UPGRADE_STRIP_TEXT_CLASS,
} from '@/features/billing/billingUi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  if (!value) return 'None';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'None';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatPeriodRange(start: string | null, end: string | null): string {
  if (!start || !end) return 'Current billing cycle';
  return `${formatDate(start)} to ${formatDate(end)}`;
}

function usagePercent(used: number, included: number | null): string {
  if (included == null || included <= 0) return 'None';
  return `${Math.min(100, Math.round((used / included) * 100))}%`;
}

function statusLabel(status: string): string {
  return status.replace(/_/g, ' ');
}

const USAGE_TABLE_GRID =
  'grid grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_4rem] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_7rem_7.5rem_4.5rem] sm:gap-x-4';

function BillingSectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">{title}</h2>
        {description ? (
          <p className="mt-0.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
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
      <div
        className={cn(
          BILLING_LIST_PANEL_CLASS,
          'border-destructive/30 bg-destructive/5 px-6 py-10 text-center text-sn-sm text-[color:var(--t2)]',
        )}
      >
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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('adjust') === 'seats') setAdjustOpen(true);
  }, []);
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

  const seatPct =
    data.seat_quantity > 0 ? Math.min(100, Math.round((data.seat_used / data.seat_quantity) * 100)) : 0;
  const renewLabel = formatDate(data.current_period_end);
  const intervalLabel = data.interval === 'year' ? 'Annual' : 'Monthly';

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
      <div className="space-y-6 pb-10 sm:space-y-7">
        <RepPageHeader
          roleLabel="Billing"
          pageTitle="Billing and invoices"
          subtitle={
            isOwner
              ? 'Subscription, included usage, and invoices for your rooftops.'
              : `${data.organization_name}. ${data.inherited ? 'Covered by owner.' : 'Dealership billing.'}`
          }
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className={cn(BILLING_CARD_ACTION_CLASS)}
            >
              <RefreshCw className="mr-2 h-3.5 w-3.5" aria-hidden />
              Refresh
            </Button>
          }
        />

        {data.interval !== 'year' ? (
          <button
            type="button"
            onClick={() => {
              setInterval('year');
              setAdjustOpen(true);
            }}
            className={cn(
              'group flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-left text-sm transition-colors',
              'hover:bg-[color:color-mix(in_oklab,var(--blue)_11%,var(--s1))] dark:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--bt))]',
              BILLING_UPGRADE_STRIP_CLASS,
            )}
          >
            <span className={cn('flex min-w-0 items-center gap-2.5', BILLING_UPGRADE_STRIP_TEXT_CLASS)}>
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[#2563eb] dark:border-[color:var(--bb)] dark:bg-[color:color-mix(in_oklab,var(--blue)_22%,var(--s2))] dark:text-[color:var(--blue)]"
                aria-hidden
              >
                <Gift className="size-4" />
              </span>
              <span className="text-pretty">
                Switch to annual billing and save {ANNUAL_DISCOUNT_PCT}%
              </span>
            </span>
            <span className={cn(BILLING_UPGRADE_CTA_CLASS, 'group-hover:border-[color:var(--bb)]')}>
              Upgrade now <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </span>
          </button>
        ) : (
          <div
            className={cn(
              'flex w-full flex-col gap-3 rounded-xl px-4 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between',
              BILLING_UPGRADE_STRIP_CLASS,
            )}
            role="status"
          >
            <span className={cn('flex items-center gap-2.5', BILLING_UPGRADE_STRIP_TEXT_CLASS)}>
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s2))] text-[color:var(--blue)]"
                aria-hidden
              >
                <Gift className="size-4" />
              </span>
              Annual billing is active — saving {ANNUAL_DISCOUNT_PCT}% vs monthly.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn(BILLING_UPGRADE_CTA_CLASS, 'h-8 px-3')}
              onClick={() => setAdjustOpen(true)}
            >
              View plans
            </Button>
          </div>
        )}

        {data.inherited ? (
          <div
            className="flex gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-4 py-3.5 text-sn-sm"
            role="status"
          >
            <Sparkles className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <p className="min-w-0 leading-relaxed text-[color:color-mix(in_oklab,var(--t1)_88%,var(--t2))]">
              Covered by <span className="font-medium text-[color:var(--t1)]">{data.inherited_from_name || 'your owner'}</span>{' '}
              on the {data.plan_label} plan.
              {data.checkout_blocked_reason ? ` ${data.checkout_blocked_reason}` : ''}
            </p>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sn-sm text-destructive">
            {error}
          </div>
        ) : null}

        <section className={BILLING_LIST_PANEL_CLASS}>
          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1 space-y-4">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <p className="text-sn-base font-semibold text-[color:var(--t1)]">
                  {data.plan_label}
                  {displayPerSeat != null && !currentPlan?.contact_sales ? (
                    <span className="font-semibold text-[color:var(--t1)]">
                      {' '}
                      ${displayPerSeat}
                      <span className="text-sn-sm font-normal text-[color:var(--t2)]">/rep/mo</span>
                    </span>
                  ) : null}
                </p>
                <Badge
                  variant="outline"
                  className="capitalize border-[color:var(--line2)] font-normal text-[color:var(--t2)]"
                >
                  {statusLabel(data.status)}
                </Badge>
              </div>

              <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                {intervalLabel} plan.
                {data.interval === 'year' ? ' Billed annually.' : ''}
              </p>

              <p className="text-sn-sm text-[color:var(--t2)]">
                Renews <span className="font-medium text-[color:var(--t1)]">{renewLabel}</span>
                {data.current_period_start && data.current_period_end ? (
                  <>
                    <span className="mx-2 text-[color:var(--t3)]">·</span>
                    {formatPeriodRange(data.current_period_start, data.current_period_end)}
                  </>
                ) : null}
              </p>

              <div className="max-w-md">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-sn-xs">
                  <span className="font-medium text-[color:var(--t2)]">
                    <Users className="mr-1 inline size-3.5 align-text-bottom" aria-hidden />
                    Seats in use
                  </span>
                  <span className="tabular-nums font-semibold text-[color:var(--t1)]">
                    {data.seat_used} of {data.seat_quantity}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s2)] ring-1 ring-[color:var(--line2)]/80">
                  <div
                    className={cn(
                      'h-full rounded-full transition-[width]',
                      seatPct >= 95 ? 'bg-amber-500' : 'bg-[color:var(--blue)]',
                    )}
                    style={{ width: `${Math.max(seatPct > 0 ? 6 : 0, seatPct)}%` }}
                  />
                </div>
              </div>

              <p className="max-w-xl text-sn-sm leading-relaxed text-[color:var(--t2)]">
                {data.monthly_cost != null ? (
                  <>
                    Estimated{' '}
                    <span className="font-medium text-[color:var(--t1)]">${data.monthly_cost.toLocaleString()} per month</span>{' '}
                    for this workspace.
                  </>
                ) : (
                  'Payment activates access after Stripe confirms checkout.'
                )}
              </p>
            </div>

            <Button
              variant="outline"
              size="sm"
              className={cn('w-full lg:w-auto', BILLING_CARD_ACTION_CLASS)}
              onClick={() => setAdjustOpen(true)}
              disabled={!data.can_checkout && !data.access_allowed}
            >
              Adjust plan
            </Button>
          </div>
        </section>

        <section className={cn(BILLING_LIST_PANEL_CLASS, 'flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6')}>
          <div className="min-w-0">
            <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Payment</h2>
            <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">Update your payment details in Stripe.</p>
            {data.billed_email ? (
              <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
                Billing contact: <span className="text-[color:var(--t1)]">{data.billed_email}</span>
              </p>
            ) : null}
          </div>
          <Button
            variant="outline"
            size="sm"
            className={cn('w-full sm:w-auto', BILLING_CARD_ACTION_CLASS)}
            onClick={openPortal}
            disabled={portalLoading || !data.billing_account_id}
          >
            {portalLoading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <CreditCard className="mr-2 h-4 w-4" />
            )}
            Manage in Stripe
          </Button>
        </section>

        {isOwner && data.locations.length > 0 ? (
          <section className={cn(BILLING_LIST_PANEL_CLASS, 'space-y-4 p-5 sm:p-6')}>
            <BillingSectionHeader
              title="Billing scope"
              description="Choose which rooftops this subscription covers before checkout."
            />
            <div className="max-w-sm space-y-2">
              <Label>Who you pay for</Label>
              <Select value={mode} onValueChange={(v) => setMode(v as BillingMode)}>
                <SelectTrigger className={cn('w-full', BILLING_SELECT_TRIGGER_CLASS)}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="portfolio">Selected branches (portfolio)</SelectItem>
                  <SelectItem value="dealership">Current rooftop only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {mode === 'portfolio' ? (
              <Table containerClassName="rounded-[10px] border border-[color:var(--line2)]">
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
                      <TableCell className="hidden capitalize text-[color:var(--t2)] sm:table-cell">{loc.kind}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
          </section>
        ) : null}

        <section className={BILLING_LIST_PANEL_CLASS}>
          <div className={BILLING_PANEL_HEADER_BAND_CLASS}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Included usage</h2>
                <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                  {formatPeriodRange(data.current_period_start, data.current_period_end).replace(' to ', ' – ')}
                </p>
              </div>
              <Select value={usageCycle} onValueChange={setUsageCycle}>
                <SelectTrigger
                  className={cn('h-10 w-full sm:min-w-[220px] sm:w-auto', BILLING_SELECT_TRIGGER_CLASS)}
                  size="sm"
                >
                  <SelectValue placeholder="Billing cycle" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="current">Cycle ending {formatDate(data.current_period_end)}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="px-5 py-3 sm:px-6" role="table" aria-label="Included usage">
            <div
              role="row"
              className={cn(USAGE_TABLE_GRID, 'border-b border-[color:var(--line2)] pb-2.5', BILLING_TABLE_HEAD_CLASS)}
            >
              <div role="columnheader" className="text-left">Item</div>
              <div role="columnheader" className="text-right">Used</div>
              <div role="columnheader" className="text-right">Included</div>
              <div role="columnheader" className="text-right">Usage</div>
            </div>

            <div role="rowgroup" className="divide-y divide-[color:var(--line2)]">
              {usageRows.map((row) => {
                const pctLabel = usagePercent(row.meter.used, row.meter.included);
                return (
                  <div key={row.name} role="row" className={cn(USAGE_TABLE_GRID, 'py-3.5')}>
                    <div role="cell" className="min-w-0 pr-2 text-sn-sm font-medium text-[color:var(--t1)]">
                      {row.name}
                    </div>
                    <div role="cell" className="text-right text-sn-sm tabular-nums text-[color:var(--t1)]">
                      {row.meter.used}
                      <span className="ml-1 text-[color:var(--t2)]">{row.meter.unit}</span>
                    </div>
                    <div role="cell" className="text-right text-sn-sm tabular-nums text-[color:var(--t1)]">
                      {row.meter.included != null ? (
                        <>
                          {row.meter.included}
                          <span className="ml-1 text-[color:var(--t2)]">{row.meter.unit}</span>
                        </>
                      ) : (
                        <span className="text-[color:var(--t2)]">Unlimited</span>
                      )}
                    </div>
                    <div role="cell" className="text-right text-sn-sm tabular-nums text-[color:var(--t2)]">
                      {pctLabel}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className={BILLING_LIST_PANEL_CLASS}>
          <div className={BILLING_PANEL_HEADER_BAND_CLASS}>
            <BillingSectionHeader
              title="Invoices"
              description="PDF copies and payment history from Stripe."
              action={
                data.invoices.length > 0 ? (
                  <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                    {data.invoices.length} on file
                  </span>
                ) : undefined
              }
            />
          </div>
          {data.invoices.length === 0 ? (
            <div className="mx-5 mb-6 mt-2 rounded-[10px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-12 text-center sm:mx-6">
              <ReceiptText className="mx-auto size-8 text-[color:var(--t2)]/50" aria-hidden />
              <p className="mt-3 text-sn-sm font-medium text-[color:var(--t1)]">No invoices yet</p>
              <p className="mx-auto mt-1 max-w-sm text-sn-xs leading-relaxed text-[color:var(--t2)]">
                Invoices appear here after Stripe confirms payment. A copy is emailed to the billing contact.
              </p>
            </div>
          ) : (
            <Table className="table-fixed" containerClassName="border-0">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className={cn('w-[28%]', BILLING_TABLE_HEAD_CLASS)}>Invoice</TableHead>
                  <TableHead className={cn('w-[22%]', BILLING_TABLE_HEAD_CLASS)}>Issued</TableHead>
                  <TableHead className={cn('w-[22%]', BILLING_TABLE_HEAD_CLASS)}>Status</TableHead>
                  <TableHead className={cn('w-[16%] text-right', BILLING_TABLE_HEAD_CLASS)}>Total</TableHead>
                  <TableHead className="w-[12%]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-medium">{inv.invoice_number}</TableCell>
                    <TableCell className="text-[color:var(--t2)]">{formatDate(inv.issued_at)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize font-normal">
                        {statusLabel(inv.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatCents(inv.total_cents, inv.currency)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        className={cn('h-8 gap-1', BILLING_CONTROL_ROUND)}
                        onClick={() => void openInvoice(inv.id)}
                      >
                        View <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>

        {invoiceHtml ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
            <div className={cn(BILLING_LIST_PANEL_CLASS, 'flex max-h-[90vh] w-full max-w-3xl flex-col shadow-2xl')}>
              <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-4 py-3 sm:px-5">
                <p className="font-semibold tracking-[-0.01em] text-[color:var(--t1)]">SalesNest invoice</p>
                <Button variant="ghost" size="sm" onClick={() => setInvoiceHtml(null)}>
                  Close
                </Button>
              </div>
              <iframe title="Invoice" className="min-h-[70vh] w-full bg-white" srcDoc={invoiceHtml} />
            </div>
          </div>
        ) : null}

        <p className="text-center text-sn-sm leading-relaxed text-[color:var(--t2)] sm:text-left">
          Access turns on after Stripe confirms payment, not when you return from Checkout. Questions:{' '}
          <Link href="mailto:info@salesnest.org" className="font-medium text-[color:var(--blue)] hover:underline">
            info@salesnest.org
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
