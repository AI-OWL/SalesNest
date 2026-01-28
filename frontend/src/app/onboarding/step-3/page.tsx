'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import type { SellingToOption } from '@/types/onboarding';

export default function Step3WhoTheySellToPage() {
  const router = useRouter();
  const { sellingTo, setSellingTo } = useOnboardingStore();

  const [value, setValue] = useState<SellingToOption | null>(
    (sellingTo as SellingToOption) ?? null
  );

  function handleContinue() {
    if (!value) return;

    setSellingTo(value);
    router.push('/onboarding/review');
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Who do you sell to?</h1>
        <p className="text-sm text-muted-foreground">
          This helps us personalize messaging and personas.
        </p>
      </div>

      <div className="space-y-2">
        {[
          { value: 'businesses', label: 'Businesses (B2B)' },
          { value: 'consumers', label: 'Consumers (B2C)' },
          { value: 'employees', label: 'Employees / Internal teams' },
          { value: 'mixed', label: 'A mix of audiences' },
        ].map((option) => (
          <button
            key={option.value}
            onClick={() => setValue(option.value as SellingToOption)}
            className={`w-full rounded-md border px-4 py-2 text-left text-sm ${
              value === option.value
                ? 'border-primary'
                : 'border-border'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <button
        onClick={handleContinue}
        disabled={!value}
        className="w-full rounded-md border px-4 py-2 font-medium disabled:opacity-50"
      >
        Continue
      </button>
    </div>
  );
}
