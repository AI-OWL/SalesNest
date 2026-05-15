'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Clock, Loader2, Lock, Play, Search } from 'lucide-react';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api';
import {
  generatePlaygroundScenarios,
  getPlaygroundScenarios,
  startPlaygroundSession,
  type PlaygroundScenario,
} from '@/features/playground/api';
import { useAuthStore } from '@/store/authStore';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';

const PANEL = cn(
  WORKSPACE_CARD_CLASS,
  'shadow-[0_12px_36px_-24px_rgba(0,0,0,0.55)] dark:shadow-[0_12px_36px_-24px_rgba(0,0,0,0.65)]',
);

function resolveModuleStatus(mod: ModuleSummary, allModules: ModuleSummary[]): 'completed' | 'active' | 'locked' {
  if (mod.progress_status === 'completed') return 'completed';
  const nextIncomplete = allModules.find((m) => m.progress_status !== 'completed');
  return mod.id === nextIncomplete?.id ? 'active' : 'locked';
}

function sortModulesRecentFirst(modules: ModuleSummary[]): ModuleSummary[] {
  return [...modules].sort((a, b) => {
    const ta = a.last_touched_at ? new Date(a.last_touched_at).getTime() : 0;
    const tb = b.last_touched_at ? new Date(b.last_touched_at).getTime() : 0;
    if (tb !== ta) return tb - ta;
    return a.order_index - b.order_index;
  });
}

function moduleProgressPct(mod: ModuleSummary): number {
  if (mod.progress_status === 'completed') return 100;
  const t = mod.blocks_total ?? 0;
  if (t <= 0) return 0;
  return Math.round(((mod.blocks_completed ?? 0) / t) * 100);
}

function blocksLabel(mod: ModuleSummary): string {
  const total = mod.blocks_total ?? 0;
  if (mod.progress_status === 'completed' && total > 0) {
    return `${total} / ${total} blocks`;
  }
  return `${mod.blocks_completed ?? 0} / ${total} blocks`;
}

function ModuleLearningCard({
  mod,
  status,
  onOpen,
}: {
  mod: ModuleSummary;
  status: 'completed' | 'active' | 'locked';
  onOpen: () => void;
}) {
  const pct = moduleProgressPct(mod);
  const locked = status === 'locked';
  const barColor = status === 'completed' ? 'var(--g)' : 'var(--blue)';

  return (
    <button
      type="button"
      onClick={() => {
        if (!locked) onOpen();
      }}
      disabled={locked}
      className={cn(
        'group flex h-full flex-col rounded-xl border bg-[color:var(--s1)] p-5 text-left transition-all',
        'border-[color:var(--line2)]',
        !locked && 'hover:border-[color:var(--bb)] hover:shadow-[0_8px_28px_-18px_rgba(0,0,0,0.35)]',
        locked && 'cursor-not-allowed opacity-[0.58]',
        status === 'active' && 'ring-1 ring-[color:var(--bb)]',
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
            {mod.title}
          </p>
          {mod.description?.trim() ? (
            <p className="mt-1.5 line-clamp-3 text-[13px] font-normal leading-relaxed text-[color:var(--t2)]">
              {mod.description.trim()}
            </p>
          ) : null}
        </div>
        {status === 'completed' ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[color:var(--g)]" aria-hidden />
        ) : status === 'active' ? (
          <span className="shrink-0 rounded-md border border-[color:var(--bb)] bg-[color:var(--blue)]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--blue)]">
            Current
          </span>
        ) : locked ? (
          <Lock className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
        ) : null}
      </div>

      <div className="mt-auto space-y-2.5 border-t border-[color:var(--line)] pt-4">
        {locked ? (
          <p className="text-[13px] leading-snug text-[color:var(--t2)]">
            Complete the previous module in your path to unlock this one.
          </p>
        ) : pct === 0 && mod.progress_status !== 'completed' ? (
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">Start module</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] tabular-nums text-[color:var(--t2)]">
            <span className="font-medium text-[color:var(--t1)]">{pct}% complete</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 opacity-80" aria-hidden />
              {blocksLabel(mod)}
            </span>
          </div>
        )}
        {!locked && (pct > 0 || mod.progress_status === 'completed') ? (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]/80">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${pct}%`, backgroundColor: barColor }}
            />
          </div>
        ) : null}
      </div>
    </button>
  );
}

