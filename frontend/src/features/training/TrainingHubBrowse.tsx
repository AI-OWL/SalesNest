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
import { ArrowRight, Building2, ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Sparkles } from 'lucide-react';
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
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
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

const FIRST_INDUSTRY = TRAINING_HUB_CATEGORIES[0];
const PLAYGROUND_QUERY_KEY = ['playground-scenarios-hub'] as const;
const SLOW_SCENARIO_FETCH_MS = 2800;
const SCENARIO_PAGE_SIZE = 9;

const HUB_SECTION_CLASS = cn(
  WORKSPACE_CARD_CLASS,
  'shadow-[0_18px_42px_-28px_rgba(0,0,0,0.5)] dark:shadow-[0_18px_42px_-28px_rgba(0,0,0,0.72)]',
);

// ─── Select dropdown ──────────────────────────────────────────────────────────

function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
        {label}
      </label>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className="w-full appearance-none rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] py-2.5 pl-4 pr-10 text-[13px] font-medium text-[color:var(--t1)] outline-none transition-colors cursor-pointer hover:border-[color:var(--line)] focus:border-[color:var(--bb)]"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--t3)]" aria-hidden />
      </div>
    </div>
  );
}

// ─── Custom input ─────────────────────────────────────────────────────────────

function CustomInput({ onSubmit }: { onSubmit: (prompt: string) => Promise<void> }) {
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    const trimmed = value.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    try { await onSubmit(trimmed); } finally { setLoading(false); }
  };

  return (
    <div className="flex gap-2.5">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
        placeholder="e.g. skeptical CFO at a logistics company, stalling on signature…"
        className="flex-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] outline-none transition-colors focus:border-[color:var(--bb)]"
      />
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!value.trim() || loading}
        className="flex shrink-0 items-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 py-3 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40 active:scale-[0.98]"
      >
        {loading
          ? <RefreshCw className="h-4 w-4 animate-spin" />
          : <><span>Start</span><ArrowRight className="h-4 w-4" /></>
        }
      </button>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function TrainingHubBrowse({ coachPreset }: { coachPreset?: TrainingHubCoachPreset | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const appliedCoachPreset = useRef(false);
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
  const [showGeneratingScenariosBanner, setShowGeneratingScenariosBanner] = useState(false);
  const [showRegeneratingBanner, setShowRegeneratingBanner] = useState(false);
  const [previewScenario, setPreviewScenario] = useState<PlaygroundScenario | null>(null);
  const [previewStarting, setPreviewStarting] = useState(false);
  const [currentScenarioPage, setCurrentScenarioPage] = useState(1);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: [...PLAYGROUND_QUERY_KEY, user?.id, activeIndustryContext.id],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      let data = await getPlaygroundScenarios(token);
      if (data.scenarios.length === 0 && data.has_company_dna) {
        data = await generatePlaygroundScenarios(token);
      }
      return data;
    },
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!isPending) { setShowGeneratingScenariosBanner(false); return; }
    const t = window.setTimeout(() => setShowGeneratingScenariosBanner(true), SLOW_SCENARIO_FETCH_MS);
    return () => window.clearTimeout(t);
  }, [isPending]);

  const scenarios = useMemo(() => data?.scenarios ?? [], [data?.scenarios]);
  const hasCompanyDna = data?.has_company_dna ?? false;

  const regenerate = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      return generatePlaygroundScenarios(token);
    },
    onSuccess: (res) => {
      queryClient.setQueryData([...PLAYGROUND_QUERY_KEY, user?.id, activeIndustryContext.id], res);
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
    const inCat = filterScenariosByCategory(scenarios, category);
    const bucket = inCat.length > 0 ? inCat : scenarios;
    if (!effectiveFocusId) return bucket;
    const sub = category.subcategories.find((s) => s.id === effectiveFocusId);
    const focused = sub ? filterScenariosBySubcategory(bucket, sub) : bucket;
    return focused.length > 0 ? focused : bucket;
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

  useEffect(() => {
    if (!coachPreset || appliedCoachPreset.current) return;
    appliedCoachPreset.current = true;
    if (coachPreset.industryId && coachPreset.focusId) {
      setIndustryId(coachPreset.industryId);
      setFocusId('');
    }
    setTrainingPracticeCase(coachPreset.trainingPracticeCase);
    setCallPracticeDirection(coachPreset.callPracticeDirection);
    const cat = TRAINING_HUB_CATEGORIES.find((c) => c.id === coachPreset.industryId);
    const sub = cat?.subcategories.find((s) => s.id === coachPreset.focusId);
    setCoachBanner(
      cat && sub
        ? `${cat.label} · ${sub.label} · ${coachPreset.callPracticeDirection}`
        : `${coachPreset.callPracticeDirection} (from your history)`,
    );
  }, [coachPreset]);

  useEffect(() => {
    if (coachPreset?.industryId && coachPreset?.focusId) return;
    const hubId = resolveDashboardIndustryToHub(activeIndustryContext.id);
    const cat = TRAINING_HUB_CATEGORIES.find((c) => c.id === hubId);
    if (!cat) return;
    setIndustryId(hubId);
    setFocusId('');
  }, [activeIndustryContext.id, coachPreset?.industryId, coachPreset?.focusId]);

  const openScenarioPreview = useCallback(async (scenario: PlaygroundScenario) => {
    setPreviewScenario(scenario);
    void import('@/app/training/[sessionId]/page');
  }, []);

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
      router.push(`/training/${result.session_id}?mode=ai-practice`);
    } finally { setPreviewStarting(false); }
  }, [previewScenario, getToken, router, callPracticeDirection, trainingPracticeCase]);

  const handleCustomSubmit = useCallback(async (prompt: string) => {
    const token = await getToken();
    if (!token) throw new Error('Not signed in');
    useVoiceSessionStore.getState().disconnect();
    const result = await startPlaygroundSession(
      { custom_prompt: prompt, call_direction: callPracticeDirection, training_case: trainingPracticeCase },
      token,
    );
    router.push(`/training/${result.session_id}?mode=ai-practice`);
  }, [getToken, router, callPracticeDirection, trainingPracticeCase]);

  const showSlowScenarioBanner =
    (showGeneratingScenariosBanner && isPending) ||
    (showRegeneratingBanner && regenerate.isPending);
  const slowScenarioBannerText =
    regenerate.isPending && showRegeneratingBanner
      ? 'Regenerating your Hatch scenario set…'
      : 'Generating scenarios for your industry…';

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

        <section className={cn(HUB_SECTION_CLASS, 'flex items-center gap-5 p-6 sm:p-7')}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] text-[color:var(--blue)]">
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

        <section className={cn(HUB_SECTION_CLASS, 'p-6 sm:p-7')}>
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
            <CustomInput onSubmit={handleCustomSubmit} />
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
      <section className="space-y-5">

        {/* Section header + controls row */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Scenario library
            </p>
            <h2 className="text-[15px] font-bold tracking-[-0.02em] text-[color:var(--t1)]">Predefined scenarios</h2>
            <p className="mt-1 text-[13px] text-[color:var(--t2)]">
              Pick call direction and focus — then open a card to preview and start.
            </p>
          </div>

          {/* Regenerate — top right of section */}
          {!isPending && (scenarios.length > 0 || hasCompanyDna) && (
            <button
              type="button"
              disabled={regenerate.isPending}
              onClick={() => regenerate.mutate()}
              className="flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-all hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] disabled:opacity-40"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', regenerate.isPending && 'animate-spin')} />
              {scenarios.length === 0 ? 'Generate scenarios' : 'Regenerate'}
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <Select
            label="Direction"
            value={callPracticeDirection}
            onChange={setCallPracticeDirection}
            options={[
              { value: 'outbound', label: 'Outbound Prospect' },
              { value: 'inbound', label: 'Inbound Prospect' },
            ]}
          />
        </div>

        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
            Focus area
          </p>
          {isPending ? (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-9 w-28 animate-pulse rounded-full bg-[color:var(--s3)]" />
              ))}
            </div>
          ) : (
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
                      'rounded-full border px-4 py-2 text-[12px] font-semibold transition-all',
                      isActive
                        ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/18 text-[color:var(--blue)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Slow-load notice */}
        {showSlowScenarioBanner && (
          <div
            className="mt-5 flex items-center gap-3 rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-4 py-3"
            role="status"
            aria-live="polite"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse text-[color:var(--blue)]" />
            <div>
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">{slowScenarioBannerText}</p>
              <p className="text-[12px] text-[color:var(--t2)]">
                {regenerate.isPending && showRegeneratingBanner
                  ? 'Hang tight — the list will refresh when the new set is ready.'
                  : 'Hatch is building cards for your signup vertical. This can take up to a minute on first visit.'}
              </p>
            </div>
          </div>
        )}

        {/* Error */}
        {isError && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-red-500/25 bg-red-500/[0.07] px-4 py-3 text-[13px] text-red-300">
            <span>{error instanceof Error ? error.message : 'Failed to load scenarios'}</span>
            <button type="button" onClick={() => refetch()} className="font-semibold hover:underline">
              Retry
            </button>
          </div>
        )}

        {/* Cards */}
        <div className="mt-6">
          {isPending ? (
            <ScenarioGrid scenarios={[]} loading onSelect={openScenarioPreview} />
          ) : filteredScenarios.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[color:var(--line2)] py-14 text-center">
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
              <ScenarioGrid scenarios={visibleScenarios} loading={false} onSelect={openScenarioPreview} />

              {filteredScenarios.length > 0 && (
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[12px] tabular-nums text-[color:var(--t2)]">
                    {(safeScenarioPage - 1) * SCENARIO_PAGE_SIZE + 1}
                    –
                    {Math.min(safeScenarioPage * SCENARIO_PAGE_SIZE, filteredScenarios.length)} of {filteredScenarios.length}
                  </p>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCurrentScenarioPage((p) => Math.max(1, p - 1))}
                      disabled={safeScenarioPage <= 1}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-35"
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
                                : 'border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]',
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
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-35"
                      aria-label="Next page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* ── Custom practice ─────────────────────────────────────────────── */}
      <section className={cn(HUB_SECTION_CLASS, 'p-6 sm:p-7')}>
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
          <CustomInput onSubmit={handleCustomSubmit} />
        </div>
      </section>

      <ScenarioPreviewDialog
        scenario={previewScenario}
        open={previewScenario !== null}
        onOpenChange={(open) => { if (!open) setPreviewScenario(null); }}
        onStart={handleConfirmPreviewStart}
        starting={previewStarting}
      />
    </div>
  );
}

// ─── Coach bar ────────────────────────────────────────────────────────────────

function CoachBar({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <div className={cn(
      HUB_SECTION_CLASS,
      'flex items-center gap-3 border-[color:var(--bb)] bg-[color:var(--blue)]/8 px-4 py-3',
    )}>
      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
      <p className="flex-1 text-[12px] text-[color:var(--t2)]">
        <span className="font-semibold text-[color:var(--t1)]">Recommended · </span>{text}
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="text-[16px] leading-none text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)]"
      >
        ×
      </button>
    </div>
  );
}