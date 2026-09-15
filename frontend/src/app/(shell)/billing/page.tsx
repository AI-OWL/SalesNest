'use client';

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { BillingWorkspace } from '@/features/billing/BillingWorkspace';

export default function BillingPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-background">
          <div className="mx-auto max-w-[1280px] px-6 py-8 sm:px-8">
            <BillingWorkspace />
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
