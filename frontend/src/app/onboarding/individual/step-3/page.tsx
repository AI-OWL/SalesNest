'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingProgress } from '../../components/OnboardingProgress';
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
      <OnboardingProgress step={4} totalSteps={6} pathLabel="Nest Setup" />
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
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
          className="w-full"
        >
          Continue
        </Button>
      </div>
    </>
  );
}
