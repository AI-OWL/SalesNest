'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { selectOnboardingPath, saveTeamOnboardingDraft } from '@/lib/onboardingComplete';
import { getTeamOnboardingDraft, parseTeamUploadMode } from '@/lib/teamOnboardingPersistence';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';
import { OnboardingTopProgress } from '@/app/onboarding/components/OnboardingTopProgress';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import {
  TeamDocumentUploadStep,
  createEmptySectionUploadFiles,
  createEmptySectionUploadNotes,
  type SectionUploadFiles,
  type SectionUploadNotes,
} from '@/features/onboarding/TeamDocumentUploadStep';
import { TeamOnboardingAnalysisStep } from '@/features/onboarding/TeamOnboardingAnalysisStep';
import type { TeamUploadMode } from '@/features/onboarding/TeamUploadModeSelector';
import { dnaPctFromGapReport } from '@/features/onboarding/buildOnboardingDnaGapHints';
import { TeamOnboardingLegalStep } from '@/features/onboarding/TeamOnboardingLegalStep';
import { TeamOnboardingProcessingStep } from '@/features/onboarding/TeamOnboardingProcessingStep';
import { TeamOnboardingReviewStep } from '@/features/onboarding/TeamOnboardingReviewStep';
import { OnboardingRagProgress } from '@/features/onboarding/rag/OnboardingRagProgress';
import { useOnboardingRagIngest } from '@/features/onboarding/rag/useOnboardingRagIngest';
import { getRagSessionDocuments } from '@/features/onboarding/rag/onboardingRagApi';
import { getOnboardingRagSessionId } from '@/features/onboarding/rag/onboardingRagSession';
import {
  firstGapTabIndex,
  incompleteSectionIdSet,
  parseGapReportFromProfile,
  parseGapSectionIdsParam,
} from '@/lib/onboardingGapReport';
import {
  buildFileSectionMap,
  buildSectionNotesMap,
  hydrateSectionFilesFromDocuments,
  mergeHydratedSectionFiles,
} from '@/lib/onboardingResumeHydration';
import {
  buildIngestNotes,
  combineSectionNotes,
  flattenSectionFiles,
  submitSimplifiedTeamOnboarding,
  waitForRagAutofill,
} from '@/features/onboarding/simplifiedTeamOnboardingSubmit';
import { waitForCompanyDnaHealth } from '@/features/onboarding/waitForCompanyDnaHealth';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import type { TeamDocumentUploadSectionId } from '@/features/onboarding/teamDocumentUploadSections';

const TOTAL_STEPS = 3;
const TEST_TOTAL_STEPS = 4;

const STEP_LABELS = [
  'Upload documents',
  'Analyze documents',
  'Review & confirm',
] as const;

const TEST_STEP_LABELS = [
  'Upload documents',
  'Analyze documents',
  'Review & confirm',
  'Review workspace',
] as const;

type ResumePhase = 'upload' | 'legal' | 'processing';

const shell =
  'fixed inset-0 z-[1] flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]';
const headerSlot =
  'shrink-0 border-b border-[color:var(--line)] bg-[color:var(--bg)]/95 px-4 pb-2.5 pt-[max(0.375rem,env(safe-area-inset-top))] backdrop-blur-sm sm:px-6 sm:pr-28';
const mainScroll =
  'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-5';
const stepShell = 'flex w-full flex-col';

function extractDomainFromEmail(email: string): string | null {
  const at = email.lastIndexOf('@');
  if (at < 0) return null;
  const domain = email.slice(at + 1).trim().toLowerCase();
  return domain || null;
}

function companyGuessFromDomain(domain: string): string {
  const base = domain.split('.')[0] ?? domain;
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

const PERSONAL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'live.com',
  'me.com',
]);

export function SimplifiedTeamOnboardingFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isTestFlow = searchParams.get('test') === '1';
  const isResumeFlow = searchParams.get('resume') === '1';
  const onboardingEntryPath = isTestFlow ? '/onboarding?test=1' : '/onboarding';
  const { user, profile, role, initialize, initialized, signInAnonymously } = useAuthStore();
  const onboardingStore = useOnboardingStore();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();
  const { startIngest: startRagIngest, state: ragIngestState } = useOnboardingRagIngest();

  const resumeSessionId = useMemo(() => {
    const fromUrl = searchParams.get('session')?.trim();
    if (fromUrl) return fromUrl;
    const od = profile?.onboarding_data as Record<string, unknown> | undefined;
    const fromProfile = od?.rag_session_id;
    return typeof fromProfile === 'string' ? fromProfile.trim() : '';
  }, [searchParams, profile?.onboarding_data]);

  const gapSectionIds = useMemo(() => {
    const fromUrl = parseGapSectionIdsParam(searchParams.get('gaps'));
    if (fromUrl.size) return fromUrl;
    const od = profile?.onboarding_data as Record<string, unknown> | undefined;
    return incompleteSectionIdSet(parseGapReportFromProfile(od));
  }, [searchParams, profile?.onboarding_data]);

  const [uploadMode, setUploadMode] = useState<TeamUploadMode>('sections');
  const uploadModeHydratedRef = useRef(false);

  useEffect(() => {
    if (uploadModeHydratedRef.current || isTestFlow || !profile) return;
    const draft = getTeamOnboardingDraft(profile as Record<string, unknown>);
    const saved = parseTeamUploadMode(draft);
    if (saved) setUploadMode(saved);
    uploadModeHydratedRef.current = true;
  }, [profile, isTestFlow]);

  const handleUploadModeChange = useCallback(
    (mode: TeamUploadMode) => {
      setUploadMode(mode);
      if (isTestFlow || !user || user.is_anonymous) return;
      void saveTeamOnboardingDraft({ upload_mode: mode }).catch(() => {});
    },
    [isTestFlow, user],
  );

  const [step, setStep] = useState(0);
  const [resumePhase, setResumePhase] = useState<ResumePhase>('upload');
  const [sectionFiles, setSectionFiles] = useState<SectionUploadFiles>(() => createEmptySectionUploadFiles());
  const [sectionNotes, setSectionNotes] = useState<SectionUploadNotes>(() => createEmptySectionUploadNotes());
  const [uploadConfirmed, setUploadConfirmed] = useState(false);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [visitedTabIndices, setVisitedTabIndices] = useState<Set<number>>(() => new Set([0]));
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [backgroundStatus, setBackgroundStatus] = useState<'running' | 'complete' | 'error'>('running');
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const [resumeHydrated, setResumeHydrated] = useState(false);
  const [pipelineBusy, setPipelineBusy] = useState(false);
  const [analysisDnaPct, setAnalysisDnaPct] = useState(0);
  const [analysisGapReport, setAnalysisGapReport] = useState<RagGapReport | null>(null);
  const [uploadGapSectionIds, setUploadGapSectionIds] = useState<Set<TeamDocumentUploadSectionId>>(
    () => new Set(),
  );

  const submitInFlightRef = useRef(false);
  const backgroundStartedRef = useRef(false);
  const workspacePrimedForEmailRef = useRef<string | null>(null);
  const [teamFlowReady, setTeamFlowReady] = useState(false);

  const markTabVisited = useCallback((index: number) => {
    setVisitedTabIndices((prev) => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });
  }, []);

  const handleFlowBack = useCallback(() => {
    if (!isTestFlow && step >= 2) return;
    if (step > 0) {
      setStep((s) => s - 1);
      return;
    }
    router.push(onboardingEntryPath);
  }, [router, step, onboardingEntryPath, isTestFlow]);

  useEffect(() => {
    if (!initialized) initialize();
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized || !isTestFlow || user) return;
    void signInAnonymously();
  }, [initialized, isTestFlow, user, signInAnonymously]);

  useEffect(() => {
    if (!initialized) return;

    onboardingStore.setPath('team');
    onboardingStore.setHatchEnabled(true);
    onboardingStore.setConnectionMethod('manual');
    onboardingStore.setLeadAcquisitionMethods(['Outbound Prospecting']);

    if (user && !user.is_anonymous && !isTestFlow) {
      void selectOnboardingPath('team').catch(() => {});

      const em = user.email ?? '';
      if (workspacePrimedForEmailRef.current !== em) {
        workspacePrimedForEmailRef.current = em;
        const domain = extractDomainFromEmail(em);
        if (domain && !PERSONAL_DOMAINS.has(domain)) {
          if (!onboardingStore.organizationName.trim()) {
            onboardingStore.setOrganizationName(companyGuessFromDomain(domain));
          }
          if (!onboardingStore.teamCompanyWebsite.trim()) {
            onboardingStore.setTeamCompanyWebsite(`https://${domain}`);
          }
        }
      }
    }

    setTeamFlowReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zustand setters stable; gate on auth snapshot
  }, [initialized, initialize, user]);

  useEffect(() => {
    if (isResumeFlow) return;
    const params = searchParams.toString();
    if (!params || params === 'test=1') return;
    const next = isTestFlow ? '/onboarding/team?test=1' : '/onboarding/team';
    router.replace(next, { scroll: false });
  }, [router, searchParams, isTestFlow, isResumeFlow]);

  useEffect(() => {
    if (!isResumeFlow || gapSectionIds.size === 0) return;
    setActiveTabIndex(firstGapTabIndex(gapSectionIds));
  }, [isResumeFlow, gapSectionIds]);

  useEffect(() => {
    if (!isResumeFlow || resumeHydrated) return;
    const sessionId =
      resumeSessionId ||
      (profile?.onboarding_data as Record<string, unknown> | undefined)?.rag_session_id?.toString() ||
      getOnboardingRagSessionId();
    let cancelled = false;
    void getRagSessionDocuments(String(sessionId)).then((docs) => {
      if (cancelled || !docs.length) {
        if (!cancelled) setResumeHydrated(true);
        return;
      }
      const hydrated = hydrateSectionFilesFromDocuments(docs);
      setSectionFiles((prev) => mergeHydratedSectionFiles(prev, hydrated));
      setResumeHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isResumeFlow, resumeHydrated, resumeSessionId, profile?.onboarding_data]);

  const startIngestWithSections = useCallback(
    (files: File[], notes: string, sessionId?: string) => {
      const fileSections = buildFileSectionMap(sectionFiles);
      const sectionNotesMap = buildSectionNotesMap(sectionNotes);
      return startRagIngest(files, { notes, sessionId, fileSections, sectionNotes: sectionNotesMap });
    },
    [sectionFiles, sectionNotes, startRagIngest],
  );

  const runBackgroundSetup = useCallback(async () => {
    if (isTestFlow) {
      setBackgroundStatus('complete');
      setAnalysisDnaPct(85);
      return;
    }
    try {
      const files = flattenSectionFiles(sectionFiles);
      const notes = buildIngestNotes(sectionFiles, sectionNotes);
      const combinedNotes = combineSectionNotes(sectionNotes);
      onboardingStore.setTeamExtraNotes(combinedNotes);

      const isAnonymous = !user || user.is_anonymous;
      if (isAnonymous) {
        throw new Error('Sign in required to complete setup.');
      }

      let ragSessionId: string | null = getOnboardingRagSessionId();
      let ragMap = null;

      if (files.length || notes.trim()) {
        const ingestResult = await startIngestWithSections(files, notes, ragSessionId);
        if (!ingestResult) {
          throw new Error('Could not start document processing. Check your connection and try again.');
        }
        ragSessionId = ingestResult.sessionId;
        ragMap = await waitForRagAutofill(ingestResult.jobId, ingestResult.sessionId, {
          timeoutMs: 180_000,
        });
        if (!ragMap) {
          throw new Error('Document analysis timed out. Please try again.');
        }
        if (ragMap.status === 'failed') {
          throw new Error('Document analysis failed. Try a different file format or add notes.');
        }
      }

      const storeSnapshot = useOnboardingStore.getState();
      await submitSimplifiedTeamOnboarding({
        store: {
          organizationName: storeSnapshot.organizationName,
          industry: storeSnapshot.industry,
          whatSelling: storeSnapshot.whatSelling,
          teamSize: storeSnapshot.teamSize,
          teamCompanyWebsite: storeSnapshot.teamCompanyWebsite,
          teamExtraNotes: storeSnapshot.teamExtraNotes,
        },
        sectionFiles,
        sectionNotes,
        email: user?.email,
        ragSessionId,
        ragMap,
      });

      await useAuthStore.getState().fetchProfile({ force: true });
      const refreshedProfile = useAuthStore.getState().profile;
      const od = refreshedProfile?.onboarding_data as Record<string, unknown> | undefined;
      const gapFromProfile = parseGapReportFromProfile(od);
      const gapReport = gapFromProfile ?? ragMap?.gap_report ?? null;

      const health = await waitForCompanyDnaHealth({ timeoutMs: 90_000 });
      const dnaPct =
        typeof gapReport?.dna_pct === 'number' && gapReport.dna_pct > 0
          ? Math.round(gapReport.dna_pct)
          : health.overall;

      setAnalysisGapReport(
        gapReport
          ? { ...gapReport, dna_pct: dnaPct, scoring_mode: gapReport.scoring_mode ?? 'dna_health' }
          : null,
      );
      setAnalysisDnaPct(dnaPct);
      if (gapReport) {
        setUploadGapSectionIds(incompleteSectionIdSet(gapReport));
      }

      try {
        useOnboardingStore.getState().reset();
      } catch {
        /* ignore */
      }
      setBackgroundStatus('complete');
    } catch (e) {
      setBackgroundError(
        e instanceof Error ? e.message : 'Could not complete setup. Please try again.',
      );
      setBackgroundStatus('error');
      backgroundStartedRef.current = false;
    }
  }, [user, sectionFiles, sectionNotes, onboardingStore, startIngestWithSections, isTestFlow]);

  const runResumeBackgroundIngest = useCallback(async () => {
    try {
      const files = flattenSectionFiles(sectionFiles);
      const notes = buildIngestNotes(sectionFiles, sectionNotes);
      const sessionId = resumeSessionId || getOnboardingRagSessionId();
      if (files.length || notes.trim()) {
        const result = await startIngestWithSections(files, notes, sessionId);
        if (!result) {
          throw new Error('Could not start document processing. Please try again.');
        }
      }
      // Gap outcome (review vs another gap email) is delivered by email after RAG completes.
      setBackgroundStatus('complete');
    } catch (e) {
      setBackgroundError(
        e instanceof Error ? e.message : 'Could not process your updates. Please try again.',
      );
      setBackgroundStatus('error');
      backgroundStartedRef.current = false;
    }
  }, [sectionFiles, sectionNotes, resumeSessionId, startIngestWithSections]);

  const handleUploadContinue = useCallback(() => {
    const isAnonymous = !user || user.is_anonymous;
    if (isAnonymous && !isTestFlow) {
      router.replace(`/auth/login?redirect=${encodeURIComponent('/onboarding/team')}`);
      return;
    }
    if (pipelineBusy || submitInFlightRef.current) return;

    setStep(1);
    setBackgroundError(null);
    setBackgroundStatus('running');
    setAnalysisDnaPct(0);
    setAnalysisGapReport(null);
    backgroundStartedRef.current = true;
    submitInFlightRef.current = true;
    setPipelineBusy(true);
    void runBackgroundSetup().finally(() => {
      submitInFlightRef.current = false;
      setPipelineBusy(false);
    });
  }, [user, router, isTestFlow, runBackgroundSetup, pipelineBusy]);

  const effectiveDnaPct = useMemo(() => {
    if (analysisDnaPct > 0) return analysisDnaPct;
    return dnaPctFromGapReport(analysisGapReport ?? ragIngestState.gapReport);
  }, [analysisDnaPct, analysisGapReport, ragIngestState.gapReport]);

  const dnaReady = effectiveDnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;

  const handleAnalysisContinue = useCallback(() => {
    if (isTestFlow) {
      setStep(3);
      return;
    }
    if (!dnaReady) return;
    setStep(2);
    setLegalAccepted(false);
  }, [isTestFlow, dnaReady]);

  const handleAddMoreInfo = useCallback(() => {
    backgroundStartedRef.current = false;
    submitInFlightRef.current = false;
    setBackgroundStatus('running');
    setPipelineBusy(false);
    setStep(0);
    setUploadConfirmed(false);
    if (uploadGapSectionIds.size > 0) {
      setActiveTabIndex(firstGapTabIndex(uploadGapSectionIds));
    }
  }, [uploadGapSectionIds]);

  const handleResumeConsentSubmit = useCallback(() => {
    const isAnonymous = !user || user.is_anonymous;
    if (isAnonymous) {
      const returnTo = `/onboarding/team?${searchParams.toString()}`;
      router.replace(`/auth/login?redirect=${encodeURIComponent(returnTo)}`);
      return;
    }

    setResumePhase('processing');
    setBackgroundStatus('running');
    setBackgroundError(null);

    if (backgroundStartedRef.current || submitInFlightRef.current) return;

    backgroundStartedRef.current = true;
    submitInFlightRef.current = true;
    void runResumeBackgroundIngest().finally(() => {
      submitInFlightRef.current = false;
    });
  }, [user, router, searchParams, runResumeBackgroundIngest]);

  const handleRetryBackgroundSetup = useCallback(() => {
    if (submitInFlightRef.current) return;

    backgroundStartedRef.current = true;
    submitInFlightRef.current = true;
    setBackgroundStatus('running');
    setBackgroundError(null);
    const runner = isResumeFlow ? runResumeBackgroundIngest : runBackgroundSetup;
    void runner().finally(() => {
      submitInFlightRef.current = false;
    });
  }, [runBackgroundSetup, runResumeBackgroundIngest, isResumeFlow]);

  const handleResumeUploadContinue = useCallback(() => {
    setResumePhase('legal');
    setLegalAccepted(false);
  }, []);

  const handleTestReviewComplete = useCallback(() => {
    router.push('/onboarding?test=1');
  }, [router]);

  const handleTestReviewBack = useCallback(() => {
    setStep(1);
  }, []);

  const bootLoading = !initialized || !teamFlowReady;

  if (bootLoading) {
    return (
      <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
        <RouteMorphLoading label="Loading team setup…" variant="embedded" />
      </div>
    );
  }

  if (isResumeFlow) {
    return (
      <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
        {resumePhase !== 'processing' ? <OnboardingRagProgress state={ragIngestState} /> : null}
        <main className={mainScroll}>
          {resumePhase === 'upload' ? (
            <div className="w-full shrink-0">
              <TeamDocumentUploadStep
                sectionFiles={sectionFiles}
                onSectionFilesChange={setSectionFiles}
                sectionNotes={sectionNotes}
                onSectionNotesChange={setSectionNotes}
                confirmed={uploadConfirmed}
                onConfirmedChange={setUploadConfirmed}
                activeTabIndex={activeTabIndex}
                onActiveTabIndexChange={setActiveTabIndex}
                visitedTabIndices={visitedTabIndices}
                onTabVisited={markTabVisited}
                onContinue={handleResumeUploadContinue}
                resumeMode
                gapSectionIds={gapSectionIds}
              />
            </div>
          ) : null}

          {resumePhase === 'legal' ? (
            <div className={stepShell} key="resume-legal">
              <TeamOnboardingLegalStep
                email={user?.email}
                accepted={legalAccepted}
                onAcceptedChange={setLegalAccepted}
                onBack={() => setResumePhase('upload')}
                onContinue={handleResumeConsentSubmit}
                variant="reconfirm"
              />
            </div>
          ) : null}

          {resumePhase === 'processing' ? (
            <div className="w-full shrink-0" key="resume-processing">
              <TeamOnboardingProcessingStep
                email={user?.email}
                variant="resume"
                onClose={() => router.push('/onboarding/team/review')}
              />
            </div>
          ) : null}
        </main>
      </div>
    );
  }

  const analysisReady = backgroundStatus === 'complete' || isTestFlow;

  const mergedGapReport = analysisGapReport ?? ragIngestState.gapReport;

  const showProgressHeader = (isTestFlow && step <= 3) || (!isTestFlow && step < 3);

  return (
    <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
      {!isTestFlow && step < 2 ? <OnboardingRagProgress state={ragIngestState} /> : null}

      {showProgressHeader ? (
        <header className={headerSlot}>
          <OnboardingTopProgress
            onBack={isTestFlow ? (step > 0 ? handleFlowBack : undefined) : step >= 2 ? undefined : handleFlowBack}
            currentStep={step + 1}
            totalSteps={isTestFlow ? TEST_TOTAL_STEPS : TOTAL_STEPS}
            label={
              isTestFlow
                ? TEST_STEP_LABELS[Math.min(step, TEST_STEP_LABELS.length - 1)]
                : STEP_LABELS[Math.min(step, STEP_LABELS.length - 1)]
            }
          />
        </header>
      ) : null}

      <main className={mainScroll}>
        {step === 0 ? (
          <div className={stepShell} key="upload-step">
            <TeamDocumentUploadStep
              sectionFiles={sectionFiles}
              onSectionFilesChange={setSectionFiles}
              sectionNotes={sectionNotes}
              onSectionNotesChange={setSectionNotes}
              confirmed={uploadConfirmed}
              onConfirmedChange={setUploadConfirmed}
              activeTabIndex={activeTabIndex}
              onActiveTabIndexChange={setActiveTabIndex}
              visitedTabIndices={visitedTabIndices}
              onTabVisited={markTabVisited}
              onContinue={handleUploadContinue}
              uploadMode={uploadMode}
              onUploadModeChange={handleUploadModeChange}
              pipelineBusy={pipelineBusy}
              gapSectionIds={uploadGapSectionIds.size > 0 ? uploadGapSectionIds : undefined}
            />
          </div>
        ) : null}

        {step === 1 ? (
          <div className="w-full shrink-0" key="analysis-step">
            <TeamOnboardingAnalysisStep
              ragState={ragIngestState}
              setupComplete={backgroundStatus === 'complete' || isTestFlow}
              setupError={backgroundError}
              dnaPct={effectiveDnaPct}
              gapReport={mergedGapReport}
              dnaReady={dnaReady}
              onRetry={handleRetryBackgroundSetup}
              onContinue={handleAnalysisContinue}
              onAddMoreInfo={handleAddMoreInfo}
              canProceed={analysisReady && dnaReady}
            />
          </div>
        ) : null}

        {step === 2 && !isTestFlow ? (
          <div className="w-full shrink-0" key="review-step">
            <TeamOnboardingReviewStep
              embeddedInFlow
              gapReport={mergedGapReport}
              dnaPct={effectiveDnaPct}
              requireLegal
              legalAccepted={legalAccepted}
              onLegalAcceptedChange={setLegalAccepted}
              onAddMoreInfo={handleAddMoreInfo}
              enterAdminOnComplete
            />
          </div>
        ) : null}

        {step === 3 && isTestFlow ? (
          <div className="w-full shrink-0" key="test-review-step">
            <TeamOnboardingReviewStep
              embeddedTestMode
              onTestComplete={handleTestReviewComplete}
              onTestBack={handleTestReviewBack}
            />
          </div>
        ) : null}
      </main>
    </div>
  );
}
