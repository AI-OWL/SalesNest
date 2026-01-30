'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingContainer } from '../../components/OnboardingContainer';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { BubbleMultiSelect } from '../../components/BubbleMultiSelect';
import { Button } from '@/components/ui/button';

const LEAD_METHODS = [
  'Inbound Marketing',
  'Outbound Prospecting',
  'Referrals',
  'LinkedIn',
  'Events',
  'Partners',
  'Cold Email',
  'Cold Calls',
];

export default function TeamStep3Page() {
  const router = useRouter();
  const { leadAcquisitionMethods, setLeadAcquisitionMethods } = useOnboardingStore();

  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <OnboardingContainer>
        <OnboardingProgress step={3} totalSteps={5} pathLabel="Team Setup" />
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              How does your team acquire leads?
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Select all that apply. This helps us customize your training scenarios.
            </p>
          </div>

          <BubbleMultiSelect
            options={LEAD_METHODS}
            selected={leadAcquisitionMethods}
            onChange={setLeadAcquisitionMethods}
          />

          <Button
            onClick={() => router.push('/onboarding/team/step-4')}
            className="w-full"
          >
            Continue
          </Button>
        </div>
      </OnboardingContainer>
    </div>
  );
}
