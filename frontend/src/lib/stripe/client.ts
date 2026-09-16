import {
  startBillingCheckout,
  startBillingPortal,
  type BillingInterval,
} from '@/features/billing/api';
import { normalizePlanId } from '@/config/stripe-config';

export interface CreateCheckoutParams {
  planType: string;
  interval: BillingInterval;
  userId: string;
}

export interface CreatePortalParams {
  userId: string;
}

export async function createCheckoutSession(params: CreateCheckoutParams): Promise<void> {
  const plan = normalizePlanId(params.planType);
  if (plan === 'none') {
    window.location.href = '/training';
    return;
  }
  const res = await startBillingCheckout({
    plan_type: plan,
    interval: params.interval,
    seat_quantity: 3,
    billing_mode: 'dealership',
    success_path: '/billing/success',
    cancel_path: '/billing',
  });
  if (res.error || !res.data?.url) {
    throw new Error(res.error ?? 'Checkout failed. Please try again later.');
  }
  window.location.href = res.data.url;
}

export async function createBillingPortalSession(_params: CreatePortalParams): Promise<void> {
  const res = await startBillingPortal();
  if (res.error || !res.data?.url) {
    throw new Error(res.error ?? 'Billing portal is not available yet.');
  }
  window.location.href = res.data.url;
}

export function isStripeConfigured(): boolean {
  return true;
}
