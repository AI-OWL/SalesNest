'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Car,
  ChevronRight,
  Cpu,
  HeartPulse,
  Landmark,
  RefreshCw,
  Shield,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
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
import { CustomScenarioInput } from '@/features/playground/components/CustomScenarioInput';
import { cn } from '@/lib/utils';
import {
  TRAINING_HUB_CATEGORIES,
  filterScenariosByCategory,
  filterScenariosBySubcategory,
  type TrainingHubCategory,
  type TrainingHubIndustryIconId,
} from './trainingHubCatalog';
import { DASHBOARD_INDUSTRY_TO_HUB } from './industryContextMapping';
import type { TrainingHubCoachPreset } from '@/features/training/trainingCoachPlan';
import { CallDirectionSelector, type CallDirection } from './components/CallDirectionSelector';
import { TrainingCaseSelector, type TrainingCallCase } from './components/TrainingCaseSelector';
import { ScenarioPreviewDialog } from './components/ScenarioPreviewDialog';

const FIRST_INDUSTRY = TRAINING_HUB_CATEGORIES[0];

const CATEGORY_ICONS: Record<TrainingHubIndustryIconId, typeof Building2> = {
  car: Car,
  building: Building2,
  cpu: Cpu,
  landmark: Landmark,
  shield: Shield,
  heart: HeartPulse,
  store: Store,
  users: Users,
};

const PLAYGROUND_QUERY_KEY = ['playground-scenarios-hub'] as const;
/** Show a friendly message if AI bootstrap / scenario fetch takes longer than this. */
const SLOW_SCENARIO_FETCH_MS = 2800;

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2.5">
      <span
        className="h-3 w-0.5 shrink-0 rounded-full"
        style={{ background: 'var(--sn-red)' }}
        aria-hidden
      />
      <p
        className="text-[11px] font-semibold uppercase tracking-[0.14em]"
        style={{ color: 'var(--sn-text-3)' }}
      >
        {children}
      </p>
    </div>
  );
}

