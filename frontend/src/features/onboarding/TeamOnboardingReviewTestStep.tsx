'use client';

import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  ONBOARDING_CONTENT_MAX_W,
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';

const MOCK_FIELDS = [
  { label: 'Company name', value: 'Acme Corp (test)' },
  { label: 'Industry', value: 'B2B SaaS' },
  { label: 'Product or service', value: 'Sales enablement platform for revenue teams.' },
  { label: 'Ideal customer profile', value: 'Mid-market sales orgs with 20–200 reps.' },
  { label: 'Common objections', value: 'Price · Implementation time · CRM integration' },
];

type Props = {
  onContinue: () => void;
};

/** QA-only review stub — no API calls. */
export function TeamOnboardingReviewTestStep({ onContinue }: Props) {
  return (
    <div className={cn('mx-auto w-full flex flex-col gap-5 py-2', ONBOARDING_CONTENT_MAX_W)}>
      <OnboardingPageHeader
        title="Review your Company DNA"
        description="Test mode — placeholder fields only. Confirm to finish the demo flow."
      />

      <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-[12px] font-medium uppercase tracking-wide text-amber-700">
        Test mode · not connected to live DNA
      </p>

      <div className={cn(onbCardShell, 'flex flex-col overflow-hidden rounded-2xl')}>
        <div className="space-y-4 px-5 py-6 sm:px-8 sm:py-7">
          {MOCK_FIELDS.map((field) => (
            <div
              key={field.label}
              className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-4 py-3.5"
            >
              <p className="mb-1.5 text-[13px] font-medium text-[color:var(--t1)]">{field.label}</p>
              <p className="text-[14px] leading-relaxed text-[color:var(--t2)]">{field.value}</p>
            </div>
          ))}
        </div>

        <OnboardingCardFooter>
          <div className="flex justify-end">
            <Button
              type="button"
              size="lg"
              onClick={onContinue}
              className={cn(onbStepPrimaryBtn, 'rounded-xl')}
            >
              Confirm and continue (test)
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
            </Button>
          </div>
        </OnboardingCardFooter>
      </div>
    </div>
  );
}
