'use client';

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { IndividualOnboardingFlow } from '@/features/onboarding/IndividualOnboardingFlow';

function Loading() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-emerald-600" aria-hidden />
      <p className="text-sm text-muted-foreground">Loading setup…</p>
    </div>
  );
}

export default function IndividualOnboardingPage() {
  return (
    <Suspense fallback={<Loading />}>
      <IndividualOnboardingFlow />
    </Suspense>
  );
}
