'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';
import { OnboardingTopProgress } from '@/app/onboarding/components/OnboardingTopProgress';
import { ProgressLoadingState, useSimulatedProgress } from '@/components/ui/progress-loading-state';
import {
  TeamDocumentUploadStep,
  createEmptySectionUploadFiles,
  type SectionUploadFiles,
} from '@/features/onboarding/TeamDocumentUploadStep';
import { TeamOnboardingLegalStep } from '@/features/onboarding/TeamOnboardingLegalStep';
import { TeamOnboardingSuccessStep } from '@/features/onboarding/TeamOnboardingSuccessStep';
import { ONBOARDING_FLOW_STEP_LABELS } from '@/features/onboarding/onboardingStepChrome';

const TOTAL_STEPS = 3;

const shell =
  'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]';
const contentWrap =
  'mx-auto flex min-h-0 w-full min-w-0 max-w-6xl flex-1 flex-col items-stretch justify-center overflow-hidden px-4 pb-4 pt-14 sm:px-6 sm:pt-16';
const stepShell = 'flex min-h-0 w-full flex-1 flex-col overflow-hidden';

export function SimplifiedTeamOnboardingFlow() {
  const router = useRouter();
  const { user, initialize, initialized } = useAuthStore();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();

  const [step, setStep] = useState(0);
  const [sectionFiles, setSectionFiles] = useState<SectionUploadFiles>(() => createEmptySectionUploadFiles());
  const [extraNotes, setExtraNotes] = useState('');
  const [uploadConfirmed, setUploadConfirmed] = useState(false);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [visitedTabIndices, setVisitedTabIndices] = useState<Set<number>>(() => new Set([0]));
  const [legalAccepted, setLegalAccepted] = useState(false);

  const markTabVisited = useCallback((index: number) => {
    setVisitedTabIndices((prev) => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!initialized) initialize();
  }, [initialized, initialize]);

  const bootLoading = !initialized;
  const bootProgress = useSimulatedProgress(bootLoading);

  if (bootLoading) {
    return (
      <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
        <ProgressLoadingState
          title="Loading team setup…"
          label="Preparing your workspace"
          pct={bootProgress}
          className="min-h-0 flex-1"
        />
      </div>
    );
  }

  return (
    <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
      <div className="fixed left-0 right-0 top-0 z-[3] bg-[color:var(--bg)] pl-[4.5rem] pr-4 sm:pl-28 sm:pr-28">
        <OnboardingTopProgress
          currentStep={step + 1}
          totalSteps={TOTAL_STEPS}
          label={ONBOARDING_FLOW_STEP_LABELS[step]}
        />
      </div>

      <div className={contentWrap}>
        {step === 0 ? (
          <div className={stepShell} key="upload-step">
            <TeamDocumentUploadStep
              sectionFiles={sectionFiles}
              onSectionFilesChange={setSectionFiles}
              extraNotes={extraNotes}
              onExtraNotesChange={setExtraNotes}
              confirmed={uploadConfirmed}
              onConfirmedChange={setUploadConfirmed}
              activeTabIndex={activeTabIndex}
              onActiveTabIndexChange={setActiveTabIndex}
              visitedTabIndices={visitedTabIndices}
              onTabVisited={markTabVisited}
              onContinue={() => setStep(1)}
            />
          </div>
        ) : null}

        {step === 1 ? (
          <div className={stepShell} key="legal-step">
            <TeamOnboardingLegalStep
              email={user?.email}
              accepted={legalAccepted}
              onAcceptedChange={setLegalAccepted}
              onBack={() => setStep(0)}
              onContinue={() => setStep(2)}
            />
          </div>
        ) : null}

        {step === 2 ? (
          <div className={stepShell} key="success-step">
            <TeamOnboardingSuccessStep
              email={user?.email}
              onContinue={() => router.push('/hatch/dashboard')}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
