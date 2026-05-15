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
import { cn } from '@/lib/utils';
import {
  TRAINING_HUB_CATEGORIES,
  filterScenariosByCategory,
  filterScenariosBySubcategory,
} from './trainingHubCatalog';
import { DASHBOARD_INDUSTRY_TO_HUB } from './industryContextMapping';
import type { TrainingHubCoachPreset } from '@/features/training/trainingCoachPlan';
import { type CallDirection } from './components/CallDirectionSelector';
import { type TrainingCallCase } from './components/TrainingCaseSelector';
import { ScenarioPreviewDialog } from './components/ScenarioPreviewDialog';

const FIRST_INDUSTRY = TRAINING_HUB_CATEGORIES[0];
const PLAYGROUND_QUERY_KEY = ['playground-scenarios-hub'] as const;
const SLOW_SCENARIO_FETCH_MS = 2800;
const SCENARIO_PAGE_SIZE = 9;

const HUB_PANEL_CLASS = 'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40';
const HUB_SECTION_CLASS = HUB_PANEL_CLASS;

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
    <div className="flex min-w-[9.5rem] flex-1 flex-col gap-1 sm:max-w-[12rem]">
      <label className="text-[12px] font-medium text-[color:var(--t2)]">{label}</label>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className="w-full appearance-none rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] py-2 pl-3 pr-9 text-[13px] text-[color:var(--t1)] outline-none transition-colors cursor-pointer hover:border-[color:rgba(255,255,255,0.14)] focus:border-[color:var(--blue)]/50 focus:ring-2 focus:ring-[color:var(--blue)]/15"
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
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
        placeholder="e.g. skeptical CFO stalling on signature…"
        className="min-w-0 flex-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 text-[14px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] outline-none transition-colors focus:border-[color:var(--blue)]/50 focus:ring-2 focus:ring-[color:var(--blue)]/15"
      />
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!value.trim() || loading}
        className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-[13px] font-semibold text-white transition-opacity hover:bg-[color:var(--blue-h)] disabled:opacity-40 sm:min-w-[6.5rem]"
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
      if (res.error || !res.data) { setIndustryContext(INDUSTRY_CONTEXTS[0]); return; }
      const raw = String(res.data.industry_id ?? 'automobile').trim().toLowerCase();
      const normalized = raw.replace(/-/g, '_');
      const match =
        INDUSTRY_CONTEXTS.find((c) => c.id === normalized) ??
        INDUSTRY_CONTEXTS.find((c) => c.id === raw);
      setIndustryContext(match ?? INDUSTRY_CONTEXTS[0]);
    })();
    return () => { cancelled = true; };
  }, [setIndustryContext, user?.id]);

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
      return getPlaygroundScenarios(token);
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
    if (!effectiveFocusId) return inCat;
    const sub = category.subcategories.find((s) => s.id === effectiveFocusId);
    return sub ? filterScenariosBySubcategory(inCat, sub) : inCat;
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
  }, [coachPreset]);

  useEffect(() => {
    if (coachPreset?.industryId && coachPreset?.focusId) return;
    const hubId = DASHBOARD_INDUSTRY_TO_HUB[activeIndustryContext.id];
    if (!hubId) return;
    const cat = TRAINING_HUB_CATEGORIES.find((c) => c.id === hubId);
    if (!cat) return;
    setIndustryId(hubId);
    setFocusId('');
  }, [activeIndustryContext.id, coachPreset?.industryId, coachPreset?.focusId]);

  const openScenarioPreview = useCallback(async (scenario: PlaygroundScenario) => {
    setPreviewScenario(scenario);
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
      ? 'Regenerating your AI scenario set…'
      : 'Generating scenarios for your industry…';

  const focusPills = useMemo(
    () => [{ id: '', label: 'All topics' }, ...category.subcategories.map((s) => ({ id: s.id, label: s.label }))],
    [category],
  );

  // ── DNA gate ──────────────────────────────────────────────────────────────

  const showDnaGate = !isPending && !hasCompanyDna && scenarios.length === 0;

  if (showDnaGate) {
    return (
      <div id="training-hub-practice" className="space-y-8">
        <div className={cn(HUB_PANEL_CLASS, 'flex flex-wrap items-center gap-4 p-5 sm:p-6')}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-[color:var(--t1)]">Add Company DNA for tailored scenarios</p>
            <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">Or describe your own buyer below.</p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/hatch/admin/company-dna')}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[color:var(--blue-h)]"
          >
            Set up <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <section className="border-t border-[color:var(--line2)] pt-8">
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Describe your own buyer</h2>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">Type a situation and start a voice session.</p>
          <div className="mt-4">
            <CustomInput onSubmit={handleCustomSubmit} />
          </div>
        </section>
      </div>
    );
  }

  // ── Main UI ───────────────────────────────────────────────────────────────

  return (
    <div id="training-hub-practice" className="space-y-8">
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">Scenarios</h2>
          {!isPending && scenarios.length > 0 && (
            <button
              type="button"
              disabled={regenerate.isPending}
              onClick={() => regenerate.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3 py-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:text-[color:var(--t1)] disabled:opacity-40"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', regenerate.isPending && 'animate-spin')} />
              Regenerate
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <Select
            label="Direction"
            value={callPracticeDirection}
            onChange={setCallPracticeDirection}
            options={[
              { value: 'outbound', label: 'Outbound' },
              { value: 'inbound', label: 'Inbound' },
            ]}
          />
          <Select
            label="Difficulty"
            value={trainingPracticeCase}
            onChange={setTrainingPracticeCase}
            options={[
              { value: 'best_case', label: 'Best case' },
              { value: 'typical', label: 'Typical' },
              { value: 'worst_case', label: 'Worst case' },
            ]}
          />
        </div>

        {isPending ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-9 w-24 animate-pulse rounded-full bg-[color:var(--s3)]" />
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
                    'rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors',
                    isActive
                      ? 'border-[color:var(--blue)]/40 bg-[color:var(--blue)]/15 text-[color:var(--blue)]'
                      : 'border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:border-[color:rgba(255,255,255,0.12)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}

        {showSlowScenarioBanner && (
          <div
            className="flex items-center gap-3 rounded-lg border border-[color:var(--blue)]/25 bg-[color:var(--blue)]/8 px-4 py-3"
            role="status"
            aria-live="polite"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <p className="text-[13px] text-[color:var(--t2)]">{slowScenarioBannerText}</p>
          </div>
        )}

        {isError && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-red-500/25 bg-red-500/[0.07] px-4 py-3 text-[13px] text-red-300">
            <span>{error instanceof Error ? error.message : 'Failed to load scenarios'}</span>
            <button type="button" onClick={() => refetch()} className="font-semibold hover:underline">
              Retry
            </button>
          </div>
        )}

        <div>
          {isPending ? (
            <ScenarioGrid scenarios={[]} loading onSelect={openScenarioPreview} />
          ) : filteredScenarios.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[color:var(--line2)] py-12 text-center">
              <p className="text-[14px] font-medium text-[color:var(--t1)]">No scenarios match these filters</p>
              <p className="mx-auto mt-1 max-w-sm text-[13px] text-[color:var(--t2)]">
                Try another topic or regenerate the set.
              </p>
            </div>
          ) : (
            <>
              <ScenarioGrid scenarios={visibleScenarios} loading={false} onSelect={openScenarioPreview} />

              {filteredScenarios.length > 0 && (
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[color:var(--line2)] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-35"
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
                                : 'border border-[color:var(--line2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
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
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[color:var(--line2)] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-35"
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

      <section className="border-t border-[color:var(--line2)] pt-8">
        <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          Describe your own buyer
        </h2>
        <p className="mt-1 text-[13px] text-[color:var(--t2)]">
          Type a situation and start a voice session.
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
