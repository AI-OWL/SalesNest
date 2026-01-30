'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { User, Users } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { HatchNudgeModal } from '../../components/HatchNudgeModal';
import { cn } from '@/lib/utils';

export default function IndividualStep0Page() {
  const router = useRouter();
  const { setRoleType } = useOnboardingStore();
  const [showNudge, setShowNudge] = useState(false);

  function handleSelect(role: 'individual_rep' | 'manager') {
    setRoleType(role);
    if (role === 'manager') {
      setShowNudge(true);
    } else {
      router.push('/onboarding/individual/step-1');
    }
  }

  return (
    <>
      <OnboardingProgress step={1} totalSteps={6} pathLabel="Nest Setup" />
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">What best describes your role?</h2>
        <div className="grid gap-3">
          <Card variant="interactive" onClick={() => handleSelect('individual_rep')} className="p-0">
            <CardHeader className="flex flex-row items-center gap-4 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <User className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base">Individual Rep</CardTitle>
                <CardDescription className="text-xs mt-0.5">I sell on my own</CardDescription>
              </div>
            </CardHeader>
          </Card>
          <Card variant="interactive" onClick={() => handleSelect('manager')} className="p-0">
            <CardHeader className="flex flex-row items-center gap-4 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base">Sales Manager</CardTitle>
                <CardDescription className="text-xs mt-0.5">I manage a team of sellers</CardDescription>
              </div>
            </CardHeader>
          </Card>
        </div>
      </div>
      <HatchNudgeModal
        open={showNudge}
        onClose={() => {
          setShowNudge(false);
          router.push('/onboarding/individual/step-1');
        }}
        onSwitchToTeam={() => {
          router.push('/onboarding/team/step-1');
        }}
      />
    </>
  );
}
