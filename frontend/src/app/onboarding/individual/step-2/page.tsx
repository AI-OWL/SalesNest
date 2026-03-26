'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { BubbleMultiSelect } from '../../components/BubbleMultiSelect';
import { Button } from '@/components/ui/button';

const OUTREACH_TYPES = [
  'Cold Calls',
  'Cold Emails',
  'LinkedIn Outreach',
  'In-Person',
  'Referrals',
  'Warm Intros',
  'Inbound Leads',
  'Events / Trade Shows',
];

export default function IndividualStep2Page() {
  const router = useRouter();
  const { outreachTypes, setOutreachTypes } = useOnboardingStore();

  return (
    <>
      <OnboardingStepWrapper>
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">How do you reach prospects?</h2>
          <p className="text-sm text-muted-foreground">Select your outreach methods.</p>
          <BubbleMultiSelect
            options={OUTREACH_TYPES}
            selected={outreachTypes}
            onChange={setOutreachTypes}
            allowOther
            otherPlaceholder="Add another method..."
          />
          <Button
            onClick={() => router.push('/onboarding/individual/step-3')}
            disabled={outreachTypes.length === 0}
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
