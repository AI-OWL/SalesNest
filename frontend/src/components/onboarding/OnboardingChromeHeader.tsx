'use client';

import { usePathname } from 'next/navigation';
import { OnboardingBackHeader } from '@/components/onboarding/OnboardingBackHeader';
import { OnboardingPathPickerHeader } from '@/components/onboarding/OnboardingPathPickerHeader';

/** Path picker uses a product-style nav; deeper onboarding steps keep the compact back header. */
export function OnboardingChromeHeader() {
  const pathname = usePathname() ?? '';
  if (pathname === '/onboarding/team') {
    return null;
  }
  if (pathname === '/onboarding') {
    return <OnboardingPathPickerHeader />;
  }
  return <OnboardingBackHeader />;
}
