'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { selectOnboardingPath, saveTeamOnboardingDraft, syncOnboardingDnaDisplay } from '@/lib/onboardingComplete';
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
import { dnaPctFromGapReport, resolveDisplayDnaPct } from '@/features/onboarding/buildOnboardingDnaGapHints';
import { TeamOnboardingProcessingStep } from '@/features/onboarding/TeamOnboardingProcessingStep';
import { TeamOnboardingReviewStep } from '@/features/onboarding/TeamOnboardingReviewStep';
import { OnboardingRagProgress } from '@/features/onboarding/rag/OnboardingRagProgress';
import { useOnboardingRagIngest } from '@/features/onboarding/rag/useOnboardingRagIngest';
import { UnreadableFilesNotice } from '@/features/onboarding/rag/UnreadableFilesNotice';
import { getRagJobStatus } from '@/features/onboarding/rag/onboardingRagApi';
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
import { TeamOnboardingWelcomeStep } from '@/features/onboarding/TeamOnboardingWelcomeStep';
import { acknowledgeDnaReview, markOnboardingCompleteClientProfile } from '@/lib/onboardingDnaReview';
import { profileNeedsDnaReview } from '@/lib/auth/dnaReviewPending';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { shouldSkipProductOnboarding } from '@/lib/repWorkspaceIntegrationsOnboarding';
import { ensureNewHireProgram } from '@/lib/library/ensureNewHireProgram';
import { companyDnaQueryKeys } from '@/lib/companyDnaQuery';
import { orgDisplayNameFromProfile, resolveOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { fetchCompanyDna } from '@/lib/api/companyDna';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';
import { submitOnboardingGapFill, type GapFillPhase } from '@/features/onboarding/submitOnboardingGapFill';
import type { OnboardingDnaGapField } from '@/features/onboarding/buildOnboardingDnaGapHints';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import {
  buildQuickAnswerList,
  type QuickAnswers,
  type TeamDocumentUploadSectionId,
} from '@/features/onboarding/teamDocumentUploadSections';
import { writeActiveUnitId } from '@/lib/auth/roles';
import { selectDealership } from '@/features/owner-portfolio/api';

const TOTAL_STEPS = 4;
const TEST_TOTAL_STEPS = 4;

const STEP_LABELS = [
  'Upload documents',
  'Analyze documents',
  'Review template',
  'Welcome',
] as const;

const TEST_STEP_LABELS = [
  'Upload documents',
  'Analyze documents',
  'Review & confirm',
  'Review workspace',
] as const;

type ResumePhase = 'upload' | 'processing';

export type SimplifiedTeamOnboardingFlowProps = {
  ownerUnitIds?: string[];
  ownerCopyShared?: boolean;
  onOwnerBack?: () => void;
};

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

export function SimplifiedTeamOnboardingFlow({
  ownerUnitIds: ownerUnitIdsProp,
  ownerCopyShared: ownerCopySharedProp,
  onOwnerBack,
}: SimplifiedTeamOnboardingFlowProps = {}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const isTestFlow = searchParams.get('test') === '1';
  const isResumeFlow = searchParams.get('resume') === '1';
  const ownerUnitIds = useMemo(() => {
    if (ownerUnitIdsProp?.length) return ownerUnitIdsProp.filter(Boolean);
    const raw = searchParams.get('units') ?? '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [searchParams, ownerUnitIdsProp]);
  const ownerCopyShared =
    ownerCopySharedProp ?? (searchParams.get('copy') === '1' && ownerUnitIds.length > 1);
  const ownerStoreMode = ownerUnitIds.length > 0;
  const currentOwnerUnitId = ownerUnitIds[0] ?? '';
  const onboardingEntryPath = isTestFlow
    ? '/onboarding?test=1'
    : ownerStoreMode
      ? '/onboarding/owner'
      : '/onboarding';
  const { user, profile, role, initialize, initialized, signInAnonymously } = useAuthStore();
  const onboardingStore = useOnboardingStore();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();
  const { startIngest: startRagIngest, state: ragIngestState, settleIngest } = useOnboardingRagIngest();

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
    if (ownerStoreMode) {
      setUploadMode('sections');
      uploadModeHydratedRef.current = true;
      return;
    }
    const draft = getTeamOnboardingDraft(profile as Record<string, unknown>);
    const saved = parseTeamUploadMode(draft);
    if (saved) setUploadMode(saved);
    uploadModeHydratedRef.current = true;
  }, [profile, isTestFlow, ownerStoreMode]);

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
  const [quickAnswers, setQuickAnswers] = useState<QuickAnswers>({});
  const [uploadConfirmed, setUploadConfirmed] = useState(false);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [visitedTabIndices, setVisitedTabIndices] = useState<Set<number>>(() => new Set([0]));
  const [backgroundStatus, setBackgroundStatus] = useState<'running' | 'complete' | 'error'>('running');
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const [resumeHydrated, setResumeHydrated] = useState(false);
  const [pipelineBusy, setPipelineBusy] = useState(false);
  const [pipelinePhase, setPipelinePhase] = useState<'extracting' | 'saving' | 'scoring' | null>(null);
  const [analysisDnaPct, setAnalysisDnaPct] = useState(0);
  const [analysisGapReport, setAnalysisGapReport] = useState<RagGapReport | null>(null);
  const [uploadGapSectionIds, setUploadGapSectionIds] = useState<Set<TeamDocumentUploadSectionId>>(
    () => new Set(),
  );

  const [welcomeBusy, setWelcomeBusy] = useState(false);
  const [organizationDisplayName, setOrganizationDisplayName] = useState('');
  const [welcomeCompanyDnaName, setWelcomeCompanyDnaName] = useState('');
  const [gapBusyFieldId, setGapBusyFieldId] = useState<string | null>(null);
  const [gapFillPhase, setGapFillPhase] = useState<GapFillPhase | null>(null);
  const [gapFillHasFiles, setGapFillHasFiles] = useState(false);
  const [resolvedGapFieldIds, setResolvedGapFieldIds] = useState<Set<string>>(() => new Set());
  const [gapFillError, setGapFillError] = useState<string | null>(null);
  const [gapFillNotice, setGapFillNotice] = useState<string | null>(null);

  const submitInFlightRef = useRef(false);
  const backgroundStartedRef = useRef(false);
  const workspacePrimedForEmailRef = useRef<string | null>(null);
  const welcomeOrgNameLockedRef = useRef(false);
  const [teamFlowReady, setTeamFlowReady] = useState(false);

  const markTabVisited = useCallback((index: number) => {
    setVisitedTabIndices((prev) => {
      if (prev.has(index)) return prev;
      const next = new Set(prev);
      next.add(index);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!ownerStoreMode || !currentOwnerUnitId) return;
    writeActiveUnitId(currentOwnerUnitId);
    void selectDealership(currentOwnerUnitId).catch(() => {});
  }, [ownerStoreMode, currentOwnerUnitId]);

  const handleFlowBack = useCallback(() => {
    if (welcomeBusy) return;
    if (step > 0) {
      setStep((s) => s - 1);
      return;
    }
    if (onOwnerBack) {
      onOwnerBack();
      return;
    }
    router.push(onboardingEntryPath);
  }, [router, step, onboardingEntryPath, welcomeBusy, onOwnerBack]);

  useEffect(() => {
    if (!initialized) initialize();
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized || !isTestFlow || user) return;
    void signInAnonymously();
  }, [initialized, isTestFlow, user, signInAnonymously]);

  // Already-onboarded users must never see the team flow again on relogin.
  useEffect(() => {
    if (!initialized || isTestFlow || !user || user.is_anonymous || !profile) return;
    if (shouldSkipProductOnboarding(profile, role)) {
      router.replace(defaultAppHomeForRole('salesrep'));
      return;
    }
    if (profile.onboarding_completed && !profileNeedsDnaReview(profile) && !ownerStoreMode && !onOwnerBack) {
      router.replace(defaultAppHomeForRole(useAuthStore.getState().role));
    }
  }, [initialized, isTestFlow, user, profile, role, router, ownerStoreMode, onOwnerBack]);

  useEffect(() => {
    if (!initialized) return;
    if (
      !isTestFlow &&
      profile?.onboarding_completed &&
      !profileNeedsDnaReview(profile) &&
      !ownerStoreMode
    ) {
      // Redirect handled by the guard effect above; don't re-init the flow.
      return;
    }

    onboardingStore.setPath('team');
    onboardingStore.setHatchEnabled(true);
    onboardingStore.setConnectionMethod('manual');
    onboardingStore.setLeadAcquisitionMethods(['Outbound Prospecting']);

    if (user && !user.is_anonymous && !isTestFlow && !shouldSkipProductOnboarding(profile, role)) {
      if (!ownerStoreMode) {
        void selectOnboardingPath('team').catch(() => {});
      }

      const em = user.email ?? '';
      if (workspacePrimedForEmailRef.current !== em) {
        workspacePrimedForEmailRef.current = em;
        const profileOrg = orgDisplayNameFromProfile(profile);
        const domain = extractDomainFromEmail(em);
        const domainOrg =
          domain && !PERSONAL_DOMAINS.has(domain) ? companyGuessFromDomain(domain) : '';
        onboardingStore.setOrganizationName(profileOrg || domainOrg);
        if (domain && !PERSONAL_DOMAINS.has(domain)) {
          onboardingStore.setTeamCompanyWebsite(`https://${domain}`);
        }
      }
    }

    setTeamFlowReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zustand setters stable; gate on auth snapshot
  }, [initialized, initialize, user, ownerStoreMode]);

  useEffect(() => {
    if (isResumeFlow || ownerStoreMode) return;
    const params = searchParams.toString();
    if (!params || params === 'test=1') return;
    const next = isTestFlow ? '/onboarding/team?test=1' : '/onboarding/team';
    router.replace(next, { scroll: false });
  }, [router, searchParams, isTestFlow, isResumeFlow, ownerStoreMode]);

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

  const startGapFillIngest = useCallback(
    (
      files: File[],
      opts: {
        notes?: string;
        sessionId?: string;
        fileSections?: Record<string, string>;
        sectionNotes?: Record<string, string>;
      },
    ) => startRagIngest(files, { ...opts, skipPoll: true }),
    [startRagIngest],
  );

  const startIngestWithSections = useCallback(
    (files: File[], notes: string, sessionId?: string) => {
      const fileSections = buildFileSectionMap(sectionFiles);
      const sectionNotesMap = buildSectionNotesMap(sectionNotes);
      return startRagIngest(files, {
        notes,
        sessionId,
        fileSections,
        sectionNotes: sectionNotesMap,
        quickAnswers: buildQuickAnswerList(quickAnswers),
      });
    },
    [sectionFiles, sectionNotes, quickAnswers, startRagIngest],
  );

  const runBackgroundSetup = useCallback(async () => {
    if (isTestFlow) {
      setBackgroundStatus('complete');
      setAnalysisDnaPct(85);
      return;
    }
    try {
      setPipelinePhase('extracting');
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

      if (files.length || notes.trim() || buildQuickAnswerList(quickAnswers).length) {
        const ingestResult = await startIngestWithSections(files, notes, ragSessionId);
        if (!ingestResult) {
          throw new Error('Could not start document processing. Check your connection and try again.');
        }
        ragSessionId = ingestResult.sessionId;
        ragMap = await waitForRagAutofill(ingestResult.jobId, ingestResult.sessionId, {
          timeoutMs: 240_000,
        });
        const finishedJob = await getRagJobStatus(ingestResult.jobId);
        if (finishedJob?.unreadable_files?.length) {
          settleIngest({
            status: finishedJob.status,
            progress: finishedJob.progress,
            unreadableFiles: finishedJob.unreadable_files,
          });
        }
        if (!ragMap) {
          throw new Error('Document analysis timed out. Please try again.');
        }
        if (ragMap.status === 'failed') {
          throw new Error('Document analysis failed. Try a different file format or add notes.');
        }
        settleIngest({
          status: 'completed',
          progress: 100,
          filledCount: Object.keys(ragMap.fields ?? {}).length,
          gapReport: ragMap.gap_report ?? null,
        });
      }

      setPipelinePhase('saving');
      const storeSnapshot = useOnboardingStore.getState();
      const submitResult = await submitSimplifiedTeamOnboarding({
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
        targetOrganizationId: currentOwnerUnitId || undefined,
      });
      setOrganizationDisplayName(submitResult.organizationName);
      setWelcomeCompanyDnaName(submitResult.organizationName);
      welcomeOrgNameLockedRef.current = true;

      setPipelinePhase('scoring');
      const health = await waitForCompanyDnaHealth({ timeoutMs: 60_000, pollMs: 1000 });
      await useAuthStore.getState().fetchProfile({ force: true });
      const refreshedProfile = useAuthStore.getState().profile;
      const od = refreshedProfile?.onboarding_data as Record<string, unknown> | undefined;
      const gapFromProfile = parseGapReportFromProfile(od);
      const gapReport = gapFromProfile ?? ragMap?.gap_report ?? null;

      const gapDnaPct =
        typeof gapReport?.dna_pct === 'number' ? Math.round(gapReport.dna_pct) : 0;
      const dnaPct = Math.max(health.overall, gapDnaPct);

      setAnalysisGapReport(
        gapReport
          ? { ...gapReport, dna_pct: dnaPct, scoring_mode: gapReport.scoring_mode ?? 'dna_health' }
          : null,
      );
      setAnalysisDnaPct(dnaPct);
      if (gapReport) {
        setUploadGapSectionIds(incompleteSectionIdSet({ ...gapReport, dna_pct: dnaPct }));
      }
      const profileOrgName = orgDisplayNameFromProfile(refreshedProfile);
      if (profileOrgName) {
        setOrganizationDisplayName(profileOrgName);
        setWelcomeCompanyDnaName(profileOrgName);
        welcomeOrgNameLockedRef.current = true;
      } else if (!welcomeOrgNameLockedRef.current) {
        const dnaRow = (await fetchCompanyDna().catch(() => null))?.data;
        const resolvedOrgName = resolveOrgDisplayName({
          organizationName: submitResult.organizationName,
          companyDnaName: dnaRow?.company_name,
          profile: refreshedProfile,
        });
        setOrganizationDisplayName(resolvedOrgName);
        setWelcomeCompanyDnaName(resolvedOrgName);
      }
      void syncOnboardingDnaDisplay({
        dnaPct,
        gapReport: gapReport
          ? { ...(gapReport as Record<string, unknown>), dna_pct: dnaPct }
          : { dna_pct: dnaPct },
      }).catch(() => {});

      try {
        useOnboardingStore.getState().reset();
      } catch {
        /* ignore */
      }
      setBackgroundStatus('complete');
      setPipelinePhase(null);
    } catch (e) {
      const raw = e instanceof Error ? e.message : 'Could not complete setup. Please try again.';
      setBackgroundError(
        /status 50[234]|timed out|upstream request timed out/i.test(raw)
          ? 'Setup took too long to finish. Your documents may already be saved — tap Try again.'
          : raw,
      );
      setBackgroundStatus('error');
      setPipelinePhase(null);
      backgroundStartedRef.current = false;
    }
  }, [user, sectionFiles, sectionNotes, quickAnswers, onboardingStore, startIngestWithSections, settleIngest, isTestFlow, currentOwnerUnitId]);

  const runResumeBackgroundIngest = useCallback(async () => {
    try {
      const files = flattenSectionFiles(sectionFiles);
      const notes = buildIngestNotes(sectionFiles, sectionNotes);
      const sessionId = resumeSessionId || getOnboardingRagSessionId();
      if (files.length || notes.trim() || buildQuickAnswerList(quickAnswers).length) {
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
  }, [sectionFiles, sectionNotes, quickAnswers, resumeSessionId, startIngestWithSections]);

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
    setPipelinePhase(null);
    backgroundStartedRef.current = true;
    submitInFlightRef.current = true;
    setPipelineBusy(true);
    void runBackgroundSetup().finally(() => {
      submitInFlightRef.current = false;
      setPipelineBusy(false);
    });
  }, [user, router, isTestFlow, runBackgroundSetup, pipelineBusy]);

  const effectiveDnaPct = useMemo(
    () =>
      resolveDisplayDnaPct({
        propPct: analysisDnaPct,
        gapReport: analysisGapReport ?? ragIngestState.gapReport,
      }),
    [analysisDnaPct, analysisGapReport, ragIngestState.gapReport],
  );

  const dnaReady = effectiveDnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;

  const handleAnalysisContinue = useCallback(() => {
    if (isTestFlow) {
      setStep(3);
      return;
    }
    if (backgroundStatus !== 'complete') return;
    if (effectiveDnaPct < DNA_REVIEW_COMPLETENESS_THRESHOLD) return;
    setStep(2);
  }, [isTestFlow, backgroundStatus, effectiveDnaPct]);

  const handleReviewContinueToWelcome = useCallback(async (ctx?: { companyName?: string; dnaPct?: number }) => {
    const name = ctx?.companyName?.trim();
    if (name) {
      setOrganizationDisplayName(name);
      setWelcomeCompanyDnaName(name);
      welcomeOrgNameLockedRef.current = true;
    }
    setBackgroundError(null);
    try {
      await acknowledgeDnaReview({
        dnaPct: ctx?.dnaPct ?? effectiveDnaPct,
        targetOrganizationId: currentOwnerUnitId || undefined,
        copyToOrganizationIds: ownerCopyShared ? ownerUnitIds.slice(1) : undefined,
      });
      void syncOnboardingDnaDisplay({
        dnaPct: ctx?.dnaPct ?? effectiveDnaPct,
      }).catch(() => {});
      void ensureNewHireProgram();
      setStep(3);
    } catch (e) {
      setBackgroundError(
        e instanceof Error ? e.message : 'Could not confirm your review. Please try again.',
      );
      throw e;
    }
  }, [effectiveDnaPct, currentOwnerUnitId, ownerCopyShared, ownerUnitIds]);

  useEffect(() => {
    if (step !== 3 || isTestFlow || welcomeOrgNameLockedRef.current) return;
    let cancelled = false;
    void fetchCompanyDna()
      .then(({ data }) => {
        if (cancelled || welcomeOrgNameLockedRef.current) return;
        const profileName = orgDisplayNameFromProfile(profile);
        if (profileName) {
          setOrganizationDisplayName(profileName);
          setWelcomeCompanyDnaName(profileName);
          welcomeOrgNameLockedRef.current = true;
          return;
        }
        const dnaName = data?.company_name?.trim() ?? '';
        if (!dnaName) return;
        setWelcomeCompanyDnaName(dnaName);
        setOrganizationDisplayName((prev) =>
          resolveOrgDisplayName({
            organizationName: prev,
            companyDnaName: dnaName,
            profile,
          }),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [step, isTestFlow, profile]);

  const handleWelcomeEnterDashboard = useCallback(async () => {
    if (welcomeBusy) return;
    setWelcomeBusy(true);
    setBackgroundError(null);
    try {
      const cur = useAuthStore.getState().profile;
      if (!cur?.onboarding_completed && !ownerStoreMode) {
        await acknowledgeDnaReview({
          dnaPct: effectiveDnaPct,
          targetOrganizationId: currentOwnerUnitId || undefined,
          copyToOrganizationIds: ownerCopyShared ? ownerUnitIds.slice(1) : undefined,
        });
      } else if (ownerStoreMode) {
        await acknowledgeDnaReview({
          dnaPct: effectiveDnaPct,
          targetOrganizationId: currentOwnerUnitId || undefined,
          copyToOrganizationIds: ownerCopyShared ? ownerUnitIds.slice(1) : undefined,
        });
        markOnboardingCompleteClientProfile(effectiveDnaPct);
      } else {
        markOnboardingCompleteClientProfile(effectiveDnaPct);
      }
      void syncOnboardingDnaDisplay({ dnaPct: effectiveDnaPct }).catch(() => {});
      void useAuthStore.getState().fetchProfile({ force: true });
      void queryClient.invalidateQueries({ queryKey: companyDnaQueryKeys.workspace });
      void ensureNewHireProgram();

      if (ownerStoreMode && !ownerCopyShared && ownerUnitIds.length > 1) {
        const rest = ownerUnitIds.slice(1).join(',');
        router.replace(`/onboarding/owner/dna?units=${encodeURIComponent(rest)}`);
        setWelcomeBusy(false);
        return;
      }
      const home = ownerStoreMode
        ? '/owner'
        : defaultAppHomeForRole(useAuthStore.getState().role);
      router.replace(home);
    } catch (e) {
      setWelcomeBusy(false);
      setBackgroundError(
        e instanceof Error ? e.message : 'Could not open dashboard. Please try again.',
      );
    }
  }, [welcomeBusy, router, effectiveDnaPct, queryClient, ownerStoreMode, ownerCopyShared, ownerUnitIds, currentOwnerUnitId]);

  const handleGapSubmit = useCallback(
    async (field: OnboardingDnaGapField, payload: { text: string; files: File[] }) => {
      if (gapBusyFieldId) return;
      setGapFillError(null);
      setGapFillNotice(null);
      setGapBusyFieldId(field.fieldId);
      setGapFillPhase('validating');
      setGapFillHasFiles(payload.files.length > 0);
      try {
        const od = profile?.onboarding_data as Record<string, unknown> | undefined;
        const sessionId =
          ragIngestState.sessionId ||
          getOnboardingRagSessionId() ||
          String(od?.rag_session_id ?? '').trim();
        if (!sessionId) {
          throw new Error('Session not found. Go back and upload documents first.');
        }

        const previousPct = Math.max(
          analysisDnaPct,
          dnaPctFromGapReport(analysisGapReport ?? ragIngestState.gapReport),
        );

        const result = await submitOnboardingGapFill({
          field,
          text: payload.text,
          files: payload.files,
          sessionId,
          previousDnaPct: previousPct,
          startIngest: startGapFillIngest,
          onPhase: setGapFillPhase,
        });

        setResolvedGapFieldIds((prev) => {
          const next = new Set(prev);
          next.add(field.fieldId);
          return next;
        });
        setAnalysisDnaPct((prev) => Math.max(prev, result.dnaPct));
        if (result.briefNote) {
          setGapFillNotice(result.briefNote);
        }
        if (result.gapReport) {
          setAnalysisGapReport(result.gapReport);
          setUploadGapSectionIds(incompleteSectionIdSet(result.gapReport));
        }

        if (payload.text.trim()) {
          setSectionNotes((prev) => {
            const existing = (prev[field.sectionId] ?? '').trim();
            const addition = `${field.fieldLabel}: ${payload.text.trim()}`;
            const merged = existing ? `${existing}\n\n${addition}` : addition;
            return { ...prev, [field.sectionId]: merged };
          });
        }
        if (payload.files.length) {
          setSectionFiles((prev) => ({
            ...prev,
            [field.sectionId]: [
              ...(prev[field.sectionId] ?? []),
              ...payload.files.map((file) => ({
                id: `gap-${field.fieldId}-${file.name}-${Date.now()}`,
                file,
              })),
            ],
          }));
        }

        await useAuthStore.getState().fetchProfile({ force: true });
      } catch (e) {
        setGapFillError(e instanceof Error ? e.message : 'Could not save. Please try again.');
        throw e;
      } finally {
        setGapBusyFieldId(null);
        setGapFillPhase(null);
        setGapFillHasFiles(false);
      }
    },
    [gapBusyFieldId, profile?.onboarding_data, ragIngestState.sessionId, ragIngestState.gapReport, analysisDnaPct, analysisGapReport, startGapFillIngest],
  );

  const handleAddMoreInfo = useCallback(() => {
    backgroundStartedRef.current = false;
    submitInFlightRef.current = false;
    setBackgroundStatus('running');
    setPipelineBusy(false);
    setStep(0);
    setUploadConfirmed(false);
    if (uploadGapSectionIds.size > 0) {
      setUploadMode('sections');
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
    setPipelinePhase('extracting');
    const runner = isResumeFlow ? runResumeBackgroundIngest : runBackgroundSetup;
    void runner().finally(() => {
      submitInFlightRef.current = false;
    });
  }, [runBackgroundSetup, runResumeBackgroundIngest, isResumeFlow]);

  const handleResumeUploadContinue = useCallback(() => {
    handleResumeConsentSubmit();
  }, [handleResumeConsentSubmit]);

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
                quickAnswers={quickAnswers}
                onQuickAnswersChange={setQuickAnswers}
                confirmed={uploadConfirmed}
                onConfirmedChange={setUploadConfirmed}
                activeTabIndex={activeTabIndex}
                onActiveTabIndexChange={setActiveTabIndex}
                visitedTabIndices={visitedTabIndices}
                onTabVisited={markTabVisited}
                onContinue={handleResumeUploadContinue}
                resumeMode
                gapSectionIds={gapSectionIds}
                unreadableFiles={ragIngestState.unreadableFiles}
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

  const showProgressHeader = isTestFlow ? step <= 3 : step <= 3;

  return (
    <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
      {!isTestFlow && step === 0 ? <OnboardingRagProgress state={ragIngestState} /> : null}

      {showProgressHeader ? (
        <header className={headerSlot}>
          <OnboardingTopProgress
            onBack={
              isTestFlow
                ? step > 0
                  ? handleFlowBack
                  : undefined
                : step > 0 || ownerStoreMode || Boolean(onOwnerBack)
                  ? handleFlowBack
                  : undefined
            }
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

      <main
        className={cn(
          mainScroll,
          step === 3 && !isTestFlow && 'flex flex-col !pt-2 sm:!pt-3',
        )}
      >
        {step === 0 ? (
          <div className={stepShell} key="upload-step">
            <TeamDocumentUploadStep
              sectionFiles={sectionFiles}
              onSectionFilesChange={setSectionFiles}
              sectionNotes={sectionNotes}
              onSectionNotesChange={setSectionNotes}
              quickAnswers={quickAnswers}
              onQuickAnswersChange={setQuickAnswers}
              confirmed={uploadConfirmed}
              onConfirmedChange={setUploadConfirmed}
              activeTabIndex={activeTabIndex}
              onActiveTabIndexChange={setActiveTabIndex}
              visitedTabIndices={visitedTabIndices}
              onTabVisited={markTabVisited}
              onContinue={handleUploadContinue}
              uploadMode={ownerStoreMode ? 'sections' : uploadMode}
              onUploadModeChange={ownerStoreMode ? undefined : handleUploadModeChange}
              pipelineBusy={pipelineBusy}
              gapSectionIds={uploadGapSectionIds.size > 0 ? uploadGapSectionIds : undefined}
              gapReport={mergedGapReport}
              dnaPct={effectiveDnaPct}
              unreadableFiles={ragIngestState.unreadableFiles}
            />
          </div>
        ) : null}

        {step === 1 ? (
          <div className="w-full shrink-0" key="analysis-step">
            <UnreadableFilesNotice
              files={ragIngestState.unreadableFiles}
              className="mx-auto mb-3 max-w-4xl"
            />
            <TeamOnboardingAnalysisStep
              ragState={ragIngestState}
              setupComplete={backgroundStatus === 'complete' || isTestFlow}
              setupError={backgroundError}
              pipelinePhase={pipelinePhase}
              dnaPct={effectiveDnaPct}
              gapReport={mergedGapReport}
              dnaReady={dnaReady}
              onRetry={handleRetryBackgroundSetup}
              onContinue={handleAnalysisContinue}
              onAddMoreInfo={handleAddMoreInfo}
              canProceed={analysisReady && dnaReady}
              onGapSubmit={!isTestFlow ? handleGapSubmit : undefined}
              gapBusyFieldId={gapBusyFieldId}
              gapFillPhase={gapFillPhase}
              gapFillHasFiles={gapFillHasFiles}
              resolvedGapFieldIds={resolvedGapFieldIds}
            />
            {gapFillError ? (
              <p
                className="mx-auto mt-3 max-w-4xl rounded-xl border border-[hsl(var(--destructive)/0.25)] bg-[hsl(var(--destructive)/0.06)] px-4 py-3 text-sn-sm text-[hsl(var(--destructive))]"
                role="alert"
              >
                {gapFillError}
              </p>
            ) : null}
            {gapFillNotice ? (
              <p
                className="mx-auto mt-3 max-w-4xl rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-sn-sm text-emerald-700 dark:text-emerald-400"
                role="status"
              >
                {gapFillNotice}
              </p>
            ) : null}
          </div>
        ) : null}

        {step === 2 && !isTestFlow ? (
          <div className="w-full shrink-0" key="review-step">
            <TeamOnboardingReviewStep
              embeddedInFlow
              embeddedReviewOnly
              gapReport={mergedGapReport}
              dnaPct={effectiveDnaPct}
              unreadableFiles={ragIngestState.unreadableFiles}
              onAddMoreInfo={handleAddMoreInfo}
              onContinueToLegal={handleReviewContinueToWelcome}
            />
          </div>
        ) : null}

        {step === 3 && !isTestFlow ? (
          <div
            className="flex w-full flex-1 flex-col justify-center py-10 sm:py-14 md:py-16"
            key="welcome-step"
          >
            <TeamOnboardingWelcomeStep
              companyName={resolveOrgDisplayName({
                organizationName: organizationDisplayName,
                profile,
                companyDnaName: welcomeCompanyDnaName,
              })}
              userName={profile?.full_name ?? user?.email}
              onContinue={() => void handleWelcomeEnterDashboard()}
              busy={welcomeBusy}
            />
            {backgroundError && step === 3 ? (
              <p
                className="mx-auto mt-4 max-w-2xl rounded-xl border border-[hsl(var(--destructive)/0.25)] bg-[hsl(var(--destructive)/0.06)] px-4 py-3 text-center text-sn-sm text-[hsl(var(--destructive))]"
                role="alert"
              >
                {backgroundError}
              </p>
            ) : null}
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
