'use client';

import { useEffect, useState } from 'react';

interface OnboardingProgressBarProps {
  currentStep: number;
  totalSteps: number;
  pathLabel?: string;
}

export function OnboardingProgressBar({
  currentStep,
  totalSteps,
}: OnboardingProgressBarProps) {
  const target = Math.round((currentStep / totalSteps) * 100);
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    // Small delay so the browser paints at 0 first, then animates to target
    const id = requestAnimationFrame(() => setPercent(target));
    return () => cancelAnimationFrame(id);
  }, [target]);

  return (
    <div className="fixed top-0 left-0 right-0 z-50 flex justify-center pt-10">
      <div className="w-4/5 max-w-3xl">
        <div
          className="h-3.5 rounded-full p-[2px]"
          style={{
            background: 'hsl(var(--muted))',
            boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.25), inset 0 1px 2px rgba(0,0,0,0.15)',
          }}
        >
          <div
            className="h-full rounded-full relative overflow-hidden"
            style={{
              width: `${percent}%`,
              transition: 'width 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
              background: 'linear-gradient(180deg, hsl(var(--primary)) 0%, hsl(var(--primary-hover)) 100%)',
            }}
          >
            {/* Centered shine */}
            <div
              className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[40%] rounded-full mx-1"
              style={{
                background: 'rgba(255,255,255,0.2)',
                filter: 'blur(0.5px)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
