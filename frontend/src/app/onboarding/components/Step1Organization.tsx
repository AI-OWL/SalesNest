'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';

const INDUSTRIES = [
  'SaaS',
  'Real Estate',
  'Healthcare',
  'Finance',
  'Staffing',
  'Ecommerce',
  'Other',
];

export function Step1Organization() {
  const router = useRouter();

  // ✅ Pull setters ONCE, at the top level
  const setOrganizationName = useOnboardingStore(
    (state) => state.setOrganizationName
  );
  const setIndustry = useOnboardingStore(
    (state) => state.setIndustry
  );

  const [organizationName, setOrganizationNameInput] = useState('');
  const [industry, setIndustryInput] = useState('');
  const [loading, setLoading] = useState(false);

  const canSubmit =
    organizationName.trim() !== '' && industry !== '';

  function handleSubmit() {
    if (!canSubmit || loading) return;

    setLoading(true);

    // ✅ Save to Zustand store (single source of truth)
    setOrganizationName(organizationName.trim());
    setIndustry(industry);

    // ✅ Move to next onboarding step
    router.push('/onboarding/step-2');
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">
          Tell us about your organization
        </h1>
        <p className="text-sm text-muted-foreground">
          This helps us personalize SalesNest.
        </p>
      </div>

      <div className="space-y-4">
        <input
          className="w-full border rounded-md px-3 py-2"
          placeholder="Organization name"
          value={organizationName}
          onChange={(e) =>
            setOrganizationNameInput(e.target.value)
          }
        />

        <select
          className="w-full border rounded-md px-3 py-2"
          value={industry}
          onChange={(e) => setIndustryInput(e.target.value)}
        >
          <option value="">Select industry</option>
          {INDUSTRIES.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>

        <button
          onClick={handleSubmit}
          disabled={!canSubmit || loading}
          className="w-full border rounded-md px-4 py-2 disabled:opacity-50"
        >
          Continue
        </button>
      </div>
    </div>
  );
}
