'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  ChevronLeft,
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
  fetchPredefinedScenarios,
  startPredefinedScenarioSession,
  predefinedMatchesFocus,
} from '@/features/training/api/trainingHubPredefined';
import { predefinedCardToGridScenario, type TrainingHubMergedScenario } from '@/features/training/hubScenario';
import {
  TRAINING_HUB_CATEGORIES,
  filterScenariosByCategory,
  filterScenariosBySubcategory,
  type TrainingHubCategory,
  type TrainingHubIndustryIconId,
} from './trainingHubCatalog';
import { CallDirectionSelector, type CallDirection } from './components/CallDirectionSelector';
import { TrainingCaseSelector, type TrainingCallCase } from './components/TrainingCaseSelector';

const FIRST_INDUSTRY = TRAINING_HUB_CATEGORIES[0];
const FIRST_FOCUS_ID = FIRST_INDUSTRY.subcategories[0]?.id ?? '';

const CATEGORY_ICONS: Record<TrainingHubIndustryIconId, typeof Building2> = {
  building: Building2,
  cpu: Cpu,
  landmark: Landmark,
  shield: Shield,
  heart: HeartPulse,
  store: Store,
  users: Users,
};

const PLAYGROUND_QUERY_KEY = ['playground-scenarios-hub'] as const;
const PREDEFINED_QUERY_KEY = ['training-hub-predefined-catalog'] as const;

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

function HubSubsectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="space-y-1 border-l-2 border-primary/20 pl-4">
      <p className="text-sm font-bold tracking-tight text-foreground">{title}</p>
      {subtitle ? (
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">{subtitle}</p>
      ) : null}
    </div>
  );
}

