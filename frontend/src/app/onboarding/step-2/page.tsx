'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';

export default function Step2WhatTheySellPage() {
  const router = useRouter();
  const { whatTheySell, setWhatTheySell } = useOnboardingStore();

  const [value, setValue] = useState(whatTheySell ?? '');

  const isValid = value.trim().length >= 3;

  function handleContinue() {
    if (!isValid) return;

    setWhatTheySell(value);
    router.push('/onboarding/step-3');
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div>
        <h1 className="text-xl font-semibold">
          What does your organization sell?
        </h1>
        <p className="text-sm text-muted-foreground">
          This helps us tailor training and personas.
        </p>
      </div>

      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="e.g. CRM software for real estate teams"
        className="w-full min-h-[120px] rounded-md border px-3 py-2 text-sm"
      />

      <button
        onClick={handleContinue}
        disabled={!isValid}
        className="w-full rounded-md border px-4 py-2 font-medium disabled:opacity-50"
      >
        Continue
      </button>
    </div>
  );
}
