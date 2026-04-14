'use client';

import { cn } from '@/lib/utils';

/**
 * Pins the onboarding progress bar directly under the fixed top header (`top-14` = 3.5rem).
 */
export function OnboardingProgressSticky({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'sticky top-14 z-[90] bg-background/90 backdrop-blur-md supports-[backdrop-filter]:bg-background/80',
        className
      )}
    >
      {children}
    </div>
  );
}
