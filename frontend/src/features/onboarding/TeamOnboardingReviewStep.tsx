'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { ONBOARDING_FLOW_TOTAL_STEPS } from '@/lib/onboardingFlowMeta';
import { acknowledgeDnaReview, teamOnboardingStep10Path } from '@/lib/onboardingDnaReview';
import { parseGapReportFromProfile } from '@/lib/onboardingGapReport';
import { fetchCompanyDna, patchCompanyDna } from '@/lib/api/companyDna';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';
import { OnboardingTopProgress } from '@/app/onboarding/components/OnboardingTopProgress';
import { onbCardShell, onbInputCls, onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  ONBOARDING_CONTENT_MAX_W,
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';
import {
  DNA_REVIEW_FIELD_DEFS,
  buildDnaPatchFromReviewValues,
  fieldGapStatus,
  flaggedLabelsFromGapReport,
  groupReviewFieldsBySection,
  initialDnaReviewValues,
  type DnaReviewFieldDef,
  type DnaReviewValues,
} from '@/features/onboarding/teamDnaReviewFields';
import type { CompanyDnaWire } from '@/types/companyDna';
import { ProgressLoadingState, useSimulatedProgress } from '@/components/ui/progress-loading-state';

const shell =
  'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]';
const contentWrap =
  'mx-auto flex min-h-0 w-full min-w-0 max-w-6xl flex-1 flex-col overflow-hidden px-4 pb-4 pt-14 sm:px-6 sm:pt-16';

function StatusBadge({ status }: { status: 'needs_attention' | 'confirmed' | 'updated' }) {
  if (status === 'needs_attention') {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
        Needs info
      </span>
    );
  }
  if (status === 'confirmed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="h-3 w-3" aria-hidden />
        Confirmed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--onb-blue-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--onb-blue)]">
      <Sparkles className="h-3 w-3" aria-hidden />
      Updated
    </span>
  );
}

