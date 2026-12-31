'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { samePortalHref } from '@/features/admin-portal/routes';
import { callTypeLabel, callTypeOf, fitsCallType, type CallType } from '@/features/admin-portal/callTypes';
import type { Bot } from '@/features/admin-portal/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ChevronRight, Headphones, Mic, Plus } from 'lucide-react';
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
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { LibraryCourseSearchInput } from '@/components/library/LibraryCourseListToolbar';
import { DIALOG_SHELL, DIALOG_TITLE, InlineError, Pager, PRIMARY_BTN, QUIET_BTN } from '@/components/overview/huddleUi';
import { EmptyState, FilterChip } from '@/features/call-review/ui';
import { cn, noHyphens } from '@/lib/utils';
import {
  TRAINING_HUB_CATEGORIES,
  filterScenariosByCategory,
  filterScenariosBySubcategory,
} from './trainingHubCatalog';
import { filterLibraryScenariosTwoTier, scenarioMatchesDnaFocus } from './trainingHubTaxonomyFilter';
import { parseSkillFilter, scenarioMatchesSkill, type SkillFilter } from './skillFilter';
import { resolveDashboardIndustryToHub } from './industryContextMapping';
import type { TrainingHubCoachPreset } from '@/features/training/trainingCoachPlan';
import { pickRecommendedTrainingScenario } from '@/features/training/pickRecommendedTrainingScenario';
import { type CallDirection } from './components/CallDirectionSelector';
import { type TrainingCallCase } from './components/TrainingCaseSelector';
import { ScenarioPreviewDialog } from './components/ScenarioPreviewDialog';
import { ScenarioRow, type ScenarioRowItem } from './components/ScenarioRow';
import { CustomPracticeComposer } from './components/CustomPracticeComposer';
import { DocumentScenarioReviewDialog } from './components/DocumentScenarioReviewDialog';
import { PracticeVoiceCallOverlay } from './components/PracticeVoiceCallOverlay';
import { AdminAssignScenarioDialog } from './components/AdminAssignScenarioDialog';
import { ADMIN_TRAINING_SCENARIOS_QUERY_KEY, adminTrainingScenariosQueryKey } from '@/components/library/LibraryTrainingScenariosSection';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { adminRowToPlaygroundScenario } from '@/features/training/adminScenarioAdapter';
import { deleteAdminTrainingScenario, fetchAdminTrainingScenarios, postAdminTrainingScenario } from '@/features/hatch-admin/api';
import {
  createPlaygroundScenarioDraft,
  type PlaygroundConfirmedScenario,
  type PlaygroundScenarioDraft,
} from '@/features/training/api/playgroundScenarioDraft';

const FIRST_INDUSTRY = TRAINING_HUB_CATEGORIES[0];
const PLAYGROUND_QUERY_KEY = ['playground-scenarios-hub'] as const;
const SCENARIO_PAGE_SIZE = 10;
const TEAM_FILTERS = ['team', 'generated', 'overdue'] as const;
type TeamFilter = (typeof TEAM_FILTERS)[number];

/** Display labels without hyphens / dashes on the Training Hub surface. */
const hubDisplayLabel = noHyphens;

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

function botToScenario(id: string, b: Bot): PlaygroundScenario {
  const p = b.persona_config;
  return {
    id,
    title: b.name,
    description: b.description || [p.job_title, p.company].filter(Boolean).join(' at ') || p.goal || p.situation,
    difficulty: b.difficulty,
    tags: [],
    persona_name: p.persona_name || 'Unknown',
    persona_disc_type: p.disc_type,
    sort_order: 0,
    created_at: b.created_at,
    opening_line: p.opening_line || null,
    situation_brief: p.situation,
  };
}

/** Soft panel surface for custom practice / DNA gate (no hard borders). */
const HUB_SECTION_CLASS = 'rounded-2xl bg-[color:var(--s2)]/70 p-6 sm:p-7';

