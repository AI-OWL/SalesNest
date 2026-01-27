// lib/stripe/client.ts
// Client-side Stripe utilities - SAFE for module level

/**
 * Client-side Stripe utilities for checkout and billing portal.
 * Uses API routes under the hood, so no secret keys exposed.
 */

export interface CreateCheckoutParams {
  planType: 'FREE' | 'PRO' | 'ENTERPRISE';
  interval: 'month' | 'year';
  userId: string;
}

export interface CreatePortalParams {
  userId: string;
}

/**
 * Create a Stripe checkout session and redirect to checkout
 * @param params - Checkout parameters
 * @returns Promise that resolves when redirecting to Stripe
 */
export async function createCheckoutSession(params: CreateCheckoutParams): Promise<void> {
  const response = await fetch('/api/stripe/create-checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      planType: params.planType,
      interval: params.interval,
      userId: params.userId,
    }),
  });

  const data = await response.json();

  if (data.error) {
    throw new Error(data.error);
  }

  if (data.url) {
    // Redirect to Stripe checkout
    window.location.href = data.url;
  } else {
    throw new Error('No checkout URL returned');
  }
}

/**
 * Create a Stripe billing portal session and redirect to portal
 * @param params - Portal parameters
 * @returns Promise that resolves when redirecting to portal
 */
export async function createBillingPortalSession(params: CreatePortalParams): Promise<void> {
  const response = await fetch('/api/stripe/portal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: params.userId,
    }),
  });

  const data = await response.json();

  if (data.error) {
    throw new Error(data.error);
  }

  if (data.url) {
    // Redirect to Stripe billing portal
    window.location.href = data.url;
  } else {
    throw new Error('No portal URL returned');
  }
}

/**
 * Check if Stripe is configured (placeholder check)
 * Returns true if we can attempt checkout
 * @returns boolean indicating if Stripe can be used
 */
export function isStripeConfigured(): boolean {
  // This just checks if the app URL is set
  // Actual Stripe validation happens server-side
  return !!process.env.NEXT_PUBLIC_APP_URL;
}