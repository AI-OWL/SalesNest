'use client';

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { PricingPlansContent } from '@/components/billing/PricingPlansContent';

export default function PricingPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-background">
          <div className="px-8 py-8">
            <PricingPlansContent />
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
