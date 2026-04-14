'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { BubbleMultiSelect } from '../../components/BubbleMultiSelect';
import { Button } from '@/components/ui/button';

const LEAD_METHODS = [
  'Inbound Marketing',
  'Walk-in Leads',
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
    <OnboardingStepWrapper>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-foreground">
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
          className="w-full shadow-btn-3d transition-colors duration-100 hover:bg-primary-hover active:shadow-btn-3d-active active:translate-y-[3px]"
          size="lg"
        >
          Continue
        </Button>
      </div>
    </OnboardingStepWrapper>
  );
}
