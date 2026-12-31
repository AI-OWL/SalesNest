'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ChevronLeft, ChevronRight, Mic } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { INDUSTRY_CONTEXTS, useIndustryContextStore } from '@/store/industryContextStore';
import { authFetch } from '@/lib/api/authFetch';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import {
  generatePlaygroundScenarios,
  getPlaygroundScenarios,
  startPlaygroundSession,
  type PlaygroundFocusArea,
  type PlaygroundScenario,
  type ScenarioCallSetup,
} from '@/features/playground/api';
import { ScenarioGrid } from '@/features/playground/components/ScenarioGrid';
import {
  TRAINING_FOCUS_PILL_ACTIVE,
  TRAINING_FOCUS_PILL_IDLE,
} from '@/features/training/trainingHubUi';
import { HATCH_ERROR_ALERT_BANNER_CLASS } from '@/components/hatch/hatchUiTokens';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';
import {
  TRAINING_HUB_CATEGORIES,
  filterScenariosByCategory,
} from './trainingHubCatalog';
import { filterLibraryScenariosTwoTier, scenarioMatchesDnaFocus } from './trainingHubTaxonomyFilter';
import { resolveDashboardIndustryToHub } from './industryContextMapping';
import type { TrainingHubCoachPreset } from '@/features/training/trainingCoachPlan';
import { pickRecommendedTrainingScenario } from '@/features/training/pickRecommendedTrainingScenario';
import { type CallDirection } from './components/CallDirectionSelector';
import { type TrainingCallCase } from './components/TrainingCaseSelector';
import { ScenarioPreviewDialog } from './components/ScenarioPreviewDialog';
import { CustomPracticeComposer } from './components/CustomPracticeComposer';
import { DocumentScenarioReviewDialog } from './components/DocumentScenarioReviewDialog';
import { PracticeVoiceCallOverlay } from './components/PracticeVoiceCallOverlay';
import { AdminAssignScenarioDialog } from './components/AdminAssignScenarioDialog';
import { RoleplayGuidelinesPanel, WorkspaceGuidelinesNote } from './components/RoleplayGuidelinesPanel';
import { LibraryTrainingScenariosSection, ADMIN_TRAINING_SCENARIOS_QUERY_KEY, adminTrainingScenariosQueryKey } from '@/components/library/LibraryTrainingScenariosSection';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { adminRowToPlaygroundScenario } from '@/features/training/adminScenarioAdapter';
import { fetchAdminTrainingScenarios, postAdminTrainingScenario } from '@/features/hatch-admin/api';
import {
  createPlaygroundScenarioDraft,
  type PlaygroundConfirmedScenario,
  type PlaygroundScenarioDraft,
} from '@/features/training/api/playgroundScenarioDraft';

const FIRST_INDUSTRY = TRAINING_HUB_CATEGORIES[0];
const PLAYGROUND_QUERY_KEY = ['playground-scenarios-hub'] as const;
const SCENARIO_PAGE_SIZE = 9;

