'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { BILLING_LIST_PANEL_CLASS } from '@/features/billing/billingUi';
import { cn } from '@/lib/utils';

export default function BillingSuccessPage() {
  return (
    <HatchLearnDashboardShell innerClassName="items-center justify-center">
      <div className={cn(BILLING_LIST_PANEL_CLASS, 'mx-auto w-full max-w-lg px-8 py-14 text-center')}>
        <h1 className="sn-page-title text-[color:var(--t1)]">Checkout submitted</h1>
        <p className="mx-auto mt-3 max-w-md text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Stripe is confirming the payment. Your plan turns on when the webhook lands, not from this page.
          Invoices are emailed to the billing contact as soon as that happens.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/billing">Open billing</Link>
          </Button>
          <Button asChild variant="outline" className="border-[color:var(--line2)]">
            <Link href="/owner/cost-analysis">Cost analysis</Link>
          </Button>
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}
