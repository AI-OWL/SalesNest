'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { Step1Organization } from './components/Step1Organization';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, profile, initialized, initialize } = useAuthStore();
  const [isChecking, setIsChecking] = useState(true);

  // Initialize auth if needed
  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  // Check authentication and onboarding status
  useEffect(() => {
    if (!initialized) return;

    // If not logged in, redirect to login
    if (!user) {
      router.replace('/auth/login');
      return;
    }

    // Wait for profile to load
    if (profile === undefined) return;

    // If profile loaded and onboarding is completed, redirect to homepage
    if (profile?.onboarding_completed) {
      router.replace('/');
      return;
    }

    // Profile loaded, user is authenticated, onboarding not completed - show form
    setIsChecking(false);
  }, [initialized, user, profile, router]);

  // Show loading while checking
  if (!initialized || isChecking || profile === undefined || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Only show onboarding form if user is authenticated and onboarding is NOT completed
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Step1Organization />
    </div>
  );
}