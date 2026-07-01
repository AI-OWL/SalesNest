'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, ChevronLeft, Loader2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { acknowledgeDnaReview } from '@/lib/onboardingDnaReview';
import { profileNeedsDnaReview } from '@/lib/auth/dnaReviewPending';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { parseGapReportFromProfile } from '@/lib/onboardingGapReport';
import { fetchCompanyDna, patchCompanyDna } from '@/lib/api/companyDna';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';
import { onbCardShell, onbInputCls, onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';
import {
  DNA_REVIEW_FIELD_DEFS,
  buildDnaPatchFromReviewValues,
  fieldGapStatus,
  flaggedLabelsFromGapReport,
  groupReviewFieldsByUploadSection,
  initialDnaReviewValues,
  testDnaReviewValues,
  type DnaReviewFieldDef,
  type DnaReviewValues,
} from '@/features/onboarding/teamDnaReviewFields';
import { TEAM_DOCUMENT_UPLOAD_SECTION_COUNT } from '@/features/onboarding/teamDocumentUploadSections';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

const shell =
  'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]';
const contentWrap =
  'mx-auto flex min-h-0 w-full min-w-0 max-w-6xl flex-1 flex-col overflow-hidden px-4 pb-6 pt-[max(3.5rem,env(safe-area-inset-top))] sm:px-6';
const REVIEW_CONTENT_MAX_W = 'max-w-4xl';

const reviewBackBtnCls =
  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]';

function ReviewBackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={reviewBackBtnCls} aria-label="Back">
      <ChevronLeft className="h-5 w-5" aria-hidden />
    </button>
  );
}