function ScenarioPreviewCard({
  scenario,
  busyId,
  onStart,
}: {
  scenario: PlaygroundScenario;
  busyId: string | null;
  onStart: (s: PlaygroundScenario) => void;
}) {
  const busy = busyId === scenario.id;
  return (
    <div className="flex flex-col rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
      <p className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.015em] text-[color:var(--t1)]">
        {scenario.title}
      </p>
      {scenario.description ? (
        <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-[color:var(--t2)]">{scenario.description}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-medium text-[color:var(--t2)]">
        {scenario.persona_name ? (
          <span className="rounded-md border border-[color:var(--line)] bg-[color:var(--s2)]/50 px-2 py-0.5">
            {scenario.persona_name}
          </span>
        ) : null}
        {scenario.difficulty ? (
          <span className="rounded-md border border-[color:var(--line)] bg-[color:var(--s2)]/50 px-2 py-0.5 capitalize">
            {scenario.difficulty}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => onStart(scenario)}
        className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-3 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
        {busy ? 'Starting…' : 'Start practice'}
      </button>
    </div>
  );
}

export type RepHomeMyLearningSectionProps = {
  layout?: 'home' | 'hatch';
  curriculumModules: ModuleSummary[];
  learnProgress: ProgressOverview | null;
  hasAssignedTraining: boolean;
  isProgressLoading: boolean;
  resumeModule: ModuleSummary | null;
  resumeProgressPct: number;
  profileTeamLabel: string | null;
};

export function RepHomeMyLearningSection({
  layout: _layout,
  curriculumModules,
  learnProgress,
  hasAssignedTraining,
  isProgressLoading,
  resumeModule,
  resumeProgressPct,
  profileTeamLabel,
}: RepHomeMyLearningSectionProps) {
  const router = useRouter();
  const { getToken, user } = useAuthStore();
  const [tab, setTab] = useState<'modules' | 'completed'>('modules');
  const [search, setSearch] = useState('');
  const [startingScenarioId, setStartingScenarioId] = useState<string | null>(null);

  const sortedRecent = useMemo(() => sortModulesRecentFirst(curriculumModules), [curriculumModules]);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base =
      tab === 'completed'
        ? sortedRecent.filter((m) => m.progress_status === 'completed')
        : sortedRecent;
    if (!q) return base;
    return base.filter((m) => m.title.toLowerCase().includes(q));
  }, [sortedRecent, tab, search]);

  const programTitle = learnProgress?.course_title?.trim() || '';
  const overallPct =
    typeof learnProgress?.progress_percent === 'number' ? Math.round(learnProgress.progress_percent) : null;
  const completedModules = learnProgress?.completed_modules ?? null;
  const totalModules = learnProgress?.total_modules ?? curriculumModules.length;

  const scenariosQuery = useQuery({
    queryKey: ['rep-home-scenarios-empty', user?.id, hasAssignedTraining],
    enabled: Boolean(!hasAssignedTraining && user?.id),
    staleTime: 120_000,
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      let data = await getPlaygroundScenarios(token);
      if (data.scenarios.length === 0 && data.has_company_dna) {
        data = await generatePlaygroundScenarios(token);
      }
      return data;
    },
  });

  async function handleStartScenario(s: PlaygroundScenario) {
    setStartingScenarioId(s.id);
    try {
      const token = await getToken();
      if (!token) return;
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession(
        { scenario_id: s.id, call_direction: 'outbound', training_case: 'typical' },
        token,
      );
      router.push(`/training/${result.session_id}?mode=ai-practice`);
    } finally {
      setStartingScenarioId(null);
    }
  }

  if (isProgressLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full rounded-xl bg-[color:var(--s2)]" />
        <Skeleton className="h-40 w-full rounded-xl bg-[color:var(--s2)]" />
      </div>
    );
  }

  if (!hasAssignedTraining) {
    const scenarios = scenariosQuery.data?.scenarios ?? [];
    const hasDna = scenariosQuery.data?.has_company_dna ?? false;
    const teamLine = profileTeamLabel ?? 'your team';

    return (
      <div className="space-y-8">
        <div className={cn(PANEL, 'relative overflow-hidden p-6 sm:p-8')}>
          <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[color:var(--blue)]/8 blur-3xl" />
          <div className="relative max-w-[42rem]">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">My learning</p>
            <h2 className="mt-2 text-[clamp(1.25rem,2.6vw,1.6rem)] font-semibold leading-tight tracking-[-0.03em] text-[color:var(--t1)]">
              No courses assigned yet
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[color:var(--t2)]">
              When your admin enrolls you in a program, your modules and progress from the server will show here, with
              the module you opened most recently first. Until then, open the Training Hub for voice practice scenarios
              {hasDna ? ` aligned with your organization’s Company DNA (${teamLine}).` : '.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                href="/training"
                className="inline-flex items-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
              >
                <Play className="h-4 w-4" />
                Open Training Hub
              </Link>
              <Link
                href="/home#rep-course-map"
                className="inline-flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
              >
                <BookOpen className="h-4 w-4 text-[color:var(--blue)]" />
                Course map
              </Link>
            </div>
          </div>
        </div>

        <section className="space-y-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">
              Scenarios from your workspace
            </p>
            <h3 className="mt-1 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {hasDna ? 'Suggested practice (from Company DNA)' : 'Practice hub'}
            </h3>
            <p className="mt-1 max-w-[40rem] text-[13px] leading-relaxed text-[color:var(--t2)]">
              Titles and descriptions are loaded from your workspace scenario catalog.
            </p>
          </div>

          {scenariosQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-44 rounded-xl bg-[color:var(--s2)]" />
              ))}
            </div>
          ) : scenariosQuery.isError ? (
            <p className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 text-[14px] text-[color:var(--t2)]">
              Could not load scenarios.{' '}
              <Link href="/training" className="font-semibold text-[color:var(--blue)] hover:underline">
                Open the Training Hub
              </Link>{' '}
              to browse or retry.
            </p>
          ) : scenarios.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {scenarios.slice(0, 6).map((s) => (
                <ScenarioPreviewCard
                  key={s.id}
                  scenario={s}
                  busyId={startingScenarioId}
                  onStart={(sc) => void handleStartScenario(sc)}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-5 py-6 text-[14px] leading-relaxed text-[color:var(--t2)]">
              No scenarios are available in your workspace yet. Ask your admin to complete Company DNA and generate
              scenarios, or go to the Training Hub to practice.
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {(programTitle || overallPct !== null || completedModules !== null) && (
        <div className="flex flex-col gap-1 border-b border-[color:var(--line2)]/70 pb-6 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-6">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">Program</p>
            <p className="mt-1 truncate text-[16px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {programTitle || 'Assigned program'}
            </p>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[13px] tabular-nums text-[color:var(--t2)] sm:mt-0">
            {overallPct !== null ? (
              <span>
                <span className="text-[color:var(--t3)]">Overall </span>
                <span className="font-medium text-[color:var(--t1)]">{overallPct}%</span>
              </span>
            ) : null}
            {completedModules !== null ? (
              <span>
                <span className="text-[color:var(--t3)]">Modules done </span>
                <span className="font-medium text-[color:var(--t1)]">
                  {completedModules}/{totalModules}
                </span>
              </span>
            ) : null}
          </div>
        </div>
      )}

      {resumeModule ? (
        <div
          className={cn(
            'flex flex-col gap-5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 sm:flex-row sm:items-center sm:justify-between',
            'shadow-[0_8px_28px_-20px_rgba(0,0,0,0.4)]',
          )}
        >
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">
              Pick up where you left off
            </p>
            <p className="mt-1.5 truncate text-[16px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {resumeModule.title}
            </p>
            <div className="mt-3 h-2 max-w-lg overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]/80">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                style={{ width: `${resumeProgressPct}%` }}
              />
            </div>
            <p className="mt-2 text-[12px] tabular-nums text-[color:var(--t2)]">{resumeProgressPct}% complete</p>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/hatch/learn/modules/${resumeModule.id}`)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
          >
            {resumeProgressPct === 0 ? 'Start' : 'Resume'}
            <Play className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div className="border-b border-[color:var(--line2)]/80">
        <nav className="-mb-px flex flex-wrap gap-0.5" aria-label="Learning sections">
          {(
            [
              { id: 'modules' as const, label: 'Assigned modules' },
              { id: 'completed' as const, label: 'Completed' },
            ] as const
          ).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'border-b-2 px-3 py-2.5 text-[14px] font-medium transition-colors',
                tab === id
                  ? 'border-[color:var(--blue)] text-[color:var(--t1)]'
                  : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {label}
            </button>
          ))}
          <Link
            href="/training"
            className="border-b-2 border-transparent px-3 py-2.5 text-[14px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          >
            Practice hub
          </Link>
        </nav>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[14px] tabular-nums text-[color:var(--t2)]">
          <span className="font-semibold text-[color:var(--t1)]">{filteredModules.length}</span>{' '}
          {tab === 'completed' ? 'completed' : 'modules'} ·{' '}
          <span className="text-[color:var(--t1)]">recently visited first</span>
        </p>
        <div className="relative w-full max-w-md sm:min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--t3)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search modules…"
            className="h-10 rounded-lg border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 text-[14px] placeholder:text-[color:var(--t3)]"
          />
        </div>
      </div>

      {filteredModules.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredModules.map((mod) => (
            <ModuleLearningCard
              key={mod.id}
              mod={mod}
              status={resolveModuleStatus(mod, curriculumModules)}
              onOpen={() => router.push(`/hatch/learn/modules/${mod.id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-6 py-12 text-center">
          <p className="text-[16px] font-semibold text-[color:var(--t1)]">Nothing in this tab</p>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-[color:var(--t2)]">
            {tab === 'completed'
              ? 'Complete a module and it will appear here.'
              : 'Try a different search, or switch tabs.'}
          </p>
        </div>
      )}
    </div>
  );
}