function ReviewFieldRow({
  def,
  value,
  status,
  onChange,
}: {
  def: DnaReviewFieldDef;
  value: string;
  status: ReturnType<typeof fieldGapStatus>;
  onChange: (next: string) => void;
}) {
  const InputTag = def.multiline ? 'textarea' : 'input';

  return (
    <div
      className={cn(
        'rounded-xl border px-4 py-3.5 transition-colors',
        status === 'needs_attention'
          ? 'border-amber-500/35 bg-amber-500/[0.04]'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)]/40',
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <label htmlFor={`dna-review-${def.id}`} className="text-[13px] font-medium text-[color:var(--t1)]">
          {def.label}
        </label>
        {status ? <StatusBadge status={status} /> : null}
      </div>
      <InputTag
        id={`dna-review-${def.id}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={def.placeholder}
        rows={def.multiline ? 4 : undefined}
        className={cn(
          onbInputCls(false),
          def.multiline ? 'min-h-[5.5rem] resize-y py-2.5' : 'h-10 py-2',
          'text-[14px]',
        )}
      />
    </div>
  );
}

export function TeamOnboardingReviewStep() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, user, initialize, initialized } = useAuthStore();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();

  const orgIdParam = searchParams.get('org')?.trim() || '';
  const onboardingData = profile?.onboarding_data as Record<string, unknown> | undefined;
  const gapReport = useMemo(() => parseGapReportFromProfile(onboardingData), [onboardingData]);
  const flaggedLabels = useMemo(() => flaggedLabelsFromGapReport(gapReport), [gapReport]);

  const [dna, setDna] = useState<CompanyDnaWire | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingDna, setLoadingDna] = useState(true);
  const [values, setValues] = useState<DnaReviewValues>({});
  const baselineRef = useRef<DnaReviewValues>({});
  const [editedIds, setEditedIds] = useState<Set<string>>(() => new Set());
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialized) void initialize();
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized || !user || user.is_anonymous) return;
    let cancelled = false;
    setLoadingDna(true);
    setLoadError(null);
    void fetchCompanyDna()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setLoadError(error);
          const initial = initialDnaReviewValues(null, onboardingData);
          baselineRef.current = initial;
          setValues(initial);
          return;
        }
        setDna(data ?? null);
        const initial = initialDnaReviewValues(data ?? null, onboardingData);
        baselineRef.current = initial;
        setValues(initial);
      })
      .finally(() => {
        if (!cancelled) setLoadingDna(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialized, user, onboardingData]);

  const orgMismatch =
    Boolean(orgIdParam && profile?.organization_id && orgIdParam !== profile.organization_id);

  const sections = useMemo(() => groupReviewFieldsBySection(DNA_REVIEW_FIELD_DEFS), []);

  const handleFieldChange = useCallback((fieldId: string, next: string) => {
    setValues((prev) => ({ ...prev, [fieldId]: next }));
    setEditedIds((prev) => {
      const baseline = baselineRef.current[fieldId] ?? '';
      const nextSet = new Set(prev);
      if (next.trim() !== baseline.trim()) nextSet.add(fieldId);
      else nextSet.delete(fieldId);
      return nextSet;
    });
  }, []);

  const handleConfirm = useCallback(async () => {
    if (confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      const patch = buildDnaPatchFromReviewValues(values, baselineRef.current);
      if (Object.keys(patch).length > 0) {
        const { error } = await patchCompanyDna(patch);
        if (error) throw new Error(error);
      }
      const result = await acknowledgeDnaReview();
      router.replace(teamOnboardingStep10Path(result));
    } catch (e) {
      setConfirmError(e instanceof Error ? e.message : 'Could not save your review. Please try again.');
      setConfirmBusy(false);
    }
  }, [confirmBusy, values, router]);

  const bootLoading = !initialized || (loadingDna && !loadError);
  const bootProgress = useSimulatedProgress(bootLoading);

  if (!initialized || user?.is_anonymous) {
    return (
      <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
        <ProgressLoadingState
          title="Loading review…"
          label="Preparing your workspace"
          pct={bootProgress}
          className="min-h-0 flex-1"
        />
      </div>
    );
  }

  if (bootLoading) {
    return (
      <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
        <div className="fixed left-0 right-0 top-0 z-[3] bg-[color:var(--bg)] px-4 sm:pl-6 sm:pr-28">
          <OnboardingTopProgress
            fullWidthBar
            currentStep={9}
            totalSteps={ONBOARDING_FLOW_TOTAL_STEPS}
            label="Review Company DNA"
          />
        </div>
        <ProgressLoadingState
          title="Loading extracted fields…"
          label="Pulling from your documents"
          pct={bootProgress}
          className="min-h-0 flex-1"
        />
      </div>
    );
  }

  return (
    <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
      <div className="fixed left-0 right-0 top-0 z-[3] bg-[color:var(--bg)] px-4 sm:pl-6 sm:pr-28">
        <OnboardingTopProgress
          fullWidthBar
          currentStep={9}
          totalSteps={ONBOARDING_FLOW_TOTAL_STEPS}
          label="Review Company DNA"
        />
      </div>

      <div className={cn(contentWrap, 'justify-start overflow-y-auto')}>
        <div className={cn('mx-auto w-full flex flex-col gap-5 py-2', ONBOARDING_CONTENT_MAX_W)}>
          <OnboardingPageHeader
            title="Review your Company DNA"
            description="We extracted the following from your documents. Edit anything that needs correction, then confirm to finish setup."
          />

          {orgMismatch ? (
            <p className="text-[13px] text-amber-600" role="alert">
              This review link is for a different organization. Sign in with the account that completed setup.
            </p>
          ) : null}

          {loadError ? (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-[13px] text-[color:var(--t2)]">
              Could not load live DNA ({loadError}). Showing saved onboarding answers — you can still edit and confirm.
            </p>
          ) : null}

          {flaggedLabels.size > 0 ? (
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              Fields marked <strong className="font-medium text-amber-700 dark:text-amber-500">Needs info</strong>{' '}
              were missing after your last upload. Fill or confirm them before continuing.
            </p>
          ) : null}

          <div className={cn(onbCardShell, 'flex flex-col overflow-hidden rounded-2xl')}>
            <div className="max-h-[min(62vh,640px)] overflow-y-auto px-5 py-6 sm:px-8 sm:py-7">
              <div className="space-y-8">
                {sections.map((section) => (
                  <section key={section.title}>
                    <h2 className="mb-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                      {section.title}
                    </h2>
                    <div className="space-y-3">
                      {section.fields.map((def) => (
                        <ReviewFieldRow
                          key={def.id}
                          def={def}
                          value={values[def.id] ?? ''}
                          status={fieldGapStatus(def, values[def.id] ?? '', flaggedLabels, editedIds)}
                          onChange={(next) => handleFieldChange(def.id, next)}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </div>

            <OnboardingCardFooter>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[12px] text-[color:var(--t2)]">
                  Step 9 of {ONBOARDING_FLOW_TOTAL_STEPS} · Required before entering your workspace
                </p>
                <div className="flex flex-col gap-2 sm:items-end">
                  {confirmError ? (
                    <p className="text-[12px] text-red-600" role="alert">
                      {confirmError}
                    </p>
                  ) : null}
                  <Button
                    type="button"
                    size="lg"
                    disabled={confirmBusy || orgMismatch}
                    onClick={() => void handleConfirm()}
                    className={cn(onbStepPrimaryBtn, 'rounded-xl')}
                  >
                    {confirmBusy ? (
                      <>
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
                        Saving…
                      </>
                    ) : (
                      <>
                        Confirm and continue
                        <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </OnboardingCardFooter>
          </div>
        </div>
      </div>
    </div>
  );
}
