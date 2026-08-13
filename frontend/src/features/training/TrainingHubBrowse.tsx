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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { INDUSTRY_CONTEXTS, useIndustryContextStore } from '@/store/industryContextStore';
import { authFetch } from '@/lib/api/authFetch';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import {
  generatePlaygroundScenarios,
  getPlaygroundScenarios,
  startPlaygroundSession,
  type PlaygroundScenario,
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
  filterScenariosBySubcategory,
} from './trainingHubCatalog';
import { resolveDashboardIndustryToHub } from './industryContextMapping';
import type { TrainingHubCoachPreset } from '@/features/training/trainingCoachPlan';
import { type CallDirection } from './components/CallDirectionSelector';
import { type TrainingCallCase } from './components/TrainingCaseSelector';
import { ScenarioPreviewDialog } from './components/ScenarioPreviewDialog';
import { CustomPracticeComposer } from './components/CustomPracticeComposer';
import { DocumentScenarioReviewDialog } from './components/DocumentScenarioReviewDialog';
import { PracticeVoiceCallOverlay } from './components/PracticeVoiceCallOverlay';
import {
  createPlaygroundScenarioDraft,
  type PlaygroundConfirmedScenario,
  type PlaygroundScenarioDraft,
} from '@/features/training/api/playgroundScenarioDraft';

const FIRST_INDUSTRY = TRAINING_HUB_CATEGORIES[0];
const PLAYGROUND_QUERY_KEY = ['playground-scenarios-hub'] as const;
const SLOW_SCENARIO_FETCH_MS = 2800;
const SCENARIO_PAGE_SIZE = 9;

/** Soft panel surface for custom practice / DNA gate (no hard borders). */
const HUB_SECTION_CLASS = 'rounded-2xl bg-[color:var(--s2)]/70 p-6 sm:p-7';

