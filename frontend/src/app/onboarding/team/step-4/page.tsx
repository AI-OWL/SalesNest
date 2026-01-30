'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingContainer } from '../../components/OnboardingContainer';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { CrmPlatformSelector } from '../../components/CrmPlatformSelector';
import { Button } from '@/components/ui/button';

export default function TeamStep4Page() {
  const router = useRouter();
  const { setConnectionMethod } = useOnboardingStore();
  const [selectedCrm, setSelectedCrm] = useState<string | null>(null);

  function handleContinue() {
    // If a CRM is selected, set connection method to 'crm'
    if (selectedCrm) {
      setConnectionMethod('crm');
    }
    // Go to Hatch decision page before final step
    router.push('/onboarding/team/hatch-decision');
  }

  function handleSkip() {
    setConnectionMethod('manual');
    // Go to Hatch decision page before final step
    router.push('/onboarding/team/hatch-decision');
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <OnboardingContainer>
        <OnboardingProgress step={4} totalSteps={5} pathLabel="Team Setup" />
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Do you want to connect your leads now?
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Connect your CRM to import leads and track activity automatically.
            </p>
          </div>

          <CrmPlatformSelector
            selected={selectedCrm}
            onSelect={setSelectedCrm}
          />

          <div className="space-y-3">
            <Button
              onClick={handleContinue}
              disabled={!selectedCrm}
              className="w-full"
            >
              Continue
            </Button>

            <p className="text-center">
              <button
                type="button"
                onClick={handleSkip}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Skip for now
              </button>
            </p>
          </div>
        </div>
      </OnboardingContainer>
    </div>
  );
}
