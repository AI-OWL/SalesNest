'use client';

import { BillingWorkspace } from '@/features/billing/BillingWorkspace';

export default function BillingPage() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-[1280px] px-6 py-8 sm:px-8">
      <BillingWorkspace />
    </div>
  );
}