export function TrainingHubBrowse() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const shelfRef = useRef<HTMLDivElement>(null);
  const { user, getToken } = useAuthStore();
  const userDisplayName =
    (user?.user_metadata as Record<string, string | undefined> | undefined)?.full_name?.trim() ||
    user?.email ||
    undefined;

  const [industryId, setIndustryId] = useState<string>(FIRST_INDUSTRY.id);
  const [focusId, setFocusId] = useState<string>(FIRST_FOCUS_ID);
  const [callPracticeDirection, setCallPracticeDirection] = useState<CallDirection>('outbound');
  const [trainingPracticeCase, setTrainingPracticeCase] = useState<TrainingCallCase>('typical');
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: [...PLAYGROUND_QUERY_KEY, user?.id],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      let res = await getPlaygroundScenarios(token);
      if (res.scenarios.length === 0 && res.has_company_dna) {
        res = await generatePlaygroundScenarios(token);
      }
      return res;
    },
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });

  const {
    data: predefinedRaw,
    isPending: isPredefinedPending,
    isError: isPredefinedError,
    error: predefinedError,
    refetch: refetchPredefined,
  } = useQuery({
    queryKey: [...PREDEFINED_QUERY_KEY, user?.id],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      return fetchPredefinedScenarios(token);
    },
    enabled: Boolean(user?.id),
    staleTime: 300_000,
  });

  const scenarios = useMemo(() => data?.scenarios ?? [], [data?.scenarios]);
  const hasCompanyDna = data?.has_company_dna ?? false;
  const predefinedCards = useMemo(() => predefinedRaw ?? [], [predefinedRaw]);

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

  const category = useMemo(
    () => TRAINING_HUB_CATEGORIES.find((c) => c.id === industryId) ?? FIRST_INDUSTRY,
    [industryId]
  );

  const effectiveFocusId = useMemo(() => {
    return (
      category.subcategories.find((s) => s.id === focusId)?.id ??
      category.subcategories[0]?.id ??
      ''
    );
  }, [category, focusId]);

  useLayoutEffect(() => {
    if (!category.subcategories.some((s) => s.id === focusId) && category.subcategories[0]) {
      setFocusId(category.subcategories[0].id);
    }
  }, [category, focusId]);

  const filteredPlaygroundForView = useMemo(() => {
    const sub = category.subcategories.find((s) => s.id === effectiveFocusId);
    if (!sub) return [];
    const inCat = filterScenariosByCategory(scenarios, category);
    return filterScenariosBySubcategory(inCat, sub);
  }, [scenarios, category, effectiveFocusId]);

  const curatedRows = useMemo((): TrainingHubMergedScenario[] => {
    if (category.id !== 'real-estate') return [];
    return predefinedCards
      .filter((c) => predefinedMatchesFocus(effectiveFocusId, c))
      .map(predefinedCardToGridScenario);
  }, [category.id, effectiveFocusId, predefinedCards]);

  const playgroundRows = useMemo((): TrainingHubMergedScenario[] => {
    return filteredPlaygroundForView.map((s) => ({
      ...s,
      source: 'playground' as const,
    }));
  }, [filteredPlaygroundForView]);

  const mergedForView = useMemo((): TrainingHubMergedScenario[] => {
    if (category.id === 'real-estate') {
      return [...curatedRows, ...playgroundRows];
    }
    return playgroundRows;
  }, [category.id, curatedRows, playgroundRows]);

  const gridLoading =
    isPending || (category.id === 'real-estate' && isPredefinedPending);

  const updateShelfArrows = useCallback(() => {
    const el = shelfRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 6);
  }, []);

  useEffect(() => {
    updateShelfArrows();
    const el = shelfRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateShelfArrows, { passive: true });
    window.addEventListener('resize', updateShelfArrows);
    return () => {
      el.removeEventListener('scroll', updateShelfArrows);
      window.removeEventListener('resize', updateShelfArrows);
    };
  }, [updateShelfArrows, isPending]);

  const scrollShelf = (dir: 'left' | 'right') => {
    shelfRef.current?.scrollBy({ left: dir === 'left' ? -300 : 300, behavior: 'smooth' });
  };

  const selectIndustry = useCallback((cat: TrainingHubCategory) => {
    setIndustryId(cat.id);
    setFocusId(cat.subcategories[0]?.id ?? '');
  }, []);

  const handleSelectScenario = useCallback(
    async (scenario: PlaygroundScenario) => {
      const token = await getToken();
      if (!token) return;
      const row = scenario as TrainingHubMergedScenario;
      useVoiceSessionStore.getState().disconnect();
      if (row.source === 'predefined') {
        const result = await startPredefinedScenarioSession(
          row.id,
          token,
          userDisplayName,
          callPracticeDirection,
          trainingPracticeCase
        );
        router.push(`/training/${result.session_id}?mode=scenario-practice`);
        return;
      }
      const result = await startPlaygroundSession(
        {
          scenario_id: row.id,
          call_direction: callPracticeDirection,
          training_case: trainingPracticeCase,
        },
        token
      );
      router.push(`/training/${result.session_id}?mode=ai-practice`);
    },
    [getToken, router, userDisplayName, callPracticeDirection, trainingPracticeCase]
  );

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

  const showDnaGate =
    !isPending &&
    !isPredefinedPending &&
    !hasCompanyDna &&
    scenarios.length === 0 &&
    predefinedCards.length === 0;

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
                Describe any buyer or seller and jump in. Add Company DNA later to unlock curated scenario
                cards from your profile.
              </p>
            </div>
          </div>
        </div>
        <div className="max-w-3xl space-y-4">
          <CallDirectionSelector
            idPrefix="hub-dna-gate"
            value={callPracticeDirection}
            onChange={setCallPracticeDirection}
          />
          <TrainingCaseSelector
            idPrefix="hub-dna-gate-case"
            value={trainingPracticeCase}
            onChange={setTrainingPracticeCase}
          />
        </div>
        <CustomScenarioInput onSubmit={handleCustomSubmit} />
        <div className="rounded-2xl border border-dashed border-border/90 bg-muted/15 px-6 py-10 text-center shadow-sm sm:px-10">
          <div
            className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground"
            aria-hidden
          >
            <Building2 className="h-7 w-7" />
          </div>
          <p className="text-base font-bold text-foreground">Unlock scenario cards with Company DNA</p>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
            We&apos;ll generate tailored personas from your product and ICP. Your custom scenarios above work
            anytime—no DNA required.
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
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Pick an industry and focus, then start a voice session from a curated drill or describe your
              own client below.
            </p>
            <div className="mt-5 max-w-3xl space-y-4 border-t border-border/60 pt-5">
              <CallDirectionSelector
                idPrefix="hub-practice"
                value={callPracticeDirection}
                onChange={setCallPracticeDirection}
              />
              <TrainingCaseSelector
                idPrefix="hub-practice-case"
                value={trainingPracticeCase}
                onChange={setTrainingPracticeCase}
              />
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

      {category.id === 'real-estate' && isPredefinedError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <span className="min-w-0">
            {predefinedError instanceof Error
              ? predefinedError.message
              : 'Could not load curated real-estate scenarios'}
          </span>
          <button type="button" onClick={() => refetchPredefined()} className="shrink-0 font-bold hover:underline">
            Retry
          </button>
        </div>
      )}

      <section
        aria-label="Industry and focus"
        className="rounded-2xl border border-border/80 bg-card shadow-card"
      >
        <div className="space-y-8 p-5 sm:p-7">
          <div aria-label="Industry">
            <SectionLabel>Industry</SectionLabel>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                aria-label="Scroll industries left"
                disabled={!canScrollLeft}
                onClick={() => scrollShelf('left')}
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/90 bg-muted/20 text-foreground shadow-sm transition-all sm:h-12 sm:w-12',
                  'hover:border-primary/30 hover:bg-primary/5 disabled:pointer-events-none disabled:opacity-30'
                )}
              >
                <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden />
              </button>
              <div
                ref={shelfRef}
                className={cn(
                  'flex min-h-[152px] flex-1 gap-5 overflow-x-auto rounded-xl bg-muted/10 px-2 py-3 sm:gap-6 sm:px-3',
                  '[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                )}
              >
                {isPending
                  ? Array.from({ length: 7 }).map((_, i) => (
                      <div key={i} className="flex shrink-0 flex-col items-center gap-2.5">
                        <div className="h-24 w-24 animate-pulse rounded-full bg-muted" />
                        <div className="h-3.5 w-20 animate-pulse rounded bg-muted" />
                      </div>
                    ))
                  : TRAINING_HUB_CATEGORIES.map((cat) => {
                      const Icon = CATEGORY_ICONS[cat.iconId];
                      const selected = cat.id === industryId;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => selectIndustry(cat)}
                          className={cn(
                            'flex shrink-0 flex-col items-center gap-2.5 rounded-2xl px-2 py-1.5 transition-colors',
                            selected ? 'bg-primary/8 ring-2 ring-primary/25 ring-offset-2 ring-offset-card' : 'hover:bg-muted/50'
                          )}
                        >
                          <div
                            className={cn(
                              'flex h-24 w-24 items-center justify-center rounded-full border-2 transition-all',
                              selected
                                ? 'border-primary bg-primary/15 text-primary shadow-md'
                                : 'border-border/90 bg-muted/40 text-muted-foreground hover:border-primary/40 hover:text-foreground'
                            )}
                          >
                            <Icon className="h-11 w-11" aria-hidden />
                          </div>
                          <span
                            className={cn(
                              'max-w-[118px] text-center text-xs font-semibold leading-snug',
                              selected ? 'text-foreground' : 'text-muted-foreground'
                            )}
                          >
                            {cat.label}
                          </span>
                        </button>
                      );
                    })}
              </div>
              <button
                type="button"
                aria-label="Scroll industries right"
                disabled={!canScrollRight}
                onClick={() => scrollShelf('right')}
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/90 bg-muted/20 text-foreground shadow-sm transition-all sm:h-12 sm:w-12',
                  'hover:border-primary/30 hover:bg-primary/5 disabled:pointer-events-none disabled:opacity-30'
                )}
              >
                <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden />
              </button>
            </div>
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
                {category.subcategories.map((sub) => {
                  const active = sub.id === effectiveFocusId;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setFocusId(sub.id)}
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
        aria-label="Predefined scenarios"
        className="space-y-6 rounded-2xl border border-border/80 bg-card/80 p-5 shadow-card backdrop-blur-sm sm:p-7"
      >
        <SectionLabel>Predefined scenarios</SectionLabel>
        {gridLoading ? (
          <ScenarioGrid scenarios={[]} loading onSelect={handleSelectScenario} />
        ) : mergedForView.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/80 bg-muted/15 px-6 py-12 text-center sm:px-10">
            <p className="text-sm font-bold text-foreground">No scenarios for this focus yet</p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
              Curated real-estate scenarios appear when you select Real estate and a focus (residential,
              commercial, wholesaler, investor, real estate finance). Company-DNA scenarios fill in when your
              profile has DNA;
              you can always use a custom scenario below.
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            {category.id === 'real-estate' && curatedRows.length > 0 ? (
              <div className="space-y-4">
                <HubSubsectionTitle
                  title="Curated library"
                  subtitle="Ready-made real-estate drills. Same human-parity voice path as practicing on a lead."
                />
                <ScenarioGrid
                  scenarios={curatedRows}
                  loading={false}
                  onSelect={handleSelectScenario}
                />
              </div>
            ) : null}

            {category.id === 'real-estate' && (playgroundRows.length > 0 || hasCompanyDna) ? (
              <div className="space-y-4">
                <HubSubsectionTitle
                  title="Company DNA"
                  subtitle="Your product profile still powers recommendations behind the scenes."
                />
                {/* Product note: we intentionally do not duplicate Company-DNA scenario cards here — they
                    matched the Curated Library and read as redundant for enterprise users. If this section
                    should hide entirely when there is no other DNA content, confirm with product before changing. */}
                <div className="rounded-2xl border border-dashed border-border/80 bg-muted/10 px-6 py-10 text-center sm:px-10">
                  <p className="text-sm font-semibold text-foreground">Scenarios live in the Curated Library</p>
                  <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
                    Ready-made drills are in <span className="font-medium text-foreground">Curated library</span>{' '}
                    above. Use <span className="font-medium text-foreground">Or describe your own</span> for a
                    custom setup.
                  </p>
                </div>
              </div>
            ) : null}

            {category.id !== 'real-estate' ? (
              <ScenarioGrid
                scenarios={mergedForView}
                loading={false}
                onSelect={handleSelectScenario}
              />
            ) : null}
          </div>
        )}

        <div className="border-t border-border/60 pt-6">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Or describe your own
          </p>
          <CustomScenarioInput onSubmit={handleCustomSubmit} className="shadow-sm" />
        </div>

        {hasCompanyDna && !isPending && (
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
    </div>
  );
}