export function TrainingHubBrowse({
  coachPreset,
  prioritySessionName,
  actionsSlot,
  buyerBots,
}: {
  coachPreset?: TrainingHubCoachPreset | null;
  prioritySessionName?: string | null;
  /** Header element that hosts the Create scenario button. */
  actionsSlot?: HTMLElement | null;
  /** Admin Buyer Bots pages: adds custom bots and frames calls as one call type. */
  buyerBots?: {
    callType: CallType | null;
    bots: Bot[];
    onCreate: () => void;
    onEdit: (bot: Bot) => void;
    onAssign: (bot: Bot) => void;
  };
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
    staleTime: 30_000,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
  });

  const callType = buyerBots?.callType ?? null;
  const bots = buyerBots?.bots;
  const botByScenario = useMemo(
    () => new Map((bots ?? []).flatMap((b) => (b.scenario_id ? [[b.scenario_id, b] as const] : []))),
    [bots],
  );
  const botFor = (s: PlaygroundScenario | null) => (s ? botByScenario.get(s.id) : undefined);
  const assign = (s: PlaygroundScenario) => {
    const bot = botFor(s);
    if (bot && buyerBots) buyerBots.onAssign(bot);
    else setAssignScenario(s);
  };

  const previewableScenarios = useMemo(() => {
    const byId = new Map<string, PlaygroundScenario>();
    for (const s of scenarios) byId.set(s.id, s);
    for (const row of adminScenariosQuery.data ?? []) {
      byId.set(row.id, adminRowToPlaygroundScenario(row));
    }
    for (const [id, b] of botByScenario) if (!byId.has(id)) byId.set(id, botToScenario(id, b));
    return [...byId.values()];
  }, [scenarios, adminScenariosQuery.data, botByScenario]);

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
        { id: '', label: 'All' },
        ...focusAreas.map((area) => ({
          id: area.id,
          label: hubDisplayLabel(area.label),
        })),
      ];
    }
    return [
      { id: '', label: 'All' },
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

  const scenariosIn = useCallback((topicId: string) => {
    if (useDnaTopics) {
      const area = focusAreas.find((item) => item.id === topicId) ?? null;
      const tagged = libraryScenarios.filter((scenario) =>
        scenarioBelongsToDna(scenario, focusAreas),
      );
      const pool = area
        ? tagged.filter((scenario) => scenarioMatchesDnaFocus(scenario, area))
        : tagged;
      return pool.filter((scenario) => (scenario.difficulty || '').toLowerCase() === 'hard');
    }
    const subcategory =
      topicId
        ? category.subcategories.find((s) => s.id === topicId) ?? null
        : null;
    return filterLibraryScenariosTwoTier({
      scenarios: libraryScenarios,
      category,
      subcategory,
    });
  }, [useDnaTopics, focusAreas, libraryScenarios, category]);
  const filteredScenarios = useMemo(() => scenariosIn(effectiveSubFocusId), [scenariosIn, effectiveSubFocusId]);

  const searchParams = useSearchParams();
  const urlFilter = searchParams?.get('filter') ?? null;
  const urlSkill = searchParams?.get('skill') ?? null;
  const [teamFilter, setTeamFilter] = useState<TeamFilter | null>(null);
  const [skill, setSkill] = useState<SkillFilter | null>(() => parseSkillFilter(urlSkill));
  useEffect(() => setSkill(parseSkillFilter(urlSkill)), [urlSkill]);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  useEffect(() => {
    setTeamFilter(TEAM_FILTERS.find((t) => t === urlFilter) ?? null);
  }, [urlFilter]);

  /** Team and library scenarios in one list, each tagged with the categories it belongs to. */
  const inBots = Boolean(buyerBots);
  const { teamItems, libraryItems } = useMemo(() => {
    const topicsOf = (s: PlaygroundScenario) =>
      useDnaTopics
        ? focusAreas.filter((a) => scenarioMatchesDnaFocus(s, a)).map((a) => a.id)
        : category.subcategories
            .filter((sub) => !sub.matchAll && filterScenariosBySubcategory([s], sub).length > 0)
            .map((sub) => sub.id);
    const label = (id?: string) => topicPills.find((p) => p.id && p.id === id)?.label ?? null;
    const build = (scenario: PlaygroundScenario, team?: ScenarioRowItem['team']) => {
      const topics = topicsOf(scenario);
      const shown = topics.includes(effectiveSubFocusId) ? effectiveSubFocusId : topics[0];
      return { scenario, team, topics, category: label(shown) };
    };
    const byId = new Map(scenarios.map((s) => [s.id, s]));
    const owned = isAdmin ? adminScenariosQuery.data ?? [] : [];
    const ownedIds = new Set(owned.map((r) => r.id));
    const team = isAdmin
      ? owned.map((row) => {
          const card = adminRowToPlaygroundScenario(row);
          const known = byId.get(row.id);
          return build(known ? { ...card, tags: known.tags, focus_ids: known.focus_ids } : card, row);
        })
      : assignedScenarios.map((s) => build(s));
    if (!inBots) return { teamItems: team, libraryItems: scenariosIn('').filter((s) => !ownedIds.has(s.id)).map((s) => build(s)) };

    const ownedById = new Map(owned.map((r) => [r.id, r]));
    const custom = [...botByScenario]
      .filter(([, b]) => !callType || callTypeOf(b.call_type) === callType)
      .map(([id, b]) => ({ ...build(botToScenario(id, b), ownedById.get(id)), category: callTypeLabel(b.call_type) ?? callTypeOf(b.call_type)?.one ?? 'Custom bot' }));
    const fits = (i: ScenarioRowItem) => !callType || (i.team?.call_type
      ? i.team.call_type === callType.id
      : fitsCallType(callType, `${i.scenario.title} ${i.scenario.description ?? ''}`));
    // Once assigned as this call type, the assigned copy stands in for the original.
    const copied = new Set(callType ? owned.flatMap((r) => (r.call_type === callType.id && r.source_scenario_id ? [r.source_scenario_id] : [])) : []);
    // ponytail: library tags track difficulty, not call type, so these general buyers appear on
    // every call type page and the session is framed to match. Catalog cards can't be framed.
    const pool = useDnaTopics
      ? libraryScenarios.filter((s) => scenarioBelongsToDna(s, focusAreas))
      : scenariosIn('').filter((s) => !callType || s.source !== 'predefined');
    return {
      teamItems: [
        ...custom,
        ...team
          .filter((i) => !botByScenario.has(i.scenario.id) && !copied.has(i.scenario.id) && fits(i))
          .map((i) => ({ ...i, category: callTypeLabel(i.team?.call_type) ?? i.category })),
      ],
      libraryItems: pool.filter((s) => !ownedIds.has(s.id) && !botByScenario.has(s.id) && !copied.has(s.id)).map((s) => build(s)),
    };
  }, [inBots, callType, botByScenario, useDnaTopics, focusAreas, category, topicPills, effectiveSubFocusId, scenarios, libraryScenarios, isAdmin, adminScenariosQuery.data, assignedScenarios, scenariosIn]);

  const byTeamFilter = useMemo(() => ({
    team: teamItems,
    generated: teamItems.filter((i) => i.team?.generated_from),
    overdue: teamItems.filter((i) => i.team?.overdue),
  }), [teamItems]);

  const visibleFilter = teamFilter && (teamFilter === 'overdue' || byTeamFilter[teamFilter].length) ? teamFilter : null;
  const skillItems = useMemo(
    () => (skill ? [...teamItems, ...libraryItems].filter((i) => scenarioMatchesSkill(i.scenario, skill)) : []),
    [skill, teamItems, libraryItems],
  );
  const listItems = useMemo(() => {
    let items = skill ? skillItems : visibleFilter ? byTeamFilter[visibleFilter] : [...teamItems, ...libraryItems];
    if (!skill && !visibleFilter && effectiveSubFocusId) {
      const inTopic = new Set(filteredScenarios.map((s) => s.id));
      items = [
        ...teamItems.filter((i) => i.topics.includes(effectiveSubFocusId)),
        ...libraryItems.filter((i) => inTopic.has(i.scenario.id) || (inBots && i.topics.includes(effectiveSubFocusId))),
      ];
    }
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(({ scenario: s, category: c }) =>
      `${s.title} ${hubDisplayLabel(s.title)} ${s.persona_name} ${s.description ?? ''} ${noHyphens(s.description)} ${c ?? ''}`.toLowerCase().includes(q),
    );
  }, [inBots, skill, skillItems, visibleFilter, byTeamFilter, teamItems, libraryItems, effectiveSubFocusId, filteredScenarios, search]);

  const safeScenarioPage = Math.min(currentScenarioPage, Math.max(1, Math.ceil(listItems.length / SCENARIO_PAGE_SIZE)));
  const visibleScenarios = listItems.slice((safeScenarioPage - 1) * SCENARIO_PAGE_SIZE, safeScenarioPage * SCENARIO_PAGE_SIZE);

  useEffect(() => {
    setCurrentScenarioPage(1);
  }, [industryId, effectiveSubFocusId, visibleFilter, skill, search]);

  const removeMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await deleteAdminTrainingScenario(id);
      if (res.error) throw new Error(res.error);
    },
    onSuccess: () => {
      for (const queryKey of [ADMIN_TRAINING_SCENARIOS_QUERY_KEY, PLAYGROUND_QUERY_KEY, ['call-review']]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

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
    router.replace(samePortalHref(q ? `/training?${q}#training-hub-practice` : '/training#training-hub-practice'), {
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
          call_type: callType?.id,
        },
        token,
      );
      setPreviewScenario(null);
      await beginPracticeCall(result.session_id);
    } finally { setPreviewStarting(false); }
  }, [previewScenario, getToken, beginPracticeCall, callType]);

  const handleStartRecommended = useCallback(async () => {
    if (!recommendedScenario) return;
    setPreviewScenario(recommendedScenario);
  }, [recommendedScenario]);

  const handleCustomSubmit = useCallback(async (prompt: string) => {
    if (isAdmin) {
      const result = await createPlaygroundScenarioDraft({ userPrompt: callType ? `${callType.one}. ${callType.info} ${prompt}` : prompt });
      setScenarioDrafts(result.drafts);
      setCreateOpen(false);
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
    setCreateOpen(false);
    await beginPracticeCall(session.session_id);
  }, [isAdmin, callType, getToken, beginPracticeCall, callPracticeDirection, trainingPracticeCase]);

  const handleBuildFromDocument = useCallback(async (input: { prompt: string; file: File }) => {
    const result = await createPlaygroundScenarioDraft({
      userPrompt: input.prompt,
      file: input.file,
    });
    setScenarioDrafts(result.drafts);
    setCreateOpen(false);
    setDraftReviewOpen(true);
  }, []);

  const handleConfirmDraft = useCallback(async (confirmedList: PlaygroundConfirmedScenario[]) => {
    if (!confirmedList.length) return;
    setDraftConfirming(true);
    try {
      if (isAdmin) {
        let lastCreated: ReturnType<typeof adminRowToPlaygroundScenario> | null = null;
        for (const [i, confirmed] of confirmedList.entries()) {
          const res = await postAdminTrainingScenario({
            confirmed_scenario: confirmed,
            assignee_ids: [],
            call_type: callType?.id,
          });
          if (res.error || !res.data) {
            const reason = res.error ?? 'Could not create scenario';
            if (i > 0) {
              void queryClient.invalidateQueries({ queryKey: ADMIN_TRAINING_SCENARIOS_QUERY_KEY });
              void queryClient.invalidateQueries({ queryKey: [...PLAYGROUND_QUERY_KEY, user?.id] });
            }
            throw Object.assign(
              new Error(confirmedList.length > 1 ? `“${confirmed.title}”: ${reason}` : reason),
              { created: i },
            );
          }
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
    callType,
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
      <div id="training-hub-practice" className="space-y-4">
        {recommendedScenario ? (
          <RecommendedScenarioBar
            scenario={recommendedScenario}
            onOpen={() => void openScenarioPreview(recommendedScenario)}
            onStart={() => void handleStartRecommended()}
            starting={false}
            onDismiss={() => setRecommendedDismissed(true)}
          />
        ) : null}

        <section className={cn(HUB_SECTION_CLASS, 'flex items-center gap-5')}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sn-sm font-medium text-[color:var(--t1)]">Optional: Company Information</p>
            <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">
              Unlock scenarios tailored to your products and ideal prospects.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/hatch/admin/company-dna')}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-sn-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Set up <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </section>

        <CustomPracticeCard
          onStartText={handleCustomSubmit}
          onBuildFromDocument={handleBuildFromDocument}
        />
      </div>
    );
  }

  // ── Main UI ───────────────────────────────────────────────────────────────

  const pick = (topic: string, filter: TeamFilter | null = null) => {
    setSubFocusId(topic);
    setTeamFilter(filter);
    setSkill(null);
  };
  const teamChips: { id: TeamFilter; label: string }[] = [
    { id: 'team', label: isAdmin ? 'Team scenarios' : 'Assigned to me' },
    { id: 'generated', label: 'Auto generated' },
    { id: 'overdue', label: 'Overdue' },
  ];
  const createButton: ReactNode = buyerBots ? (
    <>
      <button type="button" className={QUIET_BTN} onClick={() => setCreateOpen(true)}>Generate with AI</button>
      <button type="button" className={PRIMARY_BTN} onClick={buyerBots.onCreate}>
        <Plus className="size-4" aria-hidden />
        Create bot
      </button>
    </>
  ) : (
    <button type="button" className={PRIMARY_BTN} onClick={() => setCreateOpen(true)}>
      <Plus className="size-4" aria-hidden />
      {isAdmin ? 'Create scenario' : 'Custom practice'}
    </button>
  );
  const loadingList = isPending || (isAdmin && adminScenariosQuery.isPending && adminScenariosQuery.fetchStatus !== 'idle');
  const nothingYet = !teamItems.length && !libraryItems.length;

  return (
    <div id="training-hub-practice" className="space-y-4">
      {actionsSlot ? createPortal(createButton, actionsSlot) : actionsSlot === undefined ? <div className="flex justify-end">{createButton}</div> : null}

      {recommendedScenario && !visibleFilter && !skill && !callType ? (
        <RecommendedScenarioBar
          scenario={recommendedScenario}
          onOpen={() => void openScenarioPreview(recommendedScenario)}
          onStart={() => void handleStartRecommended()}
          starting={false}
          onDismiss={() => setRecommendedDismissed(true)}
        />
      ) : null}

      {loadingList ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading scenarios">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="sn-sk h-28 rounded-[14px]" />
          ))}
        </div>
      ) : (
        <>
          {nothingYet && !visibleFilter ? null : (
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex min-w-0 flex-wrap gap-2" role="group" aria-label={useDnaTopics ? 'Company sections' : 'Topics'}>
                <FilterChip on={!skill && !visibleFilter && !effectiveSubFocusId} count={teamItems.length + libraryItems.length} onClick={() => pick('')}>
                  All
                </FilterChip>
                {skill ? (
                  <FilterChip on count={skillItems.length} onClick={() => pick('')}>
                    {skill.label}
                  </FilterChip>
                ) : null}
                {teamChips
                  .filter((c) => byTeamFilter[c.id].length > 0 || visibleFilter === c.id)
                  .map((c) => (
                    <FilterChip
                      key={c.id}
                      on={visibleFilter === c.id}
                      count={byTeamFilter[c.id].length}
                      dot={c.id === 'overdue' ? 'amber' : undefined}
                      onClick={() => pick('', c.id)}
                    >
                      {c.label}
                    </FilterChip>
                  ))}
                {topicPills.slice(1).map((pill) => (
                  <FilterChip key={pill.id} on={!skill && !visibleFilter && pill.id === effectiveSubFocusId} onClick={() => pick(pill.id)}>
                    {pill.label}
                  </FilterChip>
                ))}
              </div>
              {nothingYet ? null : (
                <LibraryCourseSearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder={buyerBots ? 'Search bots' : 'Search scenarios'}
                  className="h-8 shrink-0 rounded-lg shadow-none lg:w-64"
                />
              )}
            </div>
          )}

          {isError ? (
            <InlineError message={error instanceof Error ? error.message : 'Failed to load scenarios'} onRetry={() => void refetch()} />
          ) : null}
          {adminScenariosQuery.isError ? (
            <InlineError message="Couldn't load your team scenarios." onRetry={() => void adminScenariosQuery.refetch()} />
          ) : null}
          {removeMutation.error ? <InlineError message={removeMutation.error.message} onDismiss={() => removeMutation.reset()} /> : null}
          {buildingFromDna && !nothingYet ? (
            <p role="status" className="text-[13px] text-[color:var(--t2)]">Building more scenarios from your company knowledge…</p>
          ) : null}

          {listItems.length ? (
            <>
              <ul className="space-y-3">
                {visibleScenarios.map((item) => {
                  const bot = botFor(item.scenario);
                  return (
                  <ScenarioRow
                    key={item.scenario.id}
                    item={item}
                    onOpen={(s) => void openScenarioPreview(s)}
                    onAssign={isAdmin ? assign : undefined}
                    onEdit={bot && buyerBots ? () => buyerBots.onEdit(bot) : undefined}
                    onRemove={
                      isAdmin
                        ? (s) => {
                            if (window.confirm(`Remove “${hubDisplayLabel(s.title)}”?`)) removeMutation.mutate(s.id);
                          }
                        : undefined
                    }
                  />
                  );
                })}
              </ul>
              <Pager label="Scenario pages" page={safeScenarioPage} pageSize={SCENARIO_PAGE_SIZE} total={listItems.length} onChange={setCurrentScenarioPage} />
            </>
          ) : search.trim() ? (
            <EmptyState icon={Headphones} title="No scenarios match your search">
              <button type="button" className={QUIET_BTN} onClick={() => setSearch('')}>Clear search</button>
            </EmptyState>
          ) : skill ? (
            <EmptyState icon={Headphones} title={`No ${skill.label.toLowerCase()} scenarios yet`} text="Browse the full list or create your own practice.">
              <button type="button" className={QUIET_BTN} onClick={() => pick('')}>Show all scenarios</button>
              <button type="button" className={QUIET_BTN} onClick={() => setCreateOpen(true)}>
                {isAdmin ? 'Create scenario' : 'Custom practice'}
              </button>
            </EmptyState>
          ) : visibleFilter ? (
            <EmptyState icon={Headphones} title="No overdue roleplays" text="Your team is caught up on assigned practice.">
              <button type="button" className={QUIET_BTN} onClick={() => pick('')}>Show all scenarios</button>
            </EmptyState>
          ) : (
            <EmptyState
              icon={Headphones}
              title={
                buildingFromDna
                  ? 'Building the hardest scenarios from your company knowledge'
                  : dnaBuildError
                    ? 'Scenarios could not be built yet'
                    : nothingYet
                      ? 'No scenarios in your workspace yet'
                      : 'No scenarios in this category yet'
              }
              text={
                buildingFromDna
                  ? 'Pricing, policies, objections, and the rest of Company Information are turned into the toughest practice for each section.'
                  : dnaBuildError
                    ? dnaBuildError
                    : nothingYet && !hasCompanyDna
                      ? isAdmin
                        ? 'Complete Company DNA to get tailored scenarios, or create your own now.'
                        : 'Ask your admin to complete Company Information, or describe a prospect and start practicing.'
                      : nothingYet
                        ? 'Scenarios appear here once your workspace has generated practice from Company Information.'
                        : 'Try another category, or describe a prospect of your own.'
              }
            >
              {dnaBuildError ? (
                <button
                  type="button"
                  className={QUIET_BTN}
                  onClick={() => {
                    dnaGenerateStarted.current = false;
                    setDnaBuildError(null);
                    setDnaBuildAttempt((attempt) => attempt + 1);
                  }}
                >
                  Try again
                </button>
              ) : null}
              {buyerBots ? (
                <button type="button" className={QUIET_BTN} onClick={buyerBots.onCreate}>Create bot</button>
              ) : buildingFromDna ? null : (
                <button type="button" className={QUIET_BTN} onClick={() => setCreateOpen(true)}>
                  {isAdmin ? 'Create scenario' : 'Custom practice'}
                </button>
              )}
            </EmptyState>
          )}
        </>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className={cn(DIALOG_SHELL, 'sn-coaching sm:max-w-xl')}>
          <div className="px-6 pb-4 pr-12 pt-6">
            <DialogTitle className={DIALOG_TITLE}>{callType ? `Generate a ${callType.one.toLowerCase()}` : isAdmin ? 'Create scenario' : 'Custom practice'}</DialogTitle>
            <DialogDescription className="mt-1.5 text-[13px] text-[color:var(--t2)]">
              {isAdmin
                ? 'Describe the prospect and the situation. You can review the scenario before you assign it.'
                : 'Describe the prospect and the situation to start practicing.'}
            </DialogDescription>
          </div>
          <div className="px-6 pb-6">
            <CustomPracticeComposer
              createScenarioMode={isAdmin}
              onStartText={handleCustomSubmit}
              onBuildFromDocument={handleBuildFromDocument}
            />
          </div>
        </DialogContent>
      </Dialog>

      <ScenarioPreviewDialog
        scenario={previewScenario}
        open={previewScenario !== null}
        onOpenChange={(open) => { if (!open) setPreviewScenario(null); }}
        onStart={handleConfirmPreviewStart}
        starting={previewStarting}
        defaultCallScope={callType ? (callType.id === 'focus' ? 'direct_scenario' : 'full_call') : undefined}
        assignees={previewAssignees}
        onAssign={
          isAdmin && previewScenario
            ? () => {
                assign(previewScenario);
                setPreviewScenario(null);
              }
            : undefined
        }
      />

      <AdminAssignScenarioDialog
        scenario={assignScenario}
        callType={callType}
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
          <h2 className="mt-1 text-sn-md font-medium tracking-[-0.02em] text-[color:var(--t1)]">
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
        <span className="font-medium text-[color:var(--t1)]">Recommended </span>
        {noHyphens(scenario.title)}
      </button>
      <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
        <button
          type="button"
          onClick={onStart}
          disabled={starting}
          className="inline-flex h-8 items-center rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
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