export function TrainingHubBrowse({ coachPreset }: { coachPreset?: TrainingHubCoachPreset | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const appliedCoachPreset = useRef(false);
  const openedReplayScenario = useRef<string | null>(null);
  const { user, getToken } = useAuthStore();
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
        return;
      }
      const raw = String(res.data.industry_id ?? 'automobile').trim().toLowerCase();
      const normalized = raw.replace(/-/g, '_');
      const match =
        INDUSTRY_CONTEXTS.find((c) => c.id === normalized) ??
        INDUSTRY_CONTEXTS.find((c) => c.id === raw);
      setIndustryContext(match ?? INDUSTRY_CONTEXTS[0]);
      setIndustryId(resolveDashboardIndustryToHub(normalized));
      setFocusId('');
    })();
    return () => { cancelled = true; };
  }, [setIndustryContext, user?.id]);

  const [coachBanner, setCoachBanner] = useState<string | null>(null);
  const [industryId, setIndustryId] = useState<string>(FIRST_INDUSTRY.id);
  const [focusId, setFocusId] = useState<string>('');
  const [callPracticeDirection, setCallPracticeDirection] = useState<CallDirection>('outbound');
  const [trainingPracticeCase, setTrainingPracticeCase] = useState<TrainingCallCase>('typical');
  const [showRegeneratingBanner, setShowRegeneratingBanner] = useState(false);
  const [previewScenario, setPreviewScenario] = useState<PlaygroundScenario | null>(null);
  const [previewStarting, setPreviewStarting] = useState(false);
  const [scenarioDraft, setScenarioDraft] = useState<PlaygroundScenarioDraft | null>(null);
  const [draftReviewOpen, setDraftReviewOpen] = useState(false);
  const [draftConfirming, setDraftConfirming] = useState(false);
  const [currentScenarioPage, setCurrentScenarioPage] = useState(1);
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
    staleTime: 30_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const scenarios = useMemo(() => data?.scenarios ?? [], [data?.scenarios]);
  const hasCompanyDna = data?.has_company_dna ?? false;

  const regenerate = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      return generatePlaygroundScenarios(token);
    },
    onSuccess: (res) => {
      queryClient.setQueryData([...PLAYGROUND_QUERY_KEY, user?.id], res);
    },
  });

  useEffect(() => {
    if (!regenerate.isPending) { setShowRegeneratingBanner(false); return; }
    const t = window.setTimeout(() => setShowRegeneratingBanner(true), SLOW_SCENARIO_FETCH_MS);
    return () => window.clearTimeout(t);
  }, [regenerate.isPending]);

  const category = useMemo(
    () => TRAINING_HUB_CATEGORIES.find((c) => c.id === industryId) ?? FIRST_INDUSTRY,
    [industryId],
  );

  const effectiveFocusId = useMemo(
    () => category.subcategories.find((s) => s.id === focusId)?.id ?? '',
    [category, focusId],
  );

  useLayoutEffect(() => {
    if (focusId && !category.subcategories.some((s) => s.id === focusId)) setFocusId('');
  }, [category, focusId]);

  const filteredScenarios = useMemo(() => {
    // Never fall back to other industries — that caused RE focus chips with auto cards.
    const inCat = filterScenariosByCategory(scenarios, category);
    if (!effectiveFocusId) return inCat;
    const sub = category.subcategories.find((s) => s.id === effectiveFocusId);
    if (!sub) return inCat;
    const focused = filterScenariosBySubcategory(inCat, sub);
    return focused.length > 0 ? focused : inCat;
  }, [scenarios, category, effectiveFocusId]);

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
  }, [industryId, effectiveFocusId, callPracticeDirection, trainingPracticeCase, scenarios.length]);

  // Profile / DNA industry is the source of truth for Focus Area terminology.
  useEffect(() => {
    const hubId =
      (typeof data?.hub_id === 'string' && data.hub_id.trim()
        ? data.hub_id.trim().toLowerCase()
        : null) || resolveDashboardIndustryToHub(activeIndustryContext.id);
    const cat = TRAINING_HUB_CATEGORIES.find((c) => c.id === hubId);
    if (!cat) return;
    setIndustryId(hubId);
    setFocusId((prev) => (cat.subcategories.some((s) => s.id === prev) ? prev : ''));
  }, [activeIndustryContext.id, data?.hub_id]);

  useEffect(() => {
    if (!coachPreset || appliedCoachPreset.current) return;
    appliedCoachPreset.current = true;
    setTrainingPracticeCase(coachPreset.trainingPracticeCase);
    setCallPracticeDirection(coachPreset.callPracticeDirection);

    const profileCat =
      TRAINING_HUB_CATEGORIES.find((c) => c.id === industryId) ??
      TRAINING_HUB_CATEGORIES.find(
        (c) => c.id === resolveDashboardIndustryToHub(activeIndustryContext.id),
      );
    // Only apply a coach focus chip when it belongs to the org's industry.
    const focusOk =
      Boolean(coachPreset.focusId) &&
      Boolean(profileCat?.subcategories.some((s) => s.id === coachPreset.focusId));
    if (focusOk && coachPreset.focusId) {
      setFocusId(coachPreset.focusId);
    }
    const sub = profileCat?.subcategories.find((s) => s.id === (focusOk ? coachPreset.focusId : ''));
    setCoachBanner(
      profileCat && sub
        ? `${profileCat.label} · ${sub.label} · ${coachPreset.callPracticeDirection}`
        : profileCat
          ? `${profileCat.label} · ${coachPreset.callPracticeDirection}`
          : `${coachPreset.callPracticeDirection} (from your history)`,
    );
  }, [coachPreset, industryId, activeIndustryContext.id]);

  const openScenarioPreview = useCallback(async (scenario: PlaygroundScenario) => {
    setPreviewScenario(scenario);
  }, []);

  // Practice-again from results: open the same Training Hub scenario.
  useEffect(() => {
    if (typeof window === 'undefined' || scenarios.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const scenarioId = params.get('scenario')?.trim() ?? '';
    if (!scenarioId) return;
    if (openedReplayScenario.current === scenarioId) return;

    const match = scenarios.find((s) => s.id === scenarioId);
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
  }, [scenarios, router]);

  const beginPracticeCall = useCallback(async (sessionId: string) => {
    const token = await getToken();
    if (!token) return;
    setCallToken(token);
    setActiveCallSessionId(sessionId);
  }, [getToken]);

  const handleConfirmPreviewStart = useCallback(async () => {
    if (!previewScenario) return;
    setPreviewStarting(true);
    try {
      const token = await getToken();
      if (!token) return;
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession(
        { scenario_id: previewScenario.id, call_direction: callPracticeDirection, training_case: trainingPracticeCase },
        token,
      );
      setPreviewScenario(null);
      await beginPracticeCall(result.session_id);
    } finally { setPreviewStarting(false); }
  }, [previewScenario, getToken, beginPracticeCall, callPracticeDirection, trainingPracticeCase]);

  const handleCustomSubmit = useCallback(async (prompt: string) => {
    const token = await getToken();
    if (!token) throw new Error('Not signed in');
    useVoiceSessionStore.getState().disconnect();
    const result = await startPlaygroundSession(
      { custom_prompt: prompt, call_direction: callPracticeDirection, training_case: trainingPracticeCase },
      token,
    );
    await beginPracticeCall(result.session_id);
  }, [getToken, beginPracticeCall, callPracticeDirection, trainingPracticeCase]);

  const handleBuildFromDocument = useCallback(async (input: { prompt: string; file: File }) => {
    const draft = await createPlaygroundScenarioDraft({
      userPrompt: input.prompt,
      file: input.file,
    });
    setScenarioDraft(draft);
    setDraftReviewOpen(true);
  }, []);

  const handleConfirmDraft = useCallback(async (confirmed: PlaygroundConfirmedScenario) => {
    setDraftConfirming(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession(
        {
          confirmed_scenario: confirmed,
          call_direction: callPracticeDirection,
          training_case: trainingPracticeCase,
        },
        token,
      );
      setDraftReviewOpen(false);
      setScenarioDraft(null);
      await beginPracticeCall(result.session_id);
    } finally {
      setDraftConfirming(false);
    }
  }, [getToken, beginPracticeCall, callPracticeDirection, trainingPracticeCase]);

  const showRegeneratingNotice = showRegeneratingBanner && regenerate.isPending;

  const focusPills = useMemo(
    () => [{ id: '', label: 'All topics' }, ...category.subcategories.map((s) => ({ id: s.id, label: s.label }))],
    [category],
  );

  // ── DNA gate ──────────────────────────────────────────────────────────────

  const showDnaGate = !isPending && !hasCompanyDna && scenarios.length === 0;

  if (showDnaGate) {
    return (
      <div id="training-hub-practice" className="space-y-5">
        {coachBanner && <CoachBar text={coachBanner} onDismiss={() => setCoachBanner(null)} />}

        <section className={cn(HUB_SECTION_CLASS, 'flex items-center gap-5')}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">Optional: Company DNA</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
              Unlock scenarios tailored to your product and ICP.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/hatch/admin/company-dna')}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            Set up <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </section>

        <section className={HUB_SECTION_CLASS}>
          <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Custom practice
          </p>
          <h2 className="text-[15px] font-bold tracking-[-0.02em] text-[color:var(--t1)]">
            Describe your own client
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
            Type a buyer or situation and jump straight into a voice session.
          </p>
          <div className="mt-4">
            <CustomPracticeComposer
              onStartText={handleCustomSubmit}
              onBuildFromDocument={handleBuildFromDocument}
            />
          </div>
        </section>
      </div>
    );
  }

  // ── Main UI ───────────────────────────────────────────────────────────────

  return (
    <div id="training-hub-practice" className="space-y-5">
      {coachBanner && <CoachBar text={coachBanner} onDismiss={() => setCoachBanner(null)} />}

      {/* ── Scenario library (floating on canvas) ───────────────────────── */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Scenario library
            </p>
            <h2 className="text-[17px] font-semibold tracking-tight text-[color:var(--t1)]">
              Predefined scenarios
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
              Pick a focus area, then open a card to preview and start.
            </p>
          </div>

          {!isPending && (scenarios.length > 0 || hasCompanyDna) ? (
            <button
              type="button"
              disabled={regenerate.isPending}
              onClick={() => regenerate.mutate()}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg px-3 py-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', regenerate.isPending && 'animate-spin')} />
              {scenarios.length === 0 ? 'Generate scenarios' : 'Regenerate'}
            </button>
          ) : null}
        </div>

        {isPending ? (
          <RouteMorphLoading label="Loading scenarios" variant="embedded" />
        ) : (
          <>
        <div>
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
            Focus area
          </p>
          <div className="flex flex-wrap gap-2">
            {focusPills.map((pill) => {
              const isActive = (pill.id || '') === effectiveFocusId;
              return (
                <button
                  key={pill.id || 'all'}
                  type="button"
                  onClick={() => setFocusId(pill.id)}
                  aria-pressed={isActive}
                  className={cn(
                    'rounded-full px-4 py-2 text-[12px] font-medium transition-colors',
                    isActive ? TRAINING_FOCUS_PILL_ACTIVE : TRAINING_FOCUS_PILL_IDLE,
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {showRegeneratingNotice ? (
          <div
            className="flex items-center gap-3 rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-4 py-3"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[color:var(--blue)]" aria-hidden />
            <div>
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                Regenerating your Hatch scenario set…
              </p>
              <p className="text-[12px] text-[color:var(--t2)]">
                Hang tight — the list will refresh when the new set is ready.
              </p>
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
              <p className="text-[13px] font-medium text-[color:var(--t1)]">
                {scenarios.length === 0 ? 'No scenarios in your workspace yet' : 'No scenarios for this focus yet'}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-[13px] text-[color:var(--t2)]">
                {scenarios.length === 0
                  ? hasCompanyDna
                    ? 'Tap Generate scenarios above — Hatch builds practice cards from your Company DNA (first load can take up to a minute).'
                    : 'Ask your admin to complete Company DNA, or use custom practice below to describe a buyer and start a call.'
                  : 'Try another focus area, regenerate, or use custom practice below.'}
              </p>
            </div>
          ) : (
            <>
              <ScenarioGrid
                scenarios={visibleScenarios}
                loading={false}
                onSelect={openScenarioPreview}
                variant="soft"
              />

              {filteredScenarios.length > 0 ? (
                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[12px] tabular-nums text-[color:var(--t3)]">
                    {(safeScenarioPage - 1) * SCENARIO_PAGE_SIZE + 1}
                    –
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
                          <span key={`scenario-ellipsis-${i}`} className="w-8 text-center text-[12px] text-[color:var(--t2)]">
                            …
                          </span>
                        ) : (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setCurrentScenarioPage(p as number)}
                            className={cn(
                              'inline-flex h-8 w-8 items-center justify-center rounded-lg text-[12px] font-semibold tabular-nums transition-colors',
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

      <section className={HUB_SECTION_CLASS}>
        <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
          Custom practice
        </p>
        <h2 className="text-[15px] font-bold tracking-[-0.02em] text-[color:var(--t1)]">
          Describe your own client
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
          Or skip the grid — type a situation and start immediately.
        </p>
        <div className="mt-4">
          <CustomPracticeComposer
            onStartText={handleCustomSubmit}
            onBuildFromDocument={handleBuildFromDocument}
          />
        </div>
      </section>

      <ScenarioPreviewDialog
        scenario={previewScenario}
        open={previewScenario !== null}
        onOpenChange={(open) => { if (!open) setPreviewScenario(null); }}
        onStart={handleConfirmPreviewStart}
        starting={previewStarting}
      />

      <DocumentScenarioReviewDialog
        draft={scenarioDraft}
        open={draftReviewOpen}
        onOpenChange={(open) => {
          setDraftReviewOpen(open);
          if (!open) setScenarioDraft(null);
        }}
        onConfirm={handleConfirmDraft}
        confirming={draftConfirming}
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

// ─── Coach bar ────────────────────────────────────────────────────────────────

function CoachBar({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-4 py-3">
      <p className="flex-1 text-[13px] text-[color:var(--t2)]">
        <span className="font-semibold text-[color:var(--t1)]">Recommended · </span>{text}
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="text-[18px] leading-none text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)]"
      >
        ×
      </button>
    </div>
  );
}