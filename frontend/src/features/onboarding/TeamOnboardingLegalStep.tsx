'use client';

import { ArrowLeft, ArrowRight, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbStepPrimaryBtn, onbWizardPrevBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  ONBOARDING_CONTENT_MAX_W,
  OnboardingCardFooter,
  OnboardingConfirmRow,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';

type Props = {
  email?: string | null;
  accepted: boolean;
  onAcceptedChange: (value: boolean) => void;
  onBack: () => void;
  onContinue: () => void;
  variant?: 'first-time' | 'reconfirm';
};

const LEGAL_POINTS = [
  {
    icon: ShieldCheck,
    title: 'Your data stays yours',
    body: 'Used only to configure your workspace and power coaching for your team.',
  },
  {
    icon: Lock,
    title: 'Not used for model training',
    body: 'We never use your company materials to train general purpose AI models.',
  },
  {
    icon: ShieldCheck,
    title: 'Automated & secure',
    body: 'Analyzed automatically through our document pipeline under our security and privacy policies.',
  },
];

export function TeamOnboardingLegalStep({
  email,
  accepted,
  onAcceptedChange,
  onBack,
  onContinue,
  variant = 'first-time',
}: Props) {
  const displayEmail = email?.trim() || 'your work email';
  const isReconfirm = variant === 'reconfirm';

  return (
    <div className={cn('mx-auto flex h-full min-h-0 w-full flex-col gap-5', ONBOARDING_CONTENT_MAX_W)}>
      <OnboardingPageHeader
        title={isReconfirm ? 'Re confirm to continue' : 'Review & confirm'}
        description={
          isReconfirm
            ? "You've already reviewed our data policy. Re-confirm below and our system will automatically analyze your updated documents."
            : 'Our system automatically builds your Company DNA and workspace from what you shared.'
        }
      />

      <div
        className={cn(
          onbCardShell,
          'flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.08)]',
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-7 py-7 sm:px-10 sm:py-8">
          {!isReconfirm ? (
            <>
              <div className="flex gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--onb-blue)]">
                  <Mail className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <div className="min-w-0 space-y-1.5 pt-0.5">
                  <p className="text-[15px] font-medium tracking-[-0.01em] text-[color:var(--t1)]">
                    What happens next
                  </p>
                  <p className="text-[13.5px] leading-relaxed text-[color:var(--t2)]">
                    Our system automatically analyzes your uploads to build your Company DNA and workspace.
                    You&apos;ll receive an email
                    {displayEmail !== 'your work email' ? (
                      <>
                        {' '}
                        at{' '}
                        <span className="font-medium text-[color:var(--t2)]">{displayEmail}</span>
                      </>
                    ) : null}{' '}
                    when everything is ready to review.
                  </p>
                </div>
              </div>

              <div className="my-7 h-px bg-[color:var(--line)]" />

              <div className="space-y-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                  How we handle your data
                </p>
                <ul className="space-y-5">
                  {LEGAL_POINTS.map((point) => {
                    const Icon = point.icon;
                    return (
                      <li key={point.title} className="flex gap-3.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--onb-blue-soft)] text-[color:var(--onb-blue)]">
                          <Icon className="h-4 w-4" aria-hidden />
                        </span>
                        <div className="min-w-0 pt-1">
                          <p className="text-[13.5px] font-medium tracking-[-0.01em] text-[color:var(--t1)]">
                            {point.title}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                            {point.body}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="my-7 h-px bg-[color:var(--line)]" />
            </>
          ) : null}

          <div className={cn('space-y-4', isReconfirm && 'mt-auto')}>
            {!isReconfirm ? (
              <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
                <span className="font-medium text-[color:var(--t2)]">Training notice.</span> SalesNest uses AI
                for simulated practice. Feedback may be incomplete. Not professional advice.
              </p>
            ) : null}

            <OnboardingConfirmRow
              id="onb-legal-accept"
              checked={accepted}
              onCheckedChange={onAcceptedChange}
              title={isReconfirm ? 'Re confirm automated analysis' : 'I understand and agree'}
              description={
                isReconfirm
                  ? 'I consent to SalesNest automatically re-analyzing my updated documents.'
                  : 'I consent to SalesNest automatically analyzing my documents to build my workspace.'
              }
            />
          </div>
        </div>

        <OnboardingCardFooter>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={onBack} className={onbWizardPrevBtn}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Back
            </button>
            <Button
              type="button"
              size="lg"
              disabled={!accepted}
              className={cn(onbStepPrimaryBtn, 'rounded-xl px-6 sm:px-8')}
              onClick={onContinue}
            >
              Begin automated setup
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
            </Button>
          </div>
        </OnboardingCardFooter>
      </div>
    </div>
  );
}