function FieldStatus({ status }: { status: ReturnType<typeof fieldGapStatus> }) {
  if (!status || status === 'confirmed') return null;
  if (status === 'needs_attention') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
        <AlertCircle className="h-3 w-3" aria-hidden />
        Needs input
      </span>
    );
  }
  return <span className="shrink-0 text-[11px] font-medium text-[color:var(--onb-blue)]">Edited</span>;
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
  const needsAttention = status === 'needs_attention';

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={`dna-review-${def.id}`} className="text-[13px] font-medium text-[color:var(--t1)]">
          {def.label}
        </label>
        <FieldStatus status={status} />
      </div>
      <InputTag
        id={`dna-review-${def.id}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={def.placeholder}
        rows={def.multiline ? 3 : undefined}
        className={cn(
          onbInputCls(false),
          def.multiline ? 'min-h-[4.5rem] resize-y py-2.5' : 'h-10 py-2',
          'text-[14px]',
          needsAttention && 'border-amber-500/35 focus-visible:ring-amber-500/25',
        )}
      />
    </div>
  );
}

function ReviewCallout({
  tone,
  children,
}: {
  tone: 'info' | 'warn';
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border px-4 py-3 text-[13px] leading-relaxed',
        tone === 'warn'
          ? 'border-amber-500/25 bg-amber-500/[0.04] text-[color:var(--t2)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)]/50 text-[color:var(--t2)]',
      )}
    >
      {children}
    </div>
  );
}

export type TeamOnboardingReviewStepProps = {
  /** In-flow step 4 of the `?test=1` UI walkthrough (no route change). */
  embeddedTestMode?: boolean;
  onTestComplete?: () => void;
  onTestBack?: () => void;
};

export function TeamOnboardingReviewStep({
  embeddedTestMode = false,
  onTestComplete,
  onTestBack,
}: TeamOnboardingReviewStepProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, user, role, initialize, initialized } = useAuthStore();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();

  const orgIdParam = searchParams.get('org')?.trim() || '';
  const isTestMode = embeddedTestMode || searchParams.get('test') === '1';
  const onboardingData = profile?.onboarding_data as Record<string, unknown> | undefined;
  const gapReport = useMemo(() => parseGapReportFromProfile(onboardingData), [onboardingData]);
  const flaggedLabels = useMemo(() => flaggedLabelsFromGapReport(gapReport), [gapReport]);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingDna, setLoadingDna] = useState(true);
  const [values, setValues] = useState<DnaReviewValues>({});
  const baselineRef = useRef<DnaReviewValues>({});
  const [editedIds, setEditedIds] = useState<Set<string>>(() => new Set());
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    if (embeddedTestMode) {
      const initial = testDnaReviewValues();
      baselineRef.current = initial;
      setValues(initial);
      setLoadingDna(false);
      setLoadError(null);
      return;
    }
    if (!initialized) void initialize();
  }, [embeddedTestMode, initialized, initialize]);

  useEffect(() => {
    if (isTestMode || !initialized || !profile) return;
    if (!profileNeedsDnaReview(profile)) {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [isTestMode, initialized, profile, role, router]);

  useEffect(() => {
    if (embeddedTestMode) return;
    if (!initialized) return;
    if (isTestMode) {
      const initial = testDnaReviewValues();
      baselineRef.current = initial;
      setValues(initial);
      setLoadingDna(false);
      setLoadError(null);
      return;
    }
    if (!user || user.is_anonymous) return;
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
  }, [initialized, user, onboardingData, isTestMode, embeddedTestMode]);

  const orgMismatch =
    Boolean(orgIdParam && profile?.organization_id && orgIdParam !== profile.organization_id);

  const uploadSections = useMemo(() => groupReviewFieldsByUploadSection(DNA_REVIEW_FIELD_DEFS), []);

  const needsAttentionCount = useMemo(
    () =>
      DNA_REVIEW_FIELD_DEFS.filter(
        (def) =>
          fieldGapStatus(def, values[def.id] ?? '', flaggedLabels, editedIds) === 'needs_attention',
      ).length,
    [values, flaggedLabels, editedIds],
  );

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

  const handleBack = useCallback(() => {
    if (embeddedTestMode && onTestBack) {
      onTestBack();
      return;
    }
    if (isTestMode) {
      router.push('/onboarding/team?test=1');
      return;
    }
    router.push('/onboarding/team');
  }, [embeddedTestMode, onTestBack, isTestMode, router]);

  const handleConfirm = useCallback(async () => {
    if (confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (isTestMode) {
        if (onTestComplete) onTestComplete();
        else router.push('/onboarding?test=1');
        return;
      }
      const patch = buildDnaPatchFromReviewValues(values, baselineRef.current);
      if (Object.keys(patch).length > 0) {
        const { error } = await patchCompanyDna(patch);
        if (error) throw new Error(error);
      }
      await acknowledgeDnaReview();
      router.replace(defaultAppHomeForRole(role));
    } catch (e) {
      setConfirmError(e instanceof Error ? e.message : 'Could not save your review. Please try again.');
      setConfirmBusy(false);
    }
  }, [confirmBusy, values, router, isTestMode, role, onTestComplete]);

  const bootLoading = embeddedTestMode
    ? false
    : isTestMode
      ? !initialized
      : !initialized || user?.is_anonymous || (loadingDna && !loadError);
  const reviewAllowed = isTestMode || Boolean(profile && profileNeedsDnaReview(profile));

  const sectionCountLabel = `${TEAM_DOCUMENT_UPLOAD_SECTION_COUNT} document topics`;

  const reviewBody = (
    <div className={cn('mx-auto flex w-full flex-col gap-5 py-2', REVIEW_CONTENT_MAX_W)}>
      <OnboardingPageHeader
        title="Review what we extracted"
        description={
          isTestMode
            ? `Preview of the review screen — sample data from ${sectionCountLabel}.`
            : `We pulled the following from your ${sectionCountLabel}. Edit anything that looks wrong, then confirm to open your dashboard.`
        }
      />

      {!isTestMode && orgMismatch ? (
        <ReviewCallout tone="warn">
          This review link is for a different organization. Sign in with the account that completed setup.
        </ReviewCallout>
      ) : null}

      {!isTestMode && loadError ? (
        <ReviewCallout tone="warn">
          Could not load live DNA ({loadError}). Showing saved onboarding answers — you can still edit and confirm.
        </ReviewCallout>
      ) : null}

      {!isTestMode && needsAttentionCount > 0 ? (
        <ReviewCallout tone="warn">
          {needsAttentionCount === 1
            ? '1 field still needs input from your last upload.'
            : `${needsAttentionCount} fields still need input from your last upload.`}
        </ReviewCallout>
      ) : null}

      <div
        className={cn(
          onbCardShell,
          'flex flex-col overflow-hidden rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.08)]',
        )}
      >
        <div
          className={cn(
            'overflow-y-auto px-7 py-7 sm:px-9 sm:py-8',
            embeddedTestMode ? 'max-h-[min(62vh,640px)]' : 'max-h-[min(68vh,720px)]',
          )}
        >
          <div className="space-y-10">
            {uploadSections.map((group, index) => {
              const Icon = group.section.icon;
              return (
                <section
                  key={group.section.id}
                  className={cn(index > 0 && 'border-t border-[color:var(--line)] pt-8')}
                >
                  <div className="mb-5 flex gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--onb-blue)]">
                      <Icon className="h-[18px] w-[18px]" aria-hidden />
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <h2 className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">
                        {group.section.title}
                      </h2>
                      <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
                        {group.section.description}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-5">
                    {group.fields.map((def) => (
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
              );
            })}
          </div>
        </div>

        <OnboardingCardFooter>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
              {isTestMode ? 'End of UI preview.' : 'Confirming saves your edits and completes setup.'}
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
                disabled={confirmBusy || (!isTestMode && orgMismatch)}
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
                    {isTestMode ? 'Finish preview' : 'Confirm and open dashboard'}
                    <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                  </>
                )}
              </Button>
            </div>
          </div>
        </OnboardingCardFooter>
      </div>
    </div>
  );

  if (bootLoading || (!isTestMode && initialized && profile && !reviewAllowed)) {
    if (embeddedTestMode) return null;
    return (
      <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
        <RouteMorphLoading label="Loading review…" variant="embedded" />
      </div>
    );
  }

  if (embeddedTestMode) {
    return (
      <div className="w-full shrink-0">
        <div className="mb-4 flex items-center">
          <ReviewBackButton onClick={handleBack} />
        </div>
        {reviewBody}
      </div>
    );
  }

  return (
    <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
      <div className="fixed left-0 right-0 top-0 z-[3] bg-[color:var(--bg)] px-4 pt-[max(0.625rem,env(safe-area-inset-top))] sm:pl-6 sm:pr-28">
        <ReviewBackButton onClick={handleBack} />
      </div>
      <div className={cn(contentWrap, 'justify-start overflow-y-auto')}>{reviewBody}</div>
    </div>
  );
}
