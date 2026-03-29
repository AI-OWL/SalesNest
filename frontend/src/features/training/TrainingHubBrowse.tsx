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
    <p
      className="text-[11px] font-semibold uppercase tracking-widest mb-3"
      style={{ color: 'var(--sn-text-3)' }}
    >
      {children}
    </p>
  );
}

function HubSubsectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="space-y-1">
      <p
        className="text-[11px] font-semibold uppercase tracking-widest"
        style={{ color: 'var(--sn-text-3)' }}
      >
        {title}
      </p>
      {subtitle ? <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">{subtitle}</p> : null}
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

  const scenarios = data?.scenarios ?? [];
  const hasCompanyDna = data?.has_company_dna ?? false;
  const predefinedCards = predefinedRaw ?? [];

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
        const result = await startPredefinedScenarioSession(row.id, token, userDisplayName);
        router.push(`/training/${result.session_id}?mode=scenario-practice`);
        return;
      }
      const result = await startPlaygroundSession({ scenario_id: row.id }, token);
      router.push(`/training/${result.session_id}?mode=ai-practice`);
    },
    [getToken, router, userDisplayName]
  );

  const handleCustomSubmit = useCallback(
    async (prompt: string) => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession({ custom_prompt: prompt }, token);
      router.push(`/training/${result.session_id}?mode=ai-practice`);
    },
    [getToken, router]
  );

  const showDnaGate =
    !isPending &&
    !isPredefinedPending &&
    !hasCompanyDna &&
    scenarios.length === 0 &&
    predefinedCards.length === 0;

  if (showDnaGate) {
    return (
      <div id="training-hub-practice" className="space-y-4">
        <SectionLabel>Start a session</SectionLabel>
        <div className="space-y-4">
          <CustomScenarioInput onSubmit={handleCustomSubmit} />
          <div className="bg-card rounded-2xl border border-border shadow-card p-8 text-center">
            <p className="text-sm font-bold text-foreground mb-1">
              Add Company DNA for scenario cards
            </p>
            <p className="text-xs text-muted-foreground mb-4 max-w-md mx-auto leading-relaxed">
              We&apos;ll generate tailored buyer personas from your product and ICP. You can still run a
              custom scenario above without it.
            </p>
            <button
              type="button"
              onClick={() => router.push('/hatch/admin/company-dna')}
              className="px-4 py-2.5 bg-primary rounded-xl text-white text-xs font-bold shadow-btn-3d transition-all duration-100 hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[3px] inline-flex items-center gap-1.5"
            >
              Set up Company DNA
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="training-hub-practice" className="space-y-8">
      <div>
        <SectionLabel>Start a session</SectionLabel>
        <h2 className="text-lg font-bold text-foreground tracking-tight">AI practice</h2>
        <p className="text-sm text-muted-foreground mt-1 max-w-xl">
          Choose an industry and focus, then pick a scenario to start a voice session.
        </p>
      </div>

      {isError && (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive flex items-center justify-between gap-2">
          <span>{error instanceof Error ? error.message : 'Failed to load scenarios'}</span>
          <button type="button" onClick={() => refetch()} className="font-bold hover:underline shrink-0">
            Retry
          </button>
        </div>
      )}

      {category.id === 'real-estate' && isPredefinedError && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
          <span>
            {predefinedError instanceof Error
              ? predefinedError.message
              : 'Could not load curated real-estate scenarios'}
          </span>
          <button
            type="button"
            onClick={() => refetchPredefined()}
            className="font-bold hover:underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Section 1 — Industry shelf */}
      <section aria-label="Industry">
        <SectionLabel>Industry</SectionLabel>
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Scroll industries left"
            disabled={!canScrollLeft}
            onClick={() => scrollShelf('left')}
            className={cn(
              'shrink-0 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors',
              'hover:bg-muted disabled:opacity-30 disabled:pointer-events-none'
            )}
          >
            <ChevronLeft className="h-6 w-6" aria-hidden />
          </button>
          <div
            ref={shelfRef}
            className={cn(
              'flex min-h-[152px] flex-1 gap-6 overflow-x-auto py-2 pl-1 pr-2',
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
                      className="flex shrink-0 flex-col items-center gap-2.5 rounded-2xl px-1.5 py-1 transition-colors hover:bg-muted/40"
                    >
                      <div
                        className={cn(
                          'flex h-24 w-24 items-center justify-center rounded-full border-2 transition-all',
                          selected
                            ? 'border-primary bg-primary/15 text-primary shadow-sm'
                            : 'border-border bg-muted/30 text-muted-foreground hover:border-primary/35 hover:text-foreground'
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
              'shrink-0 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors',
              'hover:bg-muted disabled:opacity-30 disabled:pointer-events-none'
            )}
          >
            <ChevronRight className="h-6 w-6" aria-hidden />
          </button>
        </div>
      </section>

      {/* Section 2 — Focus area chips */}
      <section aria-label="Focus area">
        <SectionLabel>Focus area</SectionLabel>
        {isPending ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-9 w-36 animate-pulse rounded-full bg-muted" />
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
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
                      : 'border-border bg-card text-muted-foreground hover:border-primary/35 hover:text-foreground'
                  )}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3 — Predefined scenarios */}
      <section aria-label="Predefined scenarios" className="space-y-5">
        <SectionLabel>Predefined scenarios</SectionLabel>
        {gridLoading ? (
          <ScenarioGrid scenarios={[]} loading onSelect={handleSelectScenario} />
        ) : mergedForView.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-5 py-10 text-center">
            <p className="text-sm font-semibold text-foreground">No scenarios for this focus yet</p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
              Curated real-estate scenarios appear when you select Real estate and a focus (residential,
              commercial, wholesaler, investor). Company-DNA scenarios fill in when your profile has DNA;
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

            {category.id === 'real-estate' && playgroundRows.length > 0 ? (
              <div className="space-y-4">
                {curatedRows.length > 0 ? (
                  <HubSubsectionTitle
                    title="From Company DNA"
                    subtitle="Scenarios generated from your product profile and ICP."
                  />
                ) : null}
                <ScenarioGrid
                  scenarios={playgroundRows}
                  loading={false}
                  onSelect={handleSelectScenario}
                />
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

        <CustomScenarioInput onSubmit={handleCustomSubmit} />

        {hasCompanyDna && !isPending && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              disabled={regenerate.isPending}
              onClick={() => regenerate.mutate()}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3 w-3', regenerate.isPending && 'animate-spin')} />
              Regenerate AI scenario set
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