function trainingCaseLabel(c: TrainingHubCoachPreset['trainingPracticeCase']): string {
  if (c === 'worst_case') return 'Worst case';
  if (c === 'best_case') return 'Best case';
  return 'Typical';
}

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
        // Avoid showing another account's persisted vertical (zustand persist) when the fetch fails.
        setIndustryContext(INDUSTRY_CONTEXTS[0]);
        return;
      }
      const raw = String(res.data.industry_id ?? 'automobile')
        .trim()
        .toLowerCase();
      const normalized = raw.replace(/-/g, '_');
      const match =
        INDUSTRY_CONTEXTS.find((c) => c.id === normalized) ??
        INDUSTRY_CONTEXTS.find((c) => c.id === raw);
      setIndustryContext(match ?? INDUSTRY_CONTEXTS[0]);
    })();
    return () => {
      cancelled = true;
    };
  }, [setIndustryContext, user?.id]);
  const [coachBanner, setCoachBanner] = useState<string | null>(null);

  const [industryId, setIndustryId] = useState<string>(FIRST_INDUSTRY.id);
  /** Empty string = no focus chip selected; show all scenarios for the hub category. */
  const [focusId, setFocusId] = useState<string>('');
  const [callPracticeDirection, setCallPracticeDirection] = useState<CallDirection>('outbound');
  const [trainingPracticeCase, setTrainingPracticeCase] = useState<TrainingCallCase>('typical');
  const [showGeneratingScenariosBanner, setShowGeneratingScenariosBanner] = useState(false);
  const [showRegeneratingBanner, setShowRegeneratingBanner] = useState(false);
  const [previewScenario, setPreviewScenario] = useState<PlaygroundScenario | null>(null);
  const [previewStarting, setPreviewStarting] = useState(false);

  const { data, isPending, isError, error, refetch } = useQuery({
    // Include vertical so we refetch after industry-context sync (avoids stale cards vs UI hub).
    queryKey: [...PLAYGROUND_QUERY_KEY, user?.id, activeIndustryContext.id],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      // Backend bootstraps AI scenarios for the user's signup industry when none match their hub.
      return getPlaygroundScenarios(token);
    },
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!isPending) {
      setShowGeneratingScenariosBanner(false);
      return;
    }
    const t = window.setTimeout(
      () => setShowGeneratingScenariosBanner(true),
      SLOW_SCENARIO_FETCH_MS
    );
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
      queryClient.setQueryData(
        [...PLAYGROUND_QUERY_KEY, user?.id, activeIndustryContext.id],
        res
      );
    },
  });

  useEffect(() => {
    if (!regenerate.isPending) {
      setShowRegeneratingBanner(false);
      return;
    }
    const t = window.setTimeout(
      () => setShowRegeneratingBanner(true),
      SLOW_SCENARIO_FETCH_MS
    );
    return () => window.clearTimeout(t);
  }, [regenerate.isPending]);

  const category = useMemo(
    () => TRAINING_HUB_CATEGORIES.find((c) => c.id === industryId) ?? FIRST_INDUSTRY,
    [industryId]
  );

  const effectiveFocusId = useMemo(() => {
    return category.subcategories.find((s) => s.id === focusId)?.id ?? '';
  }, [category, focusId]);

  useLayoutEffect(() => {
    if (focusId && !category.subcategories.some((s) => s.id === focusId)) {
      setFocusId('');
    }
  }, [category, focusId]);

  const filteredPlaygroundForView = useMemo(() => {
    const inCat = filterScenariosByCategory(scenarios, category);
    if (!effectiveFocusId) return inCat;
    const sub = category.subcategories.find((s) => s.id === effectiveFocusId);
    if (!sub) return inCat;
    return filterScenariosBySubcategory(inCat, sub);
  }, [scenarios, category, effectiveFocusId]);

  const gridLoading = isPending;

  const showSlowScenarioBanner =
    (showGeneratingScenariosBanner && isPending) ||
    (showRegeneratingBanner && regenerate.isPending);
  const slowScenarioBannerText =
    regenerate.isPending && showRegeneratingBanner
      ? 'Regenerating your AI scenario set…'
      : 'Generating scenarios for your industry…';

  useEffect(() => {
    if (!coachPreset || appliedCoachPreset.current) return;
    appliedCoachPreset.current = true;
    if (coachPreset.industryId && coachPreset.focusId) {
      setIndustryId(coachPreset.industryId);
      // Initial hub: show every scenario for the coach-suggested vertical ("All").
      // Suggested focus still appears in the coach banner; user can narrow with chips.
      setFocusId('');
    }
    setTrainingPracticeCase(coachPreset.trainingPracticeCase);
    setCallPracticeDirection(coachPreset.callPracticeDirection);
    const cat = TRAINING_HUB_CATEGORIES.find((c) => c.id === coachPreset.industryId);
    const sub = cat?.subcategories.find((s) => s.id === coachPreset.focusId);
    if (cat && sub) {
      setCoachBanner(
        `${cat.label} · ${sub.label} · ${trainingCaseLabel(coachPreset.trainingPracticeCase)} · ${coachPreset.callPracticeDirection}`,
      );
    } else {
      setCoachBanner(
        `${trainingCaseLabel(coachPreset.trainingPracticeCase)} · ${coachPreset.callPracticeDirection} (from your history)`,
      );
    }
  }, [coachPreset]);

  /** Keep hub aligned with dashboard Industry Context (home) unless a coach preset locked industry+focus. */
  useEffect(() => {
    if (coachPreset?.industryId && coachPreset?.focusId) return;
    const hubId = DASHBOARD_INDUSTRY_TO_HUB[activeIndustryContext.id];
    if (!hubId) return;
    const cat = TRAINING_HUB_CATEGORIES.find((c) => c.id === hubId);
    if (!cat) return;
    setIndustryId(hubId);
    setFocusId('');
  }, [activeIndustryContext.id, coachPreset?.industryId, coachPreset?.focusId]);

  const handleConfirmPreviewStart = useCallback(async () => {
    if (!previewScenario) return;
    setPreviewStarting(true);
    try {
      const token = await getToken();
      if (!token) return;
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession(
        {
          scenario_id: previewScenario.id,
          call_direction: callPracticeDirection,
          training_case: trainingPracticeCase,
        },
        token
      );
      setPreviewScenario(null);
      router.push(`/training/${result.session_id}?mode=ai-practice`);
    } finally {
      setPreviewStarting(false);
    }
  }, [previewScenario, getToken, router, callPracticeDirection, trainingPracticeCase]);

  const openScenarioPreview = useCallback(async (scenario: PlaygroundScenario) => {
    setPreviewScenario(scenario);
  }, []);

  const handleCustomSubmit = useCallback(
    async (prompt: string) => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession(
        {
          custom_prompt: prompt,
          call_direction: callPracticeDirection,
          training_case: trainingPracticeCase,
        },
        token
      );
      router.push(`/training/${result.session_id}?mode=ai-practice`);
    },
    [getToken, router, callPracticeDirection, trainingPracticeCase]
  );

  const showDnaGate = !isPending && !hasCompanyDna && scenarios.length === 0;

  if (showDnaGate) {
    return (
      <div id="training-hub-practice" className="space-y-8">
        <div className="rounded-2xl border border-border/80 bg-gradient-to-br from-muted/30 via-card to-card p-6 sm:p-8 shadow-card">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-primary/15 bg-primary/10"
              aria-hidden
            >
              <Sparkles className="h-6 w-6 text-primary" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <SectionLabel>Start a session</SectionLabel>
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">AI practice</h2>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                Describe any buyer or seller and start practicing right away. Optional: add Company DNA in
                admin settings to tailor generated scenarios to your business.
              </p>
              {coachBanner && (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-left text-xs text-violet-800 dark:text-violet-100">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" aria-hidden />
                  <div className="min-w-0 flex-1">
                  <p className="font-bold text-violet-900 dark:text-violet-50">Tuned from your performance</p>
                  <p className="mt-0.5 leading-relaxed text-violet-800/95 dark:text-violet-200/95">{coachBanner}</p>
                  </div>
                  <button
                    type="button"
                  className="shrink-0 rounded-lg px-2 py-1 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20"
                    onClick={() => setCoachBanner(null)}
                    aria-label="Dismiss"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="grid max-w-5xl grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start lg:gap-10">
          <div className="min-w-0 lg:pr-2">
            <CallDirectionSelector
              idPrefix="hub-dna-gate"
              value={callPracticeDirection}
              onChange={setCallPracticeDirection}
              cardLayout="stacked"
            />
          </div>
          <div className="min-w-0 border-t border-border/60 pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <TrainingCaseSelector
              idPrefix="hub-dna-gate-case"
              value={trainingPracticeCase}
              onChange={setTrainingPracticeCase}
              cardLayout="stacked"
            />
          </div>
        </div>
        <CustomScenarioInput onSubmit={handleCustomSubmit} />
        <div className="rounded-2xl border border-dashed border-border/90 bg-muted/15 px-6 py-10 text-center shadow-sm sm:px-10">
          <div
            className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground"
            aria-hidden
          >
            <Building2 className="h-7 w-7" />
          </div>
          <p className="text-base font-bold text-foreground">Optional: Company DNA</p>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
            Company DNA helps generate scenarios aligned with your product and ICP. Custom scenarios above work
            anytime—no setup required.
          </p>
          <button
            type="button"
            onClick={() => router.push('/hatch/admin/company-dna')}
            className="mt-6 inline-flex items-center gap-1.5 px-5 py-2.5 bg-primary rounded-xl text-white text-xs font-bold shadow-btn-3d transition-all duration-100 hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[3px]"
          >
            Set up Company DNA
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div id="training-hub-practice" className="space-y-8 sm:space-y-10">
      <div className="rounded-2xl border border-border/80 bg-gradient-to-br from-muted/25 via-card to-card p-6 shadow-card sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-primary/15 bg-primary/10"
            aria-hidden
          >
            <Sparkles className="h-6 w-6 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <SectionLabel>Start a session</SectionLabel>
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">AI practice</h2>
            <p className="mt-2 max-w-4xl text-sm leading-relaxed text-muted-foreground">
              Your practice track matches the industry you chose when you joined. Pick a focus area, then
              start a voice session from a scenario card or describe your own client below.
            </p>
            {coachBanner && (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-left text-xs text-violet-800 dark:text-violet-100">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" aria-hidden />
                <div className="min-w-0 flex-1">
                    <p className="font-bold text-violet-900 dark:text-violet-50">Tuned from your performance</p>
                    <p className="mt-0.5 leading-relaxed text-violet-800/95 dark:text-violet-200/95">{coachBanner}</p>
                </div>
                <button
                  type="button"
                    className="shrink-0 rounded-lg px-2 py-1 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20"
                  onClick={() => setCoachBanner(null)}
                  aria-label="Dismiss"
                >
                  ×
                </button>
              </div>
            )}
            <div className="mt-5 grid max-w-5xl grid-cols-1 gap-8 border-t border-border/60 pt-5 lg:grid-cols-2 lg:items-start lg:gap-10">
              <div className="min-w-0 lg:pr-2">
                <CallDirectionSelector
                  idPrefix="hub-practice"
                  value={callPracticeDirection}
                  onChange={setCallPracticeDirection}
                  cardLayout="stacked"
                />
              </div>
              <div className="min-w-0 border-t border-border/60 pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
                <TrainingCaseSelector
                  idPrefix="hub-practice-case"
                  value={trainingPracticeCase}
                  onChange={setTrainingPracticeCase}
                  cardLayout="stacked"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {isError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-destructive">
          <span className="min-w-0">{error instanceof Error ? error.message : 'Failed to load scenarios'}</span>
          <button type="button" onClick={() => refetch()} className="shrink-0 font-bold hover:underline">
            Retry
          </button>
        </div>
      )}

      <section
        aria-label="Industry and focus"
        className="sn-panel-dark relative overflow-hidden rounded-2xl border border-border dark:border-white/10 shadow-[0_24px_80px_-32px_rgba(0,0,0,0.35)] dark:shadow-[0_24px_80px_-32px_rgba(0,0,0,0.55)]"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            background:
              'radial-gradient(ellipse 70% 50% at 10% 0%, rgba(99,102,241,0.12), transparent 55%), radial-gradient(ellipse 50% 40% at 90% 100%, rgba(139,92,246,0.1), transparent 50%)',
          }}
          aria-hidden
        />
        <div className="relative space-y-8 p-5 sm:p-8">
          <div aria-label="Industry context">
            <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <SectionLabel>Your vertical</SectionLabel>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                  Locked to your signup industry so scenarios, tone, and Hatch DNA stay consistent. Switching
                  industries isn&apos;t available — contact your admin if your business focus changed.
                </p>
              </div>
            </div>
            {isPending ? (
              <div className="flex max-w-md flex-col gap-3 rounded-2xl border border-border/40 bg-muted/20 p-4">
                <div className="aspect-[5/2] animate-pulse rounded-xl bg-muted" />
                <div className="h-3 w-40 animate-pulse rounded bg-muted" />
              </div>
            ) : (
              (() => {
                const cat =
                  TRAINING_HUB_CATEGORIES.find((c) => c.id === industryId) ?? FIRST_INDUSTRY;
                const Icon = CATEGORY_ICONS[cat.iconId];
                return (
                  <div
                    className={cn(
                      'flex max-w-lg flex-col rounded-2xl border text-left',
                      'border-primary/50 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-4 sm:p-5',
                      'shadow-[0_0_0_1px_rgba(99,102,241,0.25),0_12px_40px_-20px_rgba(99,102,241,0.35)]',
                    )}
                  >
                    <div className="mb-3 flex items-center gap-3">
                      <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-primary/35 bg-primary/10 text-primary">
                        <Icon className="h-8 w-8" aria-hidden />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">{cat.label}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{cat.description}</p>
                      </div>
                    </div>
                    <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/90">
                      AI scenarios · voice practice · Training Hub
                    </p>
                  </div>
                );
              })()
            )}
          </div>

          <div className="border-t border-border/60 pt-8" aria-label="Focus area">
            <SectionLabel>Focus area</SectionLabel>
            {isPending ? (
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-9 w-36 animate-pulse rounded-full bg-muted" />
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 rounded-2xl bg-muted/20 p-2 sm:p-2.5">
                <button
                  type="button"
                  onClick={() => setFocusId('')}
                  aria-pressed={!effectiveFocusId}
                  className={cn(
                    'rounded-full border px-4 py-2 text-xs font-semibold transition-all',
                    !effectiveFocusId
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-transparent bg-card/80 text-muted-foreground shadow-sm hover:border-primary/30 hover:text-foreground'
                  )}
                >
                  All
                </button>
                {category.subcategories.map((sub) => {
                  const active = sub.id === effectiveFocusId;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setFocusId(sub.id)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-full border px-4 py-2 text-xs font-semibold transition-all',
                        active
                          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                          : 'border-transparent bg-card/80 text-muted-foreground shadow-sm hover:border-primary/30 hover:text-foreground'
                      )}
                    >
                      {sub.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <section
        aria-label="Practice scenarios"
        className="space-y-6 rounded-2xl border border-border/80 bg-card/80 p-5 shadow-card backdrop-blur-sm sm:p-7"
      >
        <SectionLabel>Practice scenarios</SectionLabel>
        {showSlowScenarioBanner && (
          <div
            className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-left"
            role="status"
            aria-live="polite"
          >
            <Sparkles
              className="mt-0.5 h-4 w-4 shrink-0 animate-pulse text-primary"
              aria-hidden
            />
            <div>
              <p className="text-sm font-semibold text-foreground">{slowScenarioBannerText}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {regenerate.isPending && showRegeneratingBanner
                  ? 'Hang tight — the list will refresh when the new set is ready.'
                  : 'AI is building cards for your signup vertical. This can take up to a minute on first visit.'}
              </p>
            </div>
          </div>
        )}
        {gridLoading ? (
          <ScenarioGrid scenarios={[]} loading onSelect={openScenarioPreview} />
        ) : filteredPlaygroundForView.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/80 bg-muted/15 px-6 py-12 text-center sm:px-10">
            <p className="text-sm font-bold text-foreground">No scenarios for this focus yet</p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
              Try a different focus, tap Regenerate AI scenario set below, or describe your own client.
            </p>
          </div>
        ) : (
          <ScenarioGrid
            scenarios={filteredPlaygroundForView}
            loading={false}
            onSelect={openScenarioPreview}
          />
        )}

        <div className="border-t border-border/60 pt-6">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Or describe your own
          </p>
          <CustomScenarioInput onSubmit={handleCustomSubmit} className="shadow-sm" />
        </div>

        {!isPending && scenarios.length > 0 && (
          <div className="flex justify-center border-t border-border/50 pt-5">
            <button
              type="button"
              disabled={regenerate.isPending}
              onClick={() => regenerate.mutate()}
              className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-muted/20 px-4 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/25 hover:bg-primary/5 hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', regenerate.isPending && 'animate-spin')} />
              Regenerate AI scenario set
            </button>
          </div>
        )}
      </section>

      <ScenarioPreviewDialog
        scenario={previewScenario}
        open={previewScenario !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewScenario(null);
        }}
        onStart={handleConfirmPreviewStart}
        starting={previewStarting}
      />
    </div>
  );
}
