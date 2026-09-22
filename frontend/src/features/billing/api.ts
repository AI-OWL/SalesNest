import { api } from '@/lib/api/authFetch';

export type BillingInterval = 'month' | 'year';
export type BillingMode = 'dealership' | 'portfolio';

export type BillingPlan = {
  id: string;
  name: string;
  price_per_seat_month: number;
  annual_per_seat: number;
  annual_effective_month: number;
  min_seats: number;
  voice_minutes_per_rep: number;
  call_capture_per_rep: number;
  hatch_courses_per_org: number | null;
  features: string[];
  contact_sales: boolean;
  stripe_price_ready: boolean;
};

export type BillingInvoice = {
  id: string;
  invoice_number: string;
  status: string;
  currency: string;
  subtotal_cents: number;
  tax_cents: number;
  total_cents: number;
  amount_paid_cents: number;
  amount_due_cents: number;
  period_start: string | null;
  period_end: string | null;
  issued_at: string;
  paid_at: string | null;
  hosted_invoice_url: string | null;
  invoice_pdf_url: string | null;
  seller: Record<string, string>;
  buyer: Record<string, unknown>;
  line_items: Array<{
    description: string;
    quantity: number;
    unit_amount_cents: number;
    amount_cents: number;
    kind: string;
  }>;
  notes: string | null;
  email_sent_at: string | null;
  html?: string | null;
};

export type BillingSubscription = {
  billing_account_id: string | null;
  organization_id: string;
  organization_name: string;
  billing_mode: BillingMode;
  payer_role: string;
  inherited: boolean;
  inherited_from_name: string | null;
  plan_type: string;
  plan_label: string;
  interval: string;
  status: string;
  access_allowed: boolean;
  seat_quantity: number;
  seat_used: number;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  billed_email: string | null;
  billed_name: string | null;
  stripe_configured: boolean;
  monthly_cost: number | null;
  locations: Array<{ id: string; name: string; kind: string; covered: boolean }>;
  can_checkout: boolean;
  checkout_blocked_reason: string | null;
  voice: { used: number; included: number | null; remaining: number | null; overage: number; unit: string };
  call_capture: { used: number; included: number | null; remaining: number | null; overage: number; unit: string };
  courses: { used: number; included: number | null; remaining: number | null; overage: number; unit: string };
  invoices: BillingInvoice[];
  plans: BillingPlan[];
};

export async function fetchBillingSubscription() {
  return api.get<BillingSubscription>('/api/billing/subscription');
}

export async function startBillingCheckout(body: {
  plan_type: string;
  interval: BillingInterval;
  seat_quantity: number;
  billing_mode: BillingMode;
  location_ids?: string[];
  success_path?: string;
  cancel_path?: string;
}) {
  return api.post<{ url: string; session_id: string }>('/api/billing/checkout', body);
}

export async function startBillingPortal() {
  return api.post<{ url: string }>('/api/billing/portal');
}

export async function fetchBillingInvoice(invoiceId: string) {
  return api.get<BillingInvoice>(`/api/billing/invoices/${invoiceId}`);
}

export function formatCents(cents: number, currency = 'usd'): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}
