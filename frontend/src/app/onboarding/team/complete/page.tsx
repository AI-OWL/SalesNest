'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle } from 'lucide-react';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { Button } from '@/components/ui/button';

export default function TeamCompletePage() {
  const router = useRouter();
  const { organizationName, hatchEnabled, reset } = useOnboardingStore();

  useEffect(() => {
    // Auto-redirect after 5 seconds
    const timer = setTimeout(() => {
      // Reset store BEFORE navigation to avoid stale state
      const destination = hatchEnabled ? '/hatch/admin' : '/home';
      reset();
      router.replace(destination);
    }, 5000);
    return () => clearTimeout(timer);
  }, [hatchEnabled, router, reset]);

  function handleGo() {
    // Reset store BEFORE navigation to avoid stale state
    const destination = hatchEnabled ? '/hatch/admin' : '/home';
    reset();
    router.replace(destination);
  }

  return (
    <OnboardingStepWrapper>
      <div className="space-y-6 text-center py-4">
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
            <CheckCircle className="h-8 w-8 text-success" />
          </div>
        </div>
        <div>
          <h2 className="text-xl font-bold text-foreground">
            {organizationName || 'Your team'} is ready!
          </h2>
          <p className="text-sm text-muted-foreground mt-2">
            {hatchEnabled
              ? "Your team is set up with Hatch enabled. Let's configure your coaching."
              : 'Your team is set up. Head to the dashboard to get started.'}
          </p>
        </div>
        <Button
          onClick={handleGo}
          size="lg"
          className="w-full shadow-btn-3d hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[3px] transition-all duration-100"
        >
          {hatchEnabled ? 'Go to Hatch Setup' : 'Go to Dashboard'}
        </Button>
      </div>
    </OnboardingStepWrapper>
  );
}
