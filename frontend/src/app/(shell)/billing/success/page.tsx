'use client';

import Link from 'next/link';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';

export default function BillingSuccessPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <div className="mx-auto max-w-lg px-6 py-16 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Checkout submitted</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Stripe is confirming the payment. Your plan turns on when the webhook lands — not from this page.
            Invoices are emailed to the billing contact as soon as that happens.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild>
              <Link href="/billing">Open billing</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/owner/cost-analysis">Cost analysis</Link>
            </Button>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
