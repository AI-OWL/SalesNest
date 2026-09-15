'use client';

import { BillingWorkspace } from '@/features/billing/BillingWorkspace';

/** Shared billing UI for `/pricing`, `/billing`, and Settings → Billing. */
export function PricingPlansContent() {
  return <BillingWorkspace />;
}
