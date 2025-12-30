'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { completeOnboarding } from '@/lib/onboardingComplete';

export default function OnboardingReviewPage() {
  const router = useRouter();
  const {
    organizationName,
    industry,
    whatTheySell,
    sellingTo,
  } = useOnboardingStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  //  redirect if onboarding data is incomplete
  useEffect(() => {
    if (
      !organizationName ||
      !industry ||
      !whatTheySell ||
      !sellingTo
    ) {
      router.replace('/onboarding');
    }
  }, [organizationName, industry, whatTheySell, sellingTo, router]);

  async function handleComplete() {
    setLoading(true);
    setError(null);

    try {
      await completeOnboarding({
        organization_name: organizationName!,
        industry: industry!,
        what_they_sell: whatTheySell!,
        selling_to: sellingTo!,
      });

      router.replace('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Failed to complete onboarding');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <h1 className="text-2xl font-semibold">Review your information</h1>

      <div className="space-y-3 text-sm">
        <ReviewRow label="Organization" value={organizationName} />
        <ReviewRow label="Industry" value={industry} />
        <ReviewRow label="What you sell" value={whatTheySell} />
        <ReviewRow label="Selling to" value={sellingTo} />
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <button
        onClick={handleComplete}
        disabled={loading}
        className="w-full rounded-md border px-4 py-2 font-medium disabled:opacity-50"
      >
        {loading ? 'Completing…' : 'Confirm & Continue'}
      </button>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between border-b py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
