'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { TeamOnboardingReviewStep } from '@/features/onboarding/TeamOnboardingReviewStep';
import { TeamOnboardingLoadingScreen } from '@/components/ui/progress-loading-state';
import { useAuthStore } from '@/store/authStore';
import { parseGapReportFromProfile } from '@/lib/onboardingGapReport';
import { testDnaReviewGapReport } from '@/features/onboarding/teamDnaReviewFields';

const TEST_REVIEW_DNA_PCT = 65;

function TeamOnboardingReviewPageContent() {
  const searchParams = useSearchParams();
  const isTestPreview = searchParams.get('test') === '1';
  const fetchProfile = useAuthStore((s) => s.fetchProfile);
  const profile = useAuthStore((s) => s.profile);
  const [profileReady, setProfileReady] = useState(isTestPreview);

  useEffect(() => {
    if (isTestPreview) return;
    let cancelled = false;
    void fetchProfile().finally(() => {
      if (!cancelled) setProfileReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchProfile, isTestPreview]);

  const onboardingData = profile?.onboarding_data as Record<string, unknown> | undefined;
  const gapReport = useMemo(
    () => (isTestPreview ? testDnaReviewGapReport() : parseGapReportFromProfile(onboardingData)),
    [isTestPreview, onboardingData],
  );
  const dnaPct = useMemo(() => {
    if (isTestPreview) return TEST_REVIEW_DNA_PCT;
    const fromReport = gapReport?.dna_pct;
    return typeof fromReport === 'number' ? fromReport : 0;
  }, [isTestPreview, gapReport]);

  if (!profileReady) {
    return <TeamOnboardingLoadingScreen />;
  }

  return (
    <TeamOnboardingReviewStep gapReport={gapReport} dnaPct={dnaPct} />
  );
}

/** Step 9 — review extracted workspace after processing (linked from 8a email). */
export default function TeamOnboardingReviewPage() {
  return (
    <Suspense fallback={<TeamOnboardingLoadingScreen />}>
      <TeamOnboardingReviewPageContent />
    </Suspense>
  );
}
