'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { acknowledgeDnaReview, teamOnboardingStep10Path } from '@/lib/onboardingDnaReview';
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
  canConfirmDnaReview,
  fieldGapStatus,
  flaggedLabelsFromGapReport,
  groupReviewFieldsByUploadSection,
  initialDnaReviewValues,
  isFieldFlaggedMissing,
  sectionAllFieldsFilled,
  sectionOpenGapCount,
  testDnaReviewValues,
  type DnaReviewFieldDef,
  type DnaReviewValues,
} from '@/features/onboarding/teamDnaReviewFields';
import {
  TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX,
  TEAM_DOCUMENT_UPLOAD_SECTIONS,
} from '@/features/onboarding/teamDocumentUploadSections';
import { OnboardingDnaProgressPanel } from '@/features/onboarding/OnboardingDnaProgressPanel';
import { OnboardingConfirmRow } from '@/features/onboarding/onboardingStepChrome';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

const shell =
  'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]';
const contentWrap =
  'mx-auto flex min-h-0 w-full min-w-0 max-w-6xl flex-1 flex-col overflow-hidden px-4 pb-6 pt-[max(3.5rem,env(safe-area-inset-top))] sm:px-6';
const REVIEW_CONTENT_MAX_W = 'max-w-4xl';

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

function ReviewQuestionRow({
  def,
  value,
  status,
  flaggedMissing,
  onChange,
}: {
  def: DnaReviewFieldDef;
  value: string;
  status: ReturnType<typeof fieldGapStatus>;
  flaggedMissing: boolean;
  onChange: (next: string) => void;
}) {
  const InputTag = def.multiline ? 'textarea' : 'input';
  const needsAttention = status === 'needs_attention' || (flaggedMissing && !value.trim());
  const showMissingTag = flaggedMissing && !value.trim();

  return (
    <div className="space-y-2">
      <label htmlFor={`dna-review-${def.id}`} className="block text-[14px] font-medium leading-snug text-[color:var(--t1)]">
        {def.question}
      </label>
      <InputTag
        id={`dna-review-${def.id}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={def.placeholder}
        rows={def.multiline ? 4 : undefined}
        className={cn(
          onbInputCls(false),
          def.multiline ? 'min-h-[5rem] resize-y py-2.5' : 'h-10 py-2',
          'text-[14px]',
          needsAttention &&
            'border-[hsl(var(--destructive)/0.4)] bg-[hsl(var(--destructive)/0.06)] focus-visible:ring-[hsl(var(--destructive)/0.25)]',
        )}
      />
      {showMissingTag ? (
        <p className="text-[11px] font-medium text-[hsl(var(--destructive))]">
          We couldn&apos;t find this in your uploads. Add a quick answer here.
        </p>
      ) : status === 'updated' ? (
        <p className="text-[11px] font-medium text-[color:var(--onb-blue)]">Edited</p>
      ) : null}
    </div>
  );
}

export type TeamOnboardingReviewStepProps = {
  /** Gap report from profile or API — drives tab badges and missing-field highlights. */
  gapReport?: RagGapReport | null;
  /** Server DNA % — used for confirm gate baseline. */
  dnaPct?: number;
  /** In-flow step 4 of the `?test=1` UI walkthrough (no route change). */
  embeddedTestMode?: boolean;
  onTestComplete?: () => void;
  onTestBack?: () => void;
  /** Inline onboarding — show legal consent before confirm when DNA >= threshold. */
  requireLegal?: boolean;
  legalAccepted?: boolean;
  onLegalAcceptedChange?: (value: boolean) => void;
  /** Return to upload step to add missing documents. */
  onAddMoreInfo?: () => void;
  /** Inline team onboarding flow — skip dna_review_pending route gate. */
  embeddedInFlow?: boolean;
  /** After confirm, land on admin workspace instead of library create. */
  enterAdminOnComplete?: boolean;
};

export function TeamOnboardingReviewStep({
  gapReport: gapReportProp,
  dnaPct: dnaPctProp = 0,
  embeddedTestMode = false,
  onTestComplete,
  onTestBack,
  requireLegal = false,
  legalAccepted = false,
  onLegalAcceptedChange,
  onAddMoreInfo,
  embeddedInFlow = false,
  enterAdminOnComplete = false,
}: TeamOnboardingReviewStepProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, user, role, initialize, initialized } = useAuthStore();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();

  const orgIdParam = searchParams.get('org')?.trim() || '';
  const isTestMode = embeddedTestMode || searchParams.get('test') === '1';
  const onboardingData = profile?.onboarding_data as Record<string, unknown> | undefined;

  const gapReportFromProfile = useMemo(() => parseGapReportFromProfile(onboardingData), [onboardingData]);
  const gapReport = gapReportProp ?? gapReportFromProfile;
  const flaggedLabels = useMemo(() => flaggedLabelsFromGapReport(gapReport), [gapReport]);

  void onTestBack;

  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingDna, setLoadingDna] = useState(true);
  const [values, setValues] = useState<DnaReviewValues>({});
  const baselineRef = useRef<DnaReviewValues>({});
  const [editedIds, setEditedIds] = useState<Set<string>>(() => new Set());
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [liveDnaPct, setLiveDnaPct] = useState<number>(0);

  const uploadSections = useMemo(() => groupReviewFieldsByUploadSection(DNA_REVIEW_FIELD_DEFS), []);
  const activeGroup = uploadSections[activeTabIndex] ?? uploadSections[0];
  const activeSection = activeGroup?.section ?? TEAM_DOCUMENT_UPLOAD_SECTIONS[0];
  const ActiveIcon = activeSection.icon;
  const isLastTab = activeTabIndex >= TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX;

  const serverDnaPct = useMemo(() => {
    if (liveDnaPct > 0) return liveDnaPct;
    if (typeof dnaPctProp === 'number' && dnaPctProp > 0) return dnaPctProp;
    const fromReport = gapReport?.dna_pct;
    return typeof fromReport === 'number' ? fromReport : 0;
  }, [liveDnaPct, dnaPctProp, gapReport]);

  const dnaReady = serverDnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;
  const legalOk = !requireLegal || legalAccepted;

  const canConfirm =
    isTestMode || (canConfirmDnaReview(serverDnaPct, values, flaggedLabels) && legalOk);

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
    if (isTestMode || embeddedTestMode || embeddedInFlow || !initialized || !profile) return;
    if (!profileNeedsDnaReview(profile)) {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [isTestMode, embeddedTestMode, embeddedInFlow, initialized, profile, role, router]);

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
        const overall = data?.health_scores?.overall;
        if (typeof overall === 'number') setLiveDnaPct(Math.round(overall));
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

  const handleNextSection = useCallback(() => {
    if (activeTabIndex < TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX) {
      setActiveTabIndex((i) => i + 1);
    }
  }, [activeTabIndex]);

  const handleConfirm = useCallback(async () => {
    if (confirmBusy || (!isTestMode && !canConfirm)) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (isTestMode) {
        if (onTestComplete) onTestComplete();
        else router.push('/');
        return;
      }
      const patch = buildDnaPatchFromReviewValues(values, baselineRef.current);
      if (Object.keys(patch).length > 0) {
        const { error } = await patchCompanyDna(patch);
        if (error) throw new Error(error);
      }
      const result = await acknowledgeDnaReview();
      router.replace(
        enterAdminOnComplete
          ? defaultAppHomeForRole(role)
          : teamOnboardingStep10Path(result, defaultAppHomeForRole(role)),
      );
    } catch (e) {
      setConfirmError(e instanceof Error ? e.message : 'Could not save your review. Please try again.');
      setConfirmBusy(false);
    }
  }, [confirmBusy, canConfirm, values, router, isTestMode, role, onTestComplete, enterAdminOnComplete]);

  const bootLoading = embeddedTestMode
    ? false
    : isTestMode
      ? !initialized
      : !initialized || user?.is_anonymous || (loadingDna && !loadError);
  const reviewAllowed =
    isTestMode || embeddedInFlow || Boolean(profile && profileNeedsDnaReview(profile));

  const reviewBody = (
    <div className={cn('mx-auto flex w-full flex-col gap-5 py-2', REVIEW_CONTENT_MAX_W)}>
      <OnboardingPageHeader
        title="Review what we extracted"
        description={
          isTestMode
            ? undefined
            : 'We pulled answers from your uploads. Review each topic, fill any gaps, then confirm to open your dashboard.'
        }
      />

      <OnboardingDnaProgressPanel dnaPct={serverDnaPct} gapReport={gapReport} />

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

      <div
        className={cn(
          onbCardShell,
          'flex flex-col overflow-hidden rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.08)]',
        )}
      >
        <div className="shrink-0 border-b border-[color:var(--line)] px-6 pt-4 sm:px-9">
          <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]">
            Topics
          </p>
          <nav
            className="-mx-1 flex gap-1 overflow-x-auto pb-px"
            role="tablist"
            aria-label="Review sections"
          >
            {uploadSections.map((group, index) => {
              const isActive = index === activeTabIndex;
              const openGaps = sectionOpenGapCount(group.fields, values, flaggedLabels);
              const allFilled = sectionAllFieldsFilled(group.fields, values);
              return (
                <button
                  key={group.section.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTabIndex(index)}
                  className={cn(
                    'relative shrink-0 px-3 pb-3 pt-1 text-[13px] font-medium transition-colors',
                    isActive ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {group.section.shortLabel}
                  {openGaps > 0 ? (
                    <span className="ml-1.5 inline-flex min-w-[1.125rem] items-center justify-center rounded-full bg-[hsl(var(--destructive)/0.12)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[hsl(var(--destructive))]">
                      {openGaps}
                    </span>
                  ) : allFilled ? (
                    <CheckCircle2
                      className="ml-1 inline h-3.5 w-3.5 text-[hsl(var(--success))]"
                      aria-label="Complete"
                    />
                  ) : null}
                  {isActive ? (
                    <span
                      className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-[color:var(--onb-blue)]"
                      aria-hidden
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div
          className={cn(
            'overflow-y-auto px-6 py-5 sm:px-9 sm:py-6',
            embeddedTestMode ? 'max-h-[min(52vh,560px)]' : 'max-h-[min(58vh,640px)]',
          )}
          role="tabpanel"
          aria-labelledby={`review-tab-${activeSection.id}`}
        >
          <div className="mb-5 flex gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--onb-blue)]">
              <ActiveIcon className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <div className="min-w-0 pt-0.5">
              <h2 className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">
                {activeSection.title}
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
                {activeSection.description}
              </p>
            </div>
          </div>

          <div className="space-y-6">
            {activeGroup.fields.map((def) => (
              <ReviewQuestionRow
                key={def.id}
                def={def}
                value={values[def.id] ?? ''}
                status={fieldGapStatus(def, values[def.id] ?? '', flaggedLabels, editedIds)}
                flaggedMissing={isFieldFlaggedMissing(def, flaggedLabels)}
                onChange={(next) => handleFieldChange(def.id, next)}
              />
            ))}
          </div>
        </div>

        {requireLegal && dnaReady ? (
          <div className="border-t border-[color:var(--line)] px-6 py-5 sm:px-9">
            <OnboardingConfirmRow
              id="onb-review-legal"
              checked={legalAccepted}
              onCheckedChange={(v) => onLegalAcceptedChange?.(v)}
              plain
              title="I consent to SalesNest processing my documents"
              description="Your data stays yours, is not used for model training, and is handled securely. SalesNest uses AI for simulated practice and coaching based on your company materials."
            />
          </div>
        ) : null}

        <OnboardingCardFooter>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
              {isTestMode
                ? 'End of UI preview.'
                : dnaReady && legalOk
                  ? 'Your Company DNA is ready — confirm to finish setup and enter your workspace.'
                  : !dnaReady
                    ? `Company DNA must reach ${DNA_REVIEW_COMPLETENESS_THRESHOLD}% before you can enter. Add missing information below.`
                    : 'Accept the legal terms above to continue.'}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {confirmError ? (
                <p className="w-full text-[12px] text-[hsl(var(--destructive))] sm:w-auto" role="alert">
                  {confirmError}
                </p>
              ) : null}
              {!dnaReady && onAddMoreInfo ? (
                <Button type="button" variant="outline" size="lg" className="rounded-xl" onClick={onAddMoreInfo}>
                  Add more information
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={isLastTab}
                onClick={handleNextSection}
                className="rounded-xl"
              >
                Next section
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                size="lg"
                disabled={confirmBusy || (!isTestMode && (orgMismatch || !canConfirm))}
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
                    {isTestMode ? 'Finish preview' : dnaReady ? 'Enter workspace' : 'Confirm and continue'}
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
    return <div className="w-full shrink-0">{reviewBody}</div>;
  }

  return (
    <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
      <div className={cn(contentWrap, 'justify-start overflow-y-auto')}>{reviewBody}</div>
    </div>
  );
}