/** Display labels without hyphens / dashes on the Training Hub surface. */
function hubDisplayLabel(text: string): string {
  return String(text || '')
    .replace(/[—–]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scenarioBelongsToDna(
  scenario: PlaygroundScenario,
  areas: PlaygroundFocusArea[],
): boolean {
  const source = (scenario.source || '').toLowerCase();
  if (source === 'predefined' || source === 'assigned') return false;
  const ids = scenario.focus_ids ?? [];
  const tags = (scenario.tags ?? []).map((tag) => tag.toLowerCase());
  return areas.some(
    (area) => ids.includes(area.id) || tags.includes(area.id.toLowerCase()),
  );
}

function scenarioIsHardDna(
  scenario: PlaygroundScenario,
  areas: PlaygroundFocusArea[],
): boolean {
  return (
    (scenario.difficulty || '').toLowerCase() === 'hard' &&
    scenarioBelongsToDna(scenario, areas)
  );
}

/** Soft panel surface for custom practice / DNA gate (no hard borders). */
const HUB_SECTION_CLASS = 'rounded-2xl bg-[color:var(--s2)]/70 p-6 sm:p-7';

export function TrainingHubBrowse({
  coachPreset,
  prioritySessionName,
}: {
  coachPreset?: TrainingHubCoachPreset | null;
  prioritySessionName?: string | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const appliedCoachPreset = useRef(false);
  const openedReplayScenario = useRef<string | null>(null);
  const dnaGenerateStarted = useRef(false);
  const { user, getToken } = useAuthStore();
  const role = useAuthRole();
  const isAdmin = role === 'admin';
  const activeIndustryContext = useIndustryContextStore((s) => s.activeContext);
  const setIndustryContext = useIndustryContextStore((s) => s.setContext);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      const res = await authFetch<{ industry_id: string }>('/api/user/industry-context');
      if (cancelled) return;
      if (res.error || !res.data) {
        setIndustryContext(INDUSTRY_CONTEXTS[0]);
        setIndustryId(resolveDashboardIndustryToHub('automobile'));
        setSubFocusId('');
        return;
      }
      const raw = String(res.data.industry_id ?? 'automobile').trim().toLowerCase();
      const normalized = raw.replace(/-/g, '_');
      const match =
        INDUSTRY_CONTEXTS.find((c) => c.id === normalized) ??
        INDUSTRY_CONTEXTS.find((c) => c.id === raw);
      setIndustryContext(match ?? INDUSTRY_CONTEXTS[0]);
      setIndustryId(resolveDashboardIndustryToHub(normalized));
      setSubFocusId('');
    })();
    return () => { cancelled = true; };
  }, [setIndustryContext, user?.id]);

  const [recommendedDismissed, setRecommendedDismissed] = useState(false);
  const [recommendedStarting, setRecommendedStarting] = useState(false);
  const [industryId, setIndustryId] = useState<string>(FIRST_INDUSTRY.id);
  /** Industry motion filter (pills). */
  const [subFocusId, setSubFocusId] = useState<string>('');
  const [callPracticeDirection, setCallPracticeDirection] = useState<CallDirection>('outbound');
  const [trainingPracticeCase, setTrainingPracticeCase] = useState<TrainingCallCase>('typical');
  const [previewScenario, setPreviewScenario] = useState<PlaygroundScenario | null>(null);
  const [assignScenario, setAssignScenario] = useState<PlaygroundScenario | null>(null);
  const [previewStarting, setPreviewStarting] = useState(false);
  const [scenarioDrafts, setScenarioDrafts] = useState<PlaygroundScenarioDraft[]>([]);
  const [draftReviewOpen, setDraftReviewOpen] = useState(false);
  const [draftConfirming, setDraftConfirming] = useState(false);
  const [currentScenarioPage, setCurrentScenarioPage] = useState(1);
  const [buildingFromDna, setBuildingFromDna] = useState(false);
  const [dnaBuildError, setDnaBuildError] = useState<string | null>(null);
  const [dnaBuildAttempt, setDnaBuildAttempt] = useState(0);
  const [activeCallSessionId, setActiveCallSessionId] = useState<string | null>(null);
  const [callToken, setCallToken] = useState<string | null>(null);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: [...PLAYGROUND_QUERY_KEY, user?.id],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      return getPlaygroundScenarios(token);
    },
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
    retry: 1,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const scenarios = useMemo(() => data?.scenarios ?? [], [data?.scenarios]);

  const adminScenariosQuery = useQuery({
    queryKey: adminTrainingScenariosQueryKey(user?.id),
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarios();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load scenarios');
      return res.data.scenarios;
    },
    enabled: isAdmin && Boolean(user?.id),
    staleTime: 5 * 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const previewableScenarios = useMemo(() => {
    const byId = new Map<string, PlaygroundScenario>();
    for (const s of scenarios) byId.set(s.id, s);
    for (const row of adminScenariosQuery.data ?? []) {
      byId.set(row.id, adminRowToPlaygroundScenario(row));
    }
    return [...byId.values()];
  }, [scenarios, adminScenariosQuery.data]);

  const previewAssignees = useMemo(() => {
    if (!previewScenario || !isAdmin) return null;
    const row = adminScenariosQuery.data?.find((s) => s.id === previewScenario.id);
    if (!row) return null;
    return row.assignees ?? [];
  }, [previewScenario, adminScenariosQuery.data, isAdmin]);
  const assignedScenarios = useMemo(
    () => scenarios.filter((s) => s.source === 'assigned'),
    [scenarios],
  );
  const libraryScenarios = useMemo(
    () => scenarios.filter((s) => s.source !== 'assigned'),
    [scenarios],
  );
  const hasCompanyDna = data?.has_company_dna ?? false;
  const focusAreas = useMemo(() => data?.focus_areas ?? [], [data?.focus_areas]);
  const useDnaTopics = hasCompanyDna && focusAreas.length > 0;

  const category = useMemo(
    () => TRAINING_HUB_CATEGORIES.find((c) => c.id === industryId) ?? FIRST_INDUSTRY,
    [industryId],
  );

  const effectiveSubFocusId = useMemo(() => {
    if (useDnaTopics) {
      return focusAreas.some((area) => area.id === subFocusId) ? subFocusId : '';
    }
    return category.subcategories.find((s) => s.id === subFocusId)?.id ?? '';
  }, [useDnaTopics, focusAreas, category, subFocusId]);

  useLayoutEffect(() => {
    if (!subFocusId) return;
    const known = useDnaTopics
      ? focusAreas.some((area) => area.id === subFocusId)
      : category.subcategories.some((s) => s.id === subFocusId);
    if (!known) setSubFocusId('');
  }, [useDnaTopics, focusAreas, category, subFocusId]);

  const topicPills = useMemo(() => {
    if (useDnaTopics) {
      return [
        { id: '', label: 'All sections' },
        ...focusAreas.map((area) => ({
          id: area.id,
          label: hubDisplayLabel(area.label),
        })),
      ];
    }
    return [
      { id: '', label: 'All topics' },
      ...category.subcategories.map((sub) => ({
        id: sub.id,
        label: hubDisplayLabel(sub.label),
      })),
    ];
  }, [useDnaTopics, focusAreas, category]);

  const hasHardDnaScenarios = useMemo(() => {
    if (!useDnaTopics) return true;
    return libraryScenarios.some((scenario) => scenarioIsHardDna(scenario, focusAreas));
  }, [useDnaTopics, libraryScenarios, focusAreas]);

  useEffect(() => {
    if (!useDnaTopics || isPending || hasHardDnaScenarios || dnaGenerateStarted.current) return;
    dnaGenerateStarted.current = true;
    setBuildingFromDna(true);
    setDnaBuildError(null);
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('Not signed in');
        await generatePlaygroundScenarios(token);
        await queryClient.invalidateQueries({ queryKey: [...PLAYGROUND_QUERY_KEY, user?.id] });
      } catch (err) {
        setDnaBuildError(
          err instanceof Error ? err.message : 'Could not build scenarios from company knowledge.',
        );
      } finally {
        setBuildingFromDna(false);
      }
    })();
  }, [useDnaTopics, isPending, hasHardDnaScenarios, getToken, queryClient, user?.id, dnaBuildAttempt]);

  const filteredScenarios = useMemo(() => {
    if (useDnaTopics) {
      const area = focusAreas.find((item) => item.id === effectiveSubFocusId) ?? null;
      const tagged = libraryScenarios.filter((scenario) =>
        scenarioBelongsToDna(scenario, focusAreas),
      );
      const pool = area
        ? tagged.filter((scenario) => scenarioMatchesDnaFocus(scenario, area))
        : tagged;
      return pool.filter((scenario) => (scenario.difficulty || '').toLowerCase() === 'hard');
    }
    const subcategory =
      effectiveSubFocusId
        ? category.subcategories.find((s) => s.id === effectiveSubFocusId) ?? null
        : null;
    return filterLibraryScenariosTwoTier({
      scenarios: libraryScenarios,
      category,
      subcategory,
    });
  }, [useDnaTopics, focusAreas, libraryScenarios, category, effectiveSubFocusId]);

  const totalScenarioPages = Math.max(1, Math.ceil(filteredScenarios.length / SCENARIO_PAGE_SIZE));
  const safeScenarioPage = Math.min(currentScenarioPage, totalScenarioPages);
  const visibleScenarios = useMemo(
    () =>
      filteredScenarios.slice(
        (safeScenarioPage - 1) * SCENARIO_PAGE_SIZE,
        safeScenarioPage * SCENARIO_PAGE_SIZE,
      ),
    [filteredScenarios, safeScenarioPage],
  );

  useEffect(() => {
    setCurrentScenarioPage(1);
  }, [
    industryId,
    effectiveSubFocusId,
    callPracticeDirection,
    trainingPracticeCase,
    scenarios.length,
  ]);

  // Profile / DNA industry is the source of truth for Focus Area terminology.
  useEffect(() => {
    const hubId =
      (typeof data?.hub_id === 'string' && data.hub_id.trim()
        ? data.hub_id.trim().toLowerCase()
        : null) || resolveDashboardIndustryToHub(activeIndustryContext.id);
    const preferred = TRAINING_HUB_CATEGORIES.find((c) => c.id === hubId);
    const preferredMatch = preferred
      ? filterScenariosByCategory(libraryScenarios, preferred)
      : [];
    if (preferred && (preferredMatch.length > 0 || libraryScenarios.length === 0)) {
      setIndustryId(hubId);
      setSubFocusId((prev) => (preferred.subcategories.some((s) => s.id === prev) ? prev : ''));
      return;
    }
    const withCards = TRAINING_HUB_CATEGORIES.find(
      (c) => filterScenariosByCategory(libraryScenarios, c).length > 0,
    );
    if (!withCards) return;
    setIndustryId(withCards.id);
    setSubFocusId((prev) => (withCards.subcategories.some((s) => s.id === prev) ? prev : ''));
  }, [activeIndustryContext.id, data?.hub_id, libraryScenarios]);

  useEffect(() => {
    if (!coachPreset || appliedCoachPreset.current) return;
    appliedCoachPreset.current = true;
    setTrainingPracticeCase(coachPreset.trainingPracticeCase);
    setCallPracticeDirection(coachPreset.callPracticeDirection);
  }, [coachPreset]);

  useEffect(() => {
    if (!coachPreset?.focusId || isPending) return;
    // Coach presets seed industry subcategory (tier 2), not DNA chips.
    const profileCat =
      TRAINING_HUB_CATEGORIES.find((c) => c.id === industryId) ??
      TRAINING_HUB_CATEGORIES.find(
        (c) => c.id === resolveDashboardIndustryToHub(activeIndustryContext.id),
      );
    if (!profileCat?.subcategories.some((s) => s.id === coachPreset.focusId)) return;
    setSubFocusId(coachPreset.focusId);
  }, [coachPreset, isPending, industryId, activeIndustryContext.id]);

  const openScenarioPreview = useCallback(async (scenario: PlaygroundScenario) => {
    setPreviewScenario(scenario);
  }, []);

  const recommendedScenario = useMemo(() => {
    if (isPending || recommendedDismissed) return null;
    return pickRecommendedTrainingScenario({
      assignedScenarios,
      libraryScenarios,
      filteredScenarios,
      coachPreset,
      prioritySessionName,
      category,
    });
  }, [
    isPending,
    recommendedDismissed,
    assignedScenarios,
    libraryScenarios,
    filteredScenarios,
    coachPreset,
    prioritySessionName,
    category,
  ]);

  // Practice-again from results: open the same Training Hub scenario.
  useEffect(() => {
    if (typeof window === 'undefined' || previewableScenarios.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const scenarioId = params.get('scenario')?.trim() ?? '';
    if (!scenarioId) return;
    if (openedReplayScenario.current === scenarioId) return;

    const match = previewableScenarios.find((s) => s.id === scenarioId);
    if (!match) return;

    openedReplayScenario.current = scenarioId;

    const dir = params.get('call_direction');
    if (dir === 'inbound' || dir === 'outbound') {
      setCallPracticeDirection(dir);
    }
    const trainingCase = params.get('training_case');
    if (
      trainingCase === 'typical' ||
      trainingCase === 'worst_case' ||
      trainingCase === 'best_case'
    ) {
      setTrainingPracticeCase(trainingCase);
    }

    setPreviewScenario(match);

    // Keep hub URL clean after opening the preview.
    params.delete('scenario');
    params.delete('call_direction');
    params.delete('training_case');
    const q = params.toString();
    router.replace(q ? `/training?${q}#training-hub-practice` : '/training#training-hub-practice', {
      scroll: false,
    });

    requestAnimationFrame(() => {
      document.getElementById('training-hub-practice')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [previewableScenarios, router]);

  const beginPracticeCall = useCallback(async (sessionId: string) => {
    const token = await getToken();
    if (!token) return;
    setCallToken(token);
    setActiveCallSessionId(sessionId);
  }, [getToken]);

  const handleConfirmPreviewStart = useCallback(async (setup: ScenarioCallSetup) => {
    if (!previewScenario) return;
    setPreviewStarting(true);
    try {
      const token = await getToken();
      if (!token) return;
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession(
        {
          scenario_id: previewScenario.id,
          call_direction: setup.call_direction,
          difficulty: setup.difficulty,
          customer_personality: setup.customer_personality,
          customer_gender: setup.customer_gender,
          customer_mood: setup.customer_mood,
          situation: setup.situation,
          ambient_setting: setup.ambient_setting,
          ambient_enabled: setup.ambient_enabled,
          ambient_layers: setup.ambient_layers,
          ringtone_enabled: setup.ringtone_enabled,
          call_scope: setup.call_scope,
          call_setup: setup,
        },
        token,
      );
      setPreviewScenario(null);
      await beginPracticeCall(result.session_id);
    } finally { setPreviewStarting(false); }
  }, [previewScenario, getToken, beginPracticeCall]);

  const handleStartRecommended = useCallback(async () => {
    if (!recommendedScenario) return;
    setPreviewScenario(recommendedScenario);
  }, [recommendedScenario]);

  const handleCustomSubmit = useCallback(async (prompt: string) => {
    if (isAdmin) {
      const result = await createPlaygroundScenarioDraft({ userPrompt: prompt });
      setScenarioDrafts(result.drafts);
      setDraftReviewOpen(true);
      return;
    }
    const token = await getToken();
    if (!token) throw new Error('Not signed in');
    useVoiceSessionStore.getState().disconnect();
    const session = await startPlaygroundSession(
      {
        custom_prompt: prompt,
        call_direction: callPracticeDirection,
        training_case: trainingPracticeCase,
      },
      token,
    );
    await beginPracticeCall(session.session_id);
  }, [isAdmin, getToken, beginPracticeCall, callPracticeDirection, trainingPracticeCase]);

  const handleBuildFromDocument = useCallback(async (input: { prompt: string; file: File }) => {
    const result = await createPlaygroundScenarioDraft({
      userPrompt: input.prompt,
      file: input.file,
    });
    setScenarioDrafts(result.drafts);
    setDraftReviewOpen(true);
  }, []);

  const handleConfirmDraft = useCallback(async (confirmedList: PlaygroundConfirmedScenario[]) => {
    if (!confirmedList.length) return;
    setDraftConfirming(true);
    try {
      if (isAdmin) {
        let lastCreated: ReturnType<typeof adminRowToPlaygroundScenario> | null = null;
        for (const confirmed of confirmedList) {
          const res = await postAdminTrainingScenario({
            confirmed_scenario: confirmed,
            assignee_ids: [],
          });
          if (res.error || !res.data) throw new Error(res.error ?? 'Could not create scenario');
          lastCreated = adminRowToPlaygroundScenario(res.data.scenario);
        }
        setDraftReviewOpen(false);
        setScenarioDrafts([]);
        void queryClient.invalidateQueries({ queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY });
        void queryClient.invalidateQueries({ queryKey: [...PLAYGROUND_QUERY_KEY, user?.id] });
        if (lastCreated) setPreviewScenario(lastCreated);
        return;
      }
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      useVoiceSessionStore.getState().disconnect();
      // Reps start the first selected scenario as a practice call.
      const result = await startPlaygroundSession(
        {
          confirmed_scenario: confirmedList[0],
          call_direction: callPracticeDirection,
          training_case: trainingPracticeCase,
        },
        token,
      );
      setDraftReviewOpen(false);
      setScenarioDrafts([]);
      await beginPracticeCall(result.session_id);
    } finally {
      setDraftConfirming(false);
    }
  }, [
    isAdmin,
    getToken,
    beginPracticeCall,
    callPracticeDirection,
    trainingPracticeCase,
    queryClient,
    user?.id,
  ]);

  // ── DNA gate ──────────────────────────────────────────────────────────────

  const showDnaGate =
    !isPending && !hasCompanyDna && libraryScenarios.length === 0 && assignedScenarios.length === 0;

  if (showDnaGate && !isAdmin) {
    return (
      <div id="training-hub-practice" className="space-y-5">
        {recommendedScenario ? (
          <RecommendedScenarioBar
            scenario={recommendedScenario}
            onOpen={() => void openScenarioPreview(recommendedScenario)}
            onStart={() => void handleStartRecommended()}
            starting={recommendedStarting}
            onDismiss={() => setRecommendedDismissed(true)}
          />
        ) : null}

        <section className={cn(HUB_SECTION_CLASS, 'flex items-center gap-5')}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Optional: Company Information</p>
            <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">
              Unlock scenarios tailored to your products and ideal prospects.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/hatch/admin/company-dna')}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-sn-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Set up <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </section>

        <WorkspaceGuidelinesNote />

        <CustomPracticeCard
          onStartText={handleCustomSubmit}
          onBuildFromDocument={handleBuildFromDocument}
        />
      </div>
    );
  }

  // ── Main UI ───────────────────────────────────────────────────────────────

  return (
    <div id="training-hub-practice" className="space-y-5">
      {recommendedScenario ? (
        <RecommendedScenarioBar
          scenario={recommendedScenario}
          onOpen={() => void openScenarioPreview(recommendedScenario)}
          onStart={() => void handleStartRecommended()}
          starting={recommendedStarting}
          onDismiss={() => setRecommendedDismissed(true)}
        />
      ) : null}

      {isAdmin ? <RoleplayGuidelinesPanel /> : <WorkspaceGuidelinesNote />}

      {isAdmin ? (
        <section className="space-y-4">
          <div>
            <p className="mb-1 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Team assignments
            </p>
            <h2 className="text-sn-md font-semibold tracking-tight text-[color:var(--t1)]">
              Assign scenarios to reps
            </h2>
            <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Open a scenario to preview, practice, or assign teammates, including their scores.
            </p>
          </div>
          <LibraryTrainingScenariosSection
            onSelect={openScenarioPreview}
            onAssign={setAssignScenario}
          />
        </section>
      ) : assignedScenarios.length > 0 ? (
        <section className="space-y-4">
          <div>
            <p className="mb-1 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              From your admin
            </p>
            <h2 className="text-sn-md font-semibold tracking-tight text-[color:var(--t1)]">
              Assigned scenarios
            </h2>
            <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Practice these first. They were created for your team.
            </p>
          </div>
          <ScenarioGrid
            scenarios={assignedScenarios}
            loading={false}
            onSelect={openScenarioPreview}
            variant="soft"
            onAssign={isAdmin ? setAssignScenario : undefined}
          />
        </section>
      ) : null}

      {/* ── Scenario library (floating on canvas) ───────────────────────── */}
      <section className="space-y-6">

        {isPending ? (
          <RouteMorphLoading label="Loading scenarios" variant="embedded" />
        ) : (
          <>
        {topicPills.length > 1 ? (
          <div>
            <p className="mb-2.5 text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t3)]">
              {useDnaTopics ? 'Company sections' : 'Browse by topic'}
            </p>
            <div className="flex flex-wrap gap-2">
              {topicPills.map((pill) => {
                const isActive = (pill.id || '') === effectiveSubFocusId;
                return (
                  <button
                    key={`topic-${pill.id || 'all'}`}
                    type="button"
                    onClick={() => setSubFocusId(pill.id)}
                    aria-pressed={isActive}
                    className={cn(
                      'rounded-full px-4 py-2 text-sn-xs font-medium transition-colors',
                      isActive ? TRAINING_FOCUS_PILL_ACTIVE : TRAINING_FOCUS_PILL_IDLE,
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {isError ? (
          <div
            className={cn(
              HATCH_ERROR_ALERT_BANNER_CLASS,
              'flex items-center justify-between gap-3 rounded-xl',
            )}
            role="alert"
          >
            <span>{error instanceof Error ? error.message : 'Failed to load scenarios'}</span>
            <button type="button" onClick={() => refetch()} className="font-semibold hover:underline">
              Retry
            </button>
          </div>
        ) : null}

        <div>
          {filteredScenarios.length === 0 ? (
            <div className="py-14 text-center">
              <p className="text-sn-sm font-medium text-[color:var(--t1)]">
                {buildingFromDna
                  ? 'Building the hardest scenarios from your company knowledge'
                  : dnaBuildError
                    ? 'Scenarios could not be built yet'
                    : scenarios.length === 0
                      ? 'No scenarios in your workspace yet'
                      : useDnaTopics
                        ? 'No scenarios for this section yet'
                        : 'No scenarios for this focus yet'}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sn-sm text-[color:var(--t2)]">
                {buildingFromDna
                  ? 'Pricing, policies, objections, and the rest of Company Information are turned into the toughest practice for each section.'
                  : dnaBuildError
                    ? dnaBuildError
                    : scenarios.length === 0
                      ? hasCompanyDna
                        ? 'Scenarios appear here once your workspace has generated practice cards from Company Information.'
                        : 'Ask your admin to complete Company Information, or use custom practice below to describe a prospect and start a conversation.'
                      : useDnaTopics
                        ? 'These come from your company knowledge. Try another section, or describe a prospect below.'
                        : 'Try another topic or use custom practice below.'}
              </p>
              {dnaBuildError ? (
                <button
                  type="button"
                  className="mt-4 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                  onClick={() => {
                    dnaGenerateStarted.current = false;
                    setDnaBuildError(null);
                    setDnaBuildAttempt((attempt) => attempt + 1);
                  }}
                >
                  Try again
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <ScenarioGrid
                scenarios={visibleScenarios}
                loading={false}
                onSelect={openScenarioPreview}
                variant="soft"
                onAssign={isAdmin ? setAssignScenario : undefined}
              />

              {filteredScenarios.length > 0 ? (
                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sn-xs tabular-nums text-[color:var(--t3)]">
                    {(safeScenarioPage - 1) * SCENARIO_PAGE_SIZE + 1}
                    {' to '}
                    {Math.min(safeScenarioPage * SCENARIO_PAGE_SIZE, filteredScenarios.length)} of {filteredScenarios.length}
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCurrentScenarioPage((p) => Math.max(1, p - 1))}
                      disabled={safeScenarioPage <= 1}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-35"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    {Array.from({ length: totalScenarioPages }, (_, i) => i + 1)
                      .filter((p) => p === 1 || p === totalScenarioPages || Math.abs(p - safeScenarioPage) <= 1)
                      .reduce<(number | '…')[]>((acc, p, i, arr) => {
                        if (i > 0 && typeof arr[i - 1] === 'number' && p - (arr[i - 1] as number) > 1) acc.push('…');
                        acc.push(p);
                        return acc;
                      }, [])
                      .map((p, i) =>
                        p === '…' ? (
                          <span key={`scenario-ellipsis-${i}`} className="w-8 text-center text-sn-xs text-[color:var(--t2)]">
                            …
                          </span>
                        ) : (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setCurrentScenarioPage(p as number)}
                            className={cn(
                              'inline-flex h-8 w-8 items-center justify-center rounded-lg text-sn-xs font-semibold tabular-nums transition-colors',
                              safeScenarioPage === p
                                ? 'bg-[color:var(--blue)] text-white'
                                : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                            )}
                            aria-label={`Go to page ${p}`}
                            aria-current={safeScenarioPage === p ? 'page' : undefined}
                          >
                            {p}
                          </button>
                        ),
                      )}

                    <button
                      type="button"
                      onClick={() => setCurrentScenarioPage((p) => Math.min(totalScenarioPages, p + 1))}
                      disabled={safeScenarioPage >= totalScenarioPages}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-35"
                      aria-label="Next page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
          </>
        )}
      </section>

      <CustomPracticeCard
        isAdmin={isAdmin}
        onStartText={handleCustomSubmit}
        onBuildFromDocument={handleBuildFromDocument}
      />

      <ScenarioPreviewDialog
        scenario={previewScenario}
        open={previewScenario !== null}
        onOpenChange={(open) => { if (!open) setPreviewScenario(null); }}
        onStart={handleConfirmPreviewStart}
        starting={previewStarting}
        assignees={previewAssignees}
        onAssign={
          isAdmin && previewScenario
            ? () => {
                setAssignScenario(previewScenario);
                setPreviewScenario(null);
              }
            : undefined
        }
      />

      <AdminAssignScenarioDialog
        scenario={assignScenario}
        open={assignScenario !== null}
        onOpenChange={(open) => {
          if (!open) setAssignScenario(null);
        }}
      />

      <DocumentScenarioReviewDialog
        drafts={scenarioDrafts}
        open={draftReviewOpen}
        onOpenChange={(open) => {
          setDraftReviewOpen(open);
          if (!open) setScenarioDrafts([]);
        }}
        onConfirm={handleConfirmDraft}
        confirming={draftConfirming}
        confirmLabel={isAdmin ? 'Create scenario' : 'Start practice call'}
        confirmingLabel={isAdmin ? 'Creating…' : 'Starting…'}
        dialogTitle={isAdmin ? 'Review scenario' : 'Review before practice'}
      />

      <PracticeVoiceCallOverlay
        open={activeCallSessionId !== null}
        sessionId={activeCallSessionId ?? ''}
        token={callToken}
        mode="ai-practice"
        onClose={() => {
          setActiveCallSessionId(null);
          setCallToken(null);
        }}
      />
    </div>
  );
}

function CustomPracticeCard({
  isAdmin = false,
  onStartText,
  onBuildFromDocument,
}: {
  isAdmin?: boolean;
  onStartText: (prompt: string) => Promise<void>;
  onBuildFromDocument: (input: { prompt: string; file: File }) => Promise<void>;
}) {
  return (
    <section className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 sm:p-6">
      <div className="flex items-start gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]">
          <Mic className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sn-xs font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
            {isAdmin ? 'Create scenario' : 'Custom practice'}
          </p>
          <h2 className="mt-1 text-sn-md font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Describe the prospect
          </h2>
          <p className="mt-1 max-w-[48ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
            {isAdmin
              ? 'Write the situation. Review the scenario before you assign it.'
              : 'Write the situation and start practice.'}
          </p>
        </div>
      </div>
      <div className="mt-5">
        <CustomPracticeComposer
          createScenarioMode={isAdmin}
          onStartText={onStartText}
          onBuildFromDocument={onBuildFromDocument}
        />
      </div>
    </section>
  );
}

// ─── Recommended strip ────────────────────────────────────────────────────────

function RecommendedScenarioBar({
  scenario,
  onOpen,
  onStart,
  starting,
  onDismiss,
}: {
  scenario: PlaygroundScenario;
  onOpen: () => void;
  onStart: () => void;
  starting: boolean;
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 flex-1 text-left text-sn-sm leading-snug text-[color:var(--t2)] hover:text-[color:var(--t1)]"
      >
        <span className="font-semibold text-[color:var(--t1)]">Recommended </span>
        {scenario.title}
      </button>
      <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
        <button
          type="button"
          onClick={onStart}
          disabled={starting}
          className="inline-flex h-8 items-center rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {starting ? 'Starting…' : 'Start practice'}
        </button>
        <button
          type="button"
          aria-label="Dismiss recommendation"
          onClick={onDismiss}
          className="inline-flex h-8 w-8 items-center justify-center text-sn-lg leading-none text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)]"
        >
          ×
        </button>
      </div>
    </div>
  );
}