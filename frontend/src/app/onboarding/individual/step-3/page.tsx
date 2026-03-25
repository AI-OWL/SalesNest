'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { BubbleMultiSelect } from '../../components/BubbleMultiSelect';
import { Button } from '@/components/ui/button';
import { getGoalsForOutreachTypes } from './goalMapping';

export default function IndividualStep3Page() {
  const router = useRouter();
  const { outreachTypes, improvementGoals, setImprovementGoals } =
    useOnboardingStore();

  const availableGoals = getGoalsForOutreachTypes(outreachTypes);

  return (
    <>
      <OnboardingStepWrapper>
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">
            What do you want to improve?
          </h2>
          <p className="text-sm text-muted-foreground">
            We&apos;ll tailor your training to these goals.
          </p>
          <BubbleMultiSelect
            options={availableGoals}
            selected={improvementGoals}
            onChange={setImprovementGoals}
          />
          <Button
            onClick={() => router.push('/onboarding/individual/step-4')}
            disabled={improvementGoals.length === 0}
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
