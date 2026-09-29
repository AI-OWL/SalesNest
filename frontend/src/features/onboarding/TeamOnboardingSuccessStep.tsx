'use client';

import { ArrowRight, CheckCircle2, FileText, Mail, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell } from '@/app/onboarding/onboardingBlockTheme';
import {
  ONBOARDING_CONTENT_MAX_W,
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';

type Props = {
  email?: string | null;
  onContinue?: () => void;
};

const NEXT_STEPS = [
  {
    icon: FileText,
    title: 'Documents received',
    body: 'Your uploads are queued for automated analysis into Company Information.',
  },
  {
    icon: Mail,
    title: 'Check your inbox',
    body: 'A verification email is on its way with a link to confirm your account.',
  },
  {
    icon: Sparkles,
    title: 'Workspace ready',
    body: "Our system will email you automatically when your Company Information is ready to review.",
  },
];

export function TeamOnboardingSuccessStep({ email, onContinue }: Props) {
  const displayEmail = email?.trim() || 'your work email';

  return (
    <div className={cn('mx-auto flex h-full min-h-0 w-full flex-col gap-4', ONBOARDING_CONTENT_MAX_W)}>
      <OnboardingPageHeader
        title="You're all set"
        description="We've received your documents and our system has started analyzing them automatically."
      />

      <div className={cn(onbCardShell, 'flex min-h-0 flex-1 flex-col overflow-hidden')}>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden px-6 py-5 sm:px-9 sm:py-6">
          <div className="shrink-0 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-4 sm:px-5">
            <div className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[color:color-mix(in_oklab,var(--onb-blue)_25%,var(--line2)_75%)] bg-[color:var(--onb-blue-soft)] text-[color:var(--onb-blue)]">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="text-sn-base font-medium text-[color:var(--t1)]">Automated setup has started</p>
                <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  Our system is automatically building your workspace from the information you shared. No
                  further action is needed — we&apos;ll email{' '}
                  <span className="font-medium text-[color:var(--t1)]">{displayEmail}</span> when your
                  Company Information is ready to review.
                </p>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-hidden">
            <p className="text-sn-xs font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
              What happens next
            </p>
            <ul className="space-y-3">
              {NEXT_STEPS.map((step, index) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="flex gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 text-[color:var(--t2)]">
                      <Icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sn-base font-medium text-[color:var(--t1)]">
                        <span className="mr-1.5 text-[color:var(--t3)]">{index + 1}.</span>
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                        {step.title === 'Check your inbox' ? (
                          <>
                            A verification email was sent to{' '}
                            <span className="font-medium text-[color:var(--t1)]">{displayEmail}</span>.
                            Open the link to confirm your account.
                          </>
                        ) : (
                          step.body
                        )}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="shrink-0 text-sn-xs leading-relaxed text-[color:var(--t3)]">
            Didn&apos;t receive the email? Check your spam folder or contact your admin. You can safely
            close this tab — our system will email you when automated processing finishes.
          </p>
        </div>

        {onContinue ? (
          <OnboardingCardFooter>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sn-xs text-[color:var(--t3)]">
                Verification and completion updates go to {displayEmail}
              </p>
              <Button
                type="button"
                size="lg"
                onClick={onContinue}
                className="h-11 w-full border-0 bg-[color:var(--onb-blue)] text-sn-base font-semibold text-white shadow-none hover:brightness-110 sm:w-auto sm:min-w-[12rem]"
              >
                Continue to workspace
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
            </div>
          </OnboardingCardFooter>
        ) : null}
      </div>
    </div>
  );
}
