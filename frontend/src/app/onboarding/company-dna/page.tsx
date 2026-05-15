'use client';

import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { isFirstTimeCompanyDnaOnboardingUser } from '@/lib/firstTimeCompanyDnaOnboarding';
import { CompanyDnaOnboardingWizard } from '@/features/onboarding/CompanyDnaOnboardingWizard';

function Gate() {
  const router = useRouter();
  const { profile, user, initialized, initialize, role } = useAuthStore();

  useEffect(() => {
    if (!initialized) void initialize();
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized) return;
    if (profile === null) return;
    if (role === 'salesrep') {
      router.replace('/home');
      return;
    }
    if (profile.onboarding_completed) {
      router.replace('/company-dna');
      return;
    }
    if (!isFirstTimeCompanyDnaOnboardingUser(profile, user)) {
      router.replace('/onboarding');
    }
  }, [initialized, profile, user, router, role]);

  if (!initialized || profile === null) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
        <p className="text-sm text-muted-foreground">Preparing your setup…</p>
      </div>
    );
  }

  if (role === 'salesrep') {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
        <p className="text-sm text-muted-foreground">Redirecting…</p>
      </div>
    );
  }

  if (profile.onboarding_completed || !isFirstTimeCompanyDnaOnboardingUser(profile, user)) {
    return null;
  }

  return <CompanyDnaOnboardingWizard />;
}

export default function CompanyDnaOnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <Gate />
    </Suspense>
  );
}
