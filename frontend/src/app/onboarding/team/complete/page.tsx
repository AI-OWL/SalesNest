'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle } from 'lucide-react';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { Button } from '@/components/ui/button';

export default function TeamCompletePage() {
  const router = useRouter();
  const { organizationName, reset } = useOnboardingStore();

  useEffect(() => {
    const timer = setTimeout(() => {
      reset();
      router.replace('/home');
    }, 5000);
    return () => clearTimeout(timer);
  }, [router, reset]);

  function handleGo() {
    reset();
    router.replace('/home');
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
          <h2 className="text-xl font-bold text-black dark:text-foreground">
            {organizationName || 'Your team'} is ready!
          </h2>
          <p className="text-sm text-muted-foreground mt-2">
            Your team is set up. Head to the dashboard to get started.
          </p>
        </div>
        <Button
          onClick={handleGo}
          size="lg"
          className="w-full shadow-btn-3d transition-colors duration-100 hover:bg-primary-hover active:shadow-btn-3d-active active:translate-y-[3px]"
        >
          Go to Dashboard
        </Button>
      </div>
    </OnboardingStepWrapper>
  );
}
