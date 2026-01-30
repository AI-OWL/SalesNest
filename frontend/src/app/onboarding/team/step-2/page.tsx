'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingContainer } from '../../components/OnboardingContainer';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function TeamStep2Page() {
  const router = useRouter();
  const {
    whatSelling,
    setWhatSelling,
    teamSize,
    setTeamSize,
  } = useOnboardingStore();

  const canContinue =
    whatSelling.trim().length >= 3 && teamSize !== null && teamSize >= 1;

  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <OnboardingContainer>
        <OnboardingProgress step={2} totalSteps={5} pathLabel="Team Setup" />
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              What does your team sell?
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Help us understand your product so we can tailor training scenarios.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">
                Product or Service
              </label>
              <Input
                value={whatSelling}
                onChange={(e) => setWhatSelling(e.target.value)}
                placeholder="e.g. CRM software for real estate teams"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">
                Team Size
              </label>
              <Input
                type="number"
                min={1}
                value={teamSize ?? ''}
                onChange={(e) => setTeamSize(parseInt(e.target.value) || 0)}
                placeholder="Number of sales reps"
              />
              <p className="text-xs text-muted-foreground mt-1">
                How many people are on your sales team?
              </p>
            </div>
          </div>

          <Button
            onClick={() => router.push('/onboarding/team/step-3')}
            disabled={!canContinue}
            className="w-full"
          >
            Continue
          </Button>
        </div>
      </OnboardingContainer>
    </div>
  );
}
