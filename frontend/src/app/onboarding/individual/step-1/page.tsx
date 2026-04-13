'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { BubbleMultiSelect } from '../../components/BubbleMultiSelect';
import { Button } from '@/components/ui/button';

const INDUSTRIES = [
  'SaaS',
  'Real Estate',
  'Healthcare',
  'Finance',
  'Staffing',
  'Ecommerce',
  'Automotive',
  'Insurance',
  'Consulting',
];

export default function IndividualStep1Page() {
  const router = useRouter();
  const { industries, setIndustries } = useOnboardingStore();

  return (
    <>
      <OnboardingStepWrapper>
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">What industries do you sell in?</h2>
          <p className="text-sm text-muted-foreground">Select all that apply.</p>
          <BubbleMultiSelect
            options={INDUSTRIES}
            selected={industries}
            onChange={setIndustries}
            allowOther
            otherPlaceholder="Add another industry..."
          />
          <Button
            onClick={() => router.push('/onboarding/individual/step-2')}
            disabled={industries.length === 0}
            className="w-full shadow-btn-3d transition-colors duration-100 hover:bg-primary-hover active:shadow-btn-3d-active active:translate-y-[3px]"
            size="lg"
          >
            Continue
          </Button>
        </div>
      </OnboardingStepWrapper>
    </>
  );
}
