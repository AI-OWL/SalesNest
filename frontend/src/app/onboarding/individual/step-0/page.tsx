'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { User, Users, ChevronRight } from 'lucide-react';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { HatchNudgeModal } from '../../components/HatchNudgeModal';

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
      <OnboardingStepWrapper>
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">What best describes your role?</h2>
          <div className="grid gap-3">
            <button
              type="button"
              onClick={() => handleSelect('individual_rep')}
              className="w-full flex items-center gap-4 p-4 rounded-xl border border-[var(--sn-border)] bg-[var(--sn-bg-card)] text-left shadow-card-3d translate-y-0 transition-colors duration-150 hover:bg-muted/40 dark:hover:bg-[var(--sn-bg-hover)] active:shadow-card-3d-active active:translate-y-[3px] cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <User className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-base font-semibold text-foreground">Individual Rep</p>
                <p className="text-xs text-muted-foreground mt-0.5">I sell on my own</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
            </button>
            <button
              type="button"
              onClick={() => handleSelect('manager')}
              className="w-full flex items-center gap-4 p-4 rounded-xl border border-[var(--sn-border)] bg-[var(--sn-bg-card)] text-left shadow-card-3d translate-y-0 transition-colors duration-150 hover:bg-muted/40 dark:hover:bg-[var(--sn-bg-hover)] active:shadow-card-3d-active active:translate-y-[3px] cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Users className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-base font-semibold text-foreground">Sales Manager</p>
                <p className="text-xs text-muted-foreground mt-0.5">I manage a team of sellers</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
            </button>
          </div>
        </div>
      </OnboardingStepWrapper>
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
