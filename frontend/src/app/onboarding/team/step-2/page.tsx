'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { ConnectionMethodCard } from '../../components/ConnectionMethodCard';
import { Button } from '@/components/ui/button';

export default function TeamStep2Page() {
  const router = useRouter();
  const { connectionMethod, setConnectionMethod } = useOnboardingStore();

  return (
    <>
      <OnboardingProgress step={2} totalSteps={5} pathLabel="Team Setup" />
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          How will your team connect?
        </h2>
        <p className="text-sm text-muted-foreground">
          Choose how your team will log leads and activity.
        </p>
        <ConnectionMethodCard
          selected={connectionMethod}
          onSelect={setConnectionMethod}
        />
        <Button
          onClick={() => router.push('/onboarding/team/step-3')}
          disabled={!connectionMethod}
          className="w-full"
        >
          Continue
        </Button>
      </div>
    </>
  );
}
