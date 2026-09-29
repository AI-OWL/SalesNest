'use client';

import { ArrowRight, Check, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  ONBOARDING_CONTENT_MAX_W,
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';

type Props = {
  companyName: string;
  userName?: string | null;
  onContinue: () => void;
  busy?: boolean;
};

const READY_ITEMS = [
  'Company Information profile saved',
  'Training workspace unlocked',
  'Admin dashboard ready',
] as const;

export function TeamOnboardingWelcomeStep({
  companyName,
  userName,
  onContinue,
  busy = false,
}: Props) {
  const displayName = companyName.trim() || 'Your workspace';
  const firstName = userName?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Welcome, ${firstName}` : 'Welcome';

  return (
    <div
      className={cn(
        'mx-auto flex w-full flex-col gap-6 py-4 sm:gap-8 sm:py-6',
        ONBOARDING_CONTENT_MAX_W,
      )}
    >
      <OnboardingPageHeader
        align="center"
        title={greeting}
        description="Your Company Information is configured. Open your admin dashboard to manage training and your team."
      />

      <div
        className={cn(
          'overflow-hidden rounded-2xl bg-[color:var(--s1)]',
          'shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_24px_48px_-24px_rgba(0,0,0,0.55)]',
        )}
      >
        <div className="px-6 py-8 sm:px-10 sm:py-10">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between sm:gap-10">
            <div className="min-w-0 flex-1 space-y-5">
              <div className="flex items-start gap-4">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color:var(--onb-blue-soft)] text-[color:var(--onb-blue)]"
                  aria-hidden
                >
                  <LayoutDashboard className="h-5 w-5" />
                </span>
                <div className="min-w-0 space-y-2 pt-0.5">
                  <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                    You&apos;re all set
                  </p>
                  <h2 className="text-[1.625rem] font-semibold leading-tight tracking-[-0.025em] text-[color:var(--t1)] sm:text-[1.875rem]">
                    {displayName}
                  </h2>
                  <p className="max-w-lg text-sn-base leading-relaxed text-[color:var(--t2)] sm:text-sn-base">
                    SalesNest is ready with your company context. Reps get coaching grounded in your
                    products, customers, and sales motion.
                  </p>
                </div>
              </div>
            </div>

            <div className="w-full shrink-0 sm:w-[min(100%,17.5rem)]">
              <p className="mb-3 text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                Ready for you
              </p>
              <ul className="space-y-1">
                {READY_ITEMS.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-3 rounded-xl px-1 py-2.5"
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--onb-blue)_16%,var(--s2)_84%)] text-[color:var(--onb-blue)]"
                      aria-hidden
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    </span>
                    <span className="text-sn-sm font-medium leading-snug text-[color:var(--t1)]">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <OnboardingCardFooter className="border-t-0 bg-[color:color-mix(in_oklab,var(--s2)_35%,var(--s1)_65%)]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Everything is saved. You can return anytime from your admin dashboard.
            </p>
            <Button
              type="button"
              size="lg"
              disabled={busy}
              onClick={onContinue}
              className={cn(onbStepPrimaryBtn, 'shrink-0 rounded-xl px-7')}
            >
              {busy ? 'Opening dashboard…' : 'Enter admin dashboard'}
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
            </Button>
          </div>
        </OnboardingCardFooter>
      </div>
    </div>
  );
}
