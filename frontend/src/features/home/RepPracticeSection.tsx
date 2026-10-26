'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronRight,
  DoorOpen,
  FileSearch,
  Flame,
  Folder as FolderIcon,
  Maximize2,
  MessageSquareWarning,
  Mic,
  Phone,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { GamificationSummary } from '@/features/gamification/api';
import {
  sessionDateMs,
  sessionScore,
  sessionTitle,
  useRepHomeSessions,
} from '@/features/home/RepHomePracticeScoreCard';
import { recentChats, type DeskState } from '@/features/open-house/desk/model';
import { loadDesk } from '@/features/open-house/desk/storage';
import { getPlaygroundScenarios, type PlaygroundScenario } from '@/features/playground/api';
import { buildPracticeHistoryKpiPanels } from '@/features/training/practiceHistoryKpiPanels';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const BAR_COUNT = 12;
const SCENARIO_ROWS = 4;
const DESK_ROWS = 4;
const WEEK_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const PANEL = cn(
  'flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
  'shadow-[0_1px_2px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.04)]',
  'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
);

const INSET_TILE =
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/70 dark:bg-[color:var(--s2)]/40';

const ROW_LINK = cn(
  INSET_TILE,
  'group flex items-center gap-3 px-3.5 py-3 transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)]',
);

type Band = 'strong' | 'track' | 'work';

const BAND: Record<Band, { label: string; bar: string; dot: string; chip: string }> = {
  strong: {
    label: 'Strong',
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  track: {
    label: 'On track',
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    chip: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
  },
  work: {
    label: 'Needs work',
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
    chip: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
};

function bandOf(score: number): Band {
  if (score >= 80) return 'strong';
  if (score >= 60) return 'track';
  return 'work';
}

function relativeDay(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - d.getTime()) / 86_400_000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return `${diff} days ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/* ─── Shared pieces ─────────────────────────────────────────────────── */

function PanelHeader({
  icon: Icon,
  tone,
  eyebrow,
  title,
  action,
}: {
  icon: LucideIcon;
  tone: keyof typeof WORKSPACE_KPI_ICON_SHELL;
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-3 px-6 pt-6">
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-full ring-1 ring-inset',
            WORKSPACE_KPI_ICON_SHELL[tone],
          )}
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">{eyebrow}</p>
          <h3 className="truncate text-base font-semibold tracking-tight text-[color:var(--t1)]">{title}</h3>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

function PillLink({ href, children, primary }: { href: string; children: ReactNode; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sn-xs font-semibold transition-colors',
        primary
          ? 'bg-[color:var(--blue)] text-white hover:brightness-110'
          : 'border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--blue)] hover:bg-[color:var(--s2)] dark:bg-transparent',
      )}
    >
      {children}
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

function PanelFooter({ children }: { children: ReactNode }) {
  return (
    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line2)] px-6 py-4">
      {children}
    </div>
  );
}

function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-[color:var(--s2)] text-[color:var(--t3)] ring-1 ring-inset ring-[color:var(--line2)]">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="text-[15px] font-semibold text-[color:var(--t1)]">{title}</p>
      <p className="max-w-xs text-sn-sm text-[color:var(--t2)]">{hint}</p>
    </div>
  );
}

function DeltaPill({ value }: { value: number | null }) {
  if (value == null) return null;
  const flat = value === 0;
  const up = value > 0;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-sn-xs font-semibold tabular-nums',
        flat
          ? 'bg-[color:var(--s2)] text-[color:var(--t2)]'
          : up
            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
            : 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
      )}
    >
      {flat ? 'Steady' : `${up ? '+' : ''}${value}`}
    </span>
  );
}

function ProgressBar({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s4)]">
      <div
        className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700 ease-out"
        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
      />
    </div>
  );
}

function ScoreChip({ score }: { score: number }) {
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums', BAND[bandOf(score)].chip)}>
      {Math.round(score)}
    </span>
  );
}

/* ─── Practice score ────────────────────────────────────────────────── */

function PracticeScorePanel() {
  const [open, setOpen] = useState(false);
  const { data: sessions = [], isLoading } = useRepHomeSessions();

  const stats = useMemo(() => {
    const scored = sessions
      .map((row) => ({ score: sessionScore(row), ms: sessionDateMs(row) ?? 0, title: sessionTitle(row) }))
      .filter((r): r is { score: number; ms: number; title: string } => r.score != null)
      .sort((a, b) => a.ms - b.ms);
    if (!scored.length) return null;
    const scores = scored.map((r) => r.score);
    const mean = (xs: number[]) => xs.reduce((s, n) => s + n, 0) / xs.length;
    const recent = scores.slice(-5);
    const prior = scores.slice(-10, -5);
    const bands = { strong: 0, track: 0, work: 0 } as Record<Band, number>;
    for (const s of scores) bands[bandOf(s)] += 1;
    return {
      recentAvg: Math.round(mean(recent)),
      delta: prior.length ? Math.round(mean(recent) - mean(prior)) : null,
      last: scores[scores.length - 1]!,
      best: Math.max(...scores),
      count: scores.length,
      bars: scored.slice(-BAR_COUNT),
      bands,
    };
  }, [sessions]);

  const panel = useMemo(() => {
    const rows = sessions.map((row, i) => {
      const dateMs = sessionDateMs(row);
      return {
        id: String(row.id ?? i),
        title: sessionTitle(row),
        dateMs,
        dateLabel: dateMs ? new Date(dateMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '',
        score: sessionScore(row),
        feedbackHref: '/hatch/learn/history',
      };
    });
    return { ...buildPracticeHistoryKpiPanels(rows)['Average score'], title: 'Average practice score' };
  }, [sessions]);

  const band = stats ? BAND[bandOf(stats.recentAvg)] : null;

  return (
    <section className={PANEL} aria-label="Practice score">
      <PanelHeader
        icon={BarChart3}
        tone="violet"
        eyebrow="Performance"
        title="Practice score"
        action={
          stats ? (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex size-8 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              aria-label="Open score breakdown"
              title="Score breakdown"
            >
              <Maximize2 className="size-4" aria-hidden />
            </button>
          ) : null
        }
      />

      {isLoading ? (
        <div className="space-y-4 px-6 pb-6 pt-5" aria-busy="true">
          <div className="h-10 w-32 sn-sk rounded-lg" />
          <div className="grid grid-cols-3 gap-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 sn-sk rounded-2xl" />
            ))}
          </div>
          <div className="h-28 w-full sn-sk rounded-xl" />
        </div>
      ) : !stats || !band ? (
        <EmptyState icon={BarChart3} title="No scored practice yet" hint="Run a roleplay to get your first score." />
      ) : (
        <div className="flex flex-1 flex-col gap-5 px-6 pb-6 pt-5">
          <div>
            <div className="flex items-end gap-3">
              <p className="text-[2.75rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[color:var(--t1)]">
                {stats.recentAvg}
                <span className="ml-1 text-sn-sm font-medium tracking-normal text-[color:var(--t3)]">/ 100</span>
              </p>
              <div className="mb-1 flex items-center gap-1.5">
                <span className={cn('rounded-full px-2 py-0.5 text-sn-xs font-semibold', band.chip)}>{band.label}</span>
                <DeltaPill value={stats.delta} />
              </div>
            </div>
            <p className="mt-2 text-sn-sm text-[color:var(--t2)]">
              Average of your last {Math.min(5, stats.count)} scored session{stats.count === 1 ? '' : 's'}
              {stats.delta != null ? ', compared with the 5 before' : ''}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {[
              { label: 'Sessions', value: stats.count },
              { label: 'Best', value: stats.best },
              { label: 'Last', value: stats.last },
            ].map((m) => (
              <div key={m.label} className={cn(INSET_TILE, 'px-3.5 py-3')}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">{m.label}</p>
                <p className="mt-1.5 text-xl font-semibold leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
                  {m.value}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-auto">
            <div className="relative flex h-28 items-end gap-1.5" role="img" aria-label="Scores of your recent sessions">
              <span
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[color:var(--line2)]"
                style={{ bottom: `${stats.recentAvg}%` }}
                aria-hidden
              />
              {stats.bars.map((b, i) => (
                <div
                  key={`${b.ms}-${i}`}
                  className="group relative flex h-full min-w-0 flex-1 items-end"
                  title={`${b.title}: ${b.score}`}
                >
                  <div
                    className={cn(
                      'w-full rounded-t-md opacity-80 transition-opacity group-hover:opacity-100',
                      BAND[bandOf(b.score)].bar,
                      i === stats.bars.length - 1 && 'opacity-100',
                    )}
                    style={{ height: `${Math.max(4, b.score)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-[color:var(--t3)]">
              <span>Older</span>
              <span>Latest</span>
            </div>
          </div>
        </div>
      )}

      <PanelFooter>
        {stats ? (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {(Object.keys(BAND) as Band[]).map((key) => (
              <li key={key} className="flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
                <span className={cn('size-2 rounded-full', BAND[key].dot)} aria-hidden />
                {BAND[key].label}
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">{stats.bands[key]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <PillLink href={stats ? '/hatch/learn/analytics' : '/training'} primary={!stats}>
          {stats ? 'See trend' : 'Start practice'}
        </PillLink>
      </PanelFooter>

      <AnalyticsNumberBreakdown open={open} onClose={() => setOpen(false)} panel={panel} />
    </section>
  );
}

/* ─── Training Hub: practice next ───────────────────────────────────── */

const DIFFICULTY: Record<string, { label: string; chip: string; well: keyof typeof WORKSPACE_KPI_ICON_SHELL }> = {
  easy: { label: 'Easy', chip: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300', well: 'emerald' },
  medium: { label: 'Medium', chip: 'bg-amber-500/12 text-amber-800 dark:text-amber-300', well: 'amber' },
  hard: { label: 'Hard', chip: 'bg-rose-500/12 text-rose-700 dark:text-rose-300', well: 'orange' },
};

function difficultyOf(s: PlaygroundScenario) {
  return DIFFICULTY[s.difficulty?.toLowerCase()] ?? DIFFICULTY.medium!;
}

function scenarioHref(id: string) {
  return `/training?scenario=${encodeURIComponent(id)}#training-hub-practice`;
}

function TrainingHubPanel() {
  const { user, getToken } = useAuthStore();
  const { data, isPending } = useQuery({
    queryKey: ['playground-scenarios-hub', user?.id],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error('Not signed in');
      return getPlaygroundScenarios(token);
    },
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const { rows, assignedOpen, done, total } = useMemo(() => {
    const all = data?.scenarios ?? [];
    const isAssigned = (s: PlaygroundScenario) => s.source === 'assigned';
    const open = all.filter((s) => !s.completed);
    const ordered = [
      ...open.filter(isAssigned),
      ...open.filter((s) => !isAssigned(s)).sort((a, b) => a.sort_order - b.sort_order),
    ];
    return {
      rows: (ordered.length ? ordered : all).slice(0, SCENARIO_ROWS),
      assignedOpen: open.filter(isAssigned).length,
      done: all.filter((s) => s.completed).length,
      total: all.length,
    };
  }, [data]);

  return (
    <section className={PANEL} aria-label="Practice next">
      <PanelHeader
        icon={Phone}
        tone="sky"
        eyebrow="Training Hub"
        title="Practice next"
        action={
          assignedOpen ? (
            <span className="rounded-full bg-sky-500/12 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-sky-700 dark:text-sky-300">
              {assignedOpen} assigned
            </span>
          ) : null
        }
      />

      {isPending ? (
        <div className="space-y-2 px-6 pb-6 pt-5" aria-busy="true">
          {Array.from({ length: SCENARIO_ROWS }).map((_, i) => (
            <div key={i} className="h-16 sn-sk rounded-2xl" />
          ))}
        </div>
      ) : !rows.length ? (
        <EmptyState icon={Phone} title="No scenarios yet" hint="Open the Training Hub to build practice calls for your market." />
      ) : (
        <ul className="flex flex-1 flex-col gap-2 px-6 pb-6 pt-5">
          {rows.map((s) => {
            const diff = difficultyOf(s);
            const assigned = s.source === 'assigned';
            return (
              <li key={s.id}>
                <Link href={scenarioHref(s.id)} className={ROW_LINK}>
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                      WORKSPACE_KPI_ICON_SHELL[diff.well],
                    )}
                    aria-hidden
                  >
                    <Mic className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{s.title}</span>
                      {assigned ? (
                        <span className="shrink-0 rounded-full bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                          Assigned
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 truncate text-sn-xs text-[color:var(--t2)]">
                      <UserRound className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">
                        {s.persona_name}
                        {s.estimated_duration_minutes ? ` · ${s.estimated_duration_minutes} min` : ''}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {s.best_score != null ? <ScoreChip score={s.best_score} /> : null}
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', diff.chip)}>{diff.label}</span>
                    <ChevronRight
                      className="size-4 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <PanelFooter>
        {total ? (
          <div className="flex min-w-[9rem] flex-1 items-center gap-2.5">
            <div className="w-24">
              <ProgressBar pct={(done / total) * 100} />
            </div>
            <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
              {done} of {total} done
            </span>
          </div>
        ) : (
          <span />
        )}
        <PillLink href="/training" primary>
          Open Training Hub
        </PillLink>
      </PanelFooter>
    </section>
  );
}

/* ─── Practice desk: prep for real calls ────────────────────────────── */

const DESK_STEPS: { icon: LucideIcon; title: string; hint: string }[] = [
  { icon: FileSearch, title: 'Drop in the deal', hint: 'Paste a listing link, notes, or a file.' },
  { icon: MessageSquareWarning, title: 'Get the brief', hint: 'Facts, buyer needs, and likely objections.' },
  { icon: Mic, title: 'Practice that call', hint: 'Run a voice roleplay on that exact deal.' },
];

function PracticeDeskPanel() {
  const [desk, setDesk] = useState<DeskState | null>(null);

  useEffect(() => {
    setDesk(loadDesk());
  }, []);

  const { rows, stats } = useMemo(() => {
    if (!desk) return { rows: [], stats: null };
    const folders = new Map(desk.folders.map((f) => [f.id, f.name]));
    const runs = desk.chats.flatMap((c) => c.practice ?? []);
    const scores = runs
      .map((r) => r.result?.overallScore)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    return {
      rows: recentChats(desk)
        .slice(0, DESK_ROWS)
        .map((chat) => {
          const scored = (chat.practice ?? [])
            .map((r) => r.result?.overallScore)
            .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
          const lastTurn = chat.turns[chat.turns.length - 1];
          return {
            id: chat.id,
            title: chat.title || lastTurn?.title || 'Untitled prep',
            folder: chat.folderId ? folders.get(chat.folderId) ?? null : null,
            detail: lastTurn?.domain || lastTurn?.overview || '',
            runs: chat.practice?.length ?? 0,
            best: scored.length ? Math.max(...scored) : null,
            updated: relativeDay(chat.updatedAt),
          };
        }),
      stats: {
        preps: desk.chats.length,
        runs: runs.length,
        avg: scores.length ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length) : null,
      },
    };
  }, [desk]);

  return (
    <section className={PANEL} aria-label="Practice desk">
      <PanelHeader
        icon={DoorOpen}
        tone="emerald"
        eyebrow="Practice desk"
        title="Prep for real calls"
        action={
          rows.length ? (
            <Link href="/open-house" className="text-sn-sm font-semibold text-[color:var(--blue)] hover:opacity-80">
              New prep
            </Link>
          ) : null
        }
      />

      {!desk ? (
        <div className="space-y-2 px-6 pb-6 pt-5" aria-busy="true">
          <div className="h-16 sn-sk rounded-2xl" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 sn-sk rounded-2xl" />
          ))}
        </div>
      ) : !rows.length ? (
        <div className="flex flex-1 flex-col gap-4 px-6 pb-6 pt-5">
          <p className="text-sn-sm text-[color:var(--t2)]">
            Have a real call coming up? Turn the deal into a brief and rehearse it before you dial.
          </p>
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {DESK_STEPS.map((step, i) => (
              <li key={step.title} className={cn(INSET_TILE, 'flex flex-col gap-2 p-4')}>
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'flex size-9 items-center justify-center rounded-xl ring-1 ring-inset',
                      WORKSPACE_KPI_ICON_SHELL.emerald,
                    )}
                    aria-hidden
                  >
                    <step.icon className="size-4" />
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-[color:var(--t3)]">0{i + 1}</span>
                </div>
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{step.title}</p>
                <p className="text-sn-xs leading-relaxed text-[color:var(--t2)]">{step.hint}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-4 px-6 pb-6 pt-5">
          {stats ? (
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Preps', value: stats.preps },
                { label: 'Practice runs', value: stats.runs },
                { label: 'Avg desk score', value: stats.avg ?? '–' },
              ].map((m) => (
                <div key={m.label} className={cn(INSET_TILE, 'px-3.5 py-3')}>
                  <p className="truncate text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                    {m.label}
                  </p>
                  <p className="mt-1.5 text-xl font-semibold leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
                    {m.value}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          <ul className="flex flex-col gap-2">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/open-house?chat=${encodeURIComponent(r.id)}`} className={ROW_LINK}>
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                      WORKSPACE_KPI_ICON_SHELL.emerald,
                    )}
                    aria-hidden
                  >
                    <FileSearch className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">{r.title}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 truncate text-sn-xs text-[color:var(--t2)]">
                      {r.folder ? (
                        <>
                          <FolderIcon className="size-3 shrink-0" aria-hidden />
                          <span className="truncate">{r.folder}</span>
                          <span aria-hidden>·</span>
                        </>
                      ) : null}
                      <span className="shrink-0">{r.updated}</span>
                      {r.detail ? (
                        <>
                          <span aria-hidden>·</span>
                          <span className="truncate">{r.detail}</span>
                        </>
                      ) : null}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {r.best != null ? (
                      <ScoreChip score={r.best} />
                    ) : (
                      <span className="hidden rounded-full bg-[color:var(--s2)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--t2)] sm:inline">
                        {r.runs ? `${r.runs} run${r.runs === 1 ? '' : 's'}` : 'Not practiced'}
                      </span>
                    )}
                    <ChevronRight
                      className="size-4 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <PanelFooter>
        <span className="text-sn-xs text-[color:var(--t3)]">Briefs, objections, and practice for live deals</span>
        <PillLink href="/open-house" primary={!rows.length}>
          {rows.length ? 'Open Practice desk' : 'Start a prep'}
        </PillLink>
      </PanelFooter>
    </section>
  );
}

/* ─── Momentum: streak and standing ─────────────────────────────────── */

type BoardRow = { user_id: string; name: string; rank: number; xp: number };
type HatchBoardRow = { user_id: string; name?: string; rank?: number; hatch_xp?: number };

function useLeaderboard() {
  const { user, initialized } = useAuthStore();
  return useQuery({
    queryKey: ['hatch-leaderboard', user?.id],
    queryFn: async (): Promise<BoardRow[]> => {
      const res = await api.get<HatchBoardRow[]>('/api/hatch/leaderboard');
      if (res.error) throw new Error(res.error);
      return (Array.isArray(res.data) ? res.data : []).map((row, i) => ({
        user_id: String(row.user_id),
        name: row.name?.trim() || 'Unknown',
        rank: row.rank || i + 1,
        xp: Number(row.hatch_xp ?? 0),
      }));
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });
}

function MomentumPanel({ gamification }: { gamification: GamificationSummary | null }) {
  const { user } = useAuthStore();
  const { data: board = [], isPending } = useLeaderboard();

  const streak = gamification?.streak_current ?? 0;
  const week = gamification?.streak_week_days ?? [];
  const todayIdx = (new Date().getDay() + 6) % 7;
  const practicedToday = Boolean(week[todayIdx]);

  const sorted = useMemo(() => board.slice().sort((a, b) => a.rank - b.rank), [board]);
  const myIndex = sorted.findIndex((r) => r.user_id === user?.id);
  const me = myIndex >= 0 ? sorted[myIndex]! : null;
  const above = myIndex > 0 ? sorted[myIndex - 1]! : null;
  const gap = me && above ? Math.max(0, above.xp - me.xp + 1) : null;
  const towardNext = me && above && above.xp > 0 ? Math.min(100, Math.round((me.xp / above.xp) * 100)) : 100;

  return (
    <section className={PANEL} aria-label="Momentum">
      <PanelHeader icon={Flame} tone="orange" eyebrow="Momentum" title="Streak and standing" />

      <div className="flex flex-1 flex-col gap-5 px-6 pb-6 pt-5">
        <div className="grid grid-cols-2 gap-2.5">
          <div className={cn(INSET_TILE, 'px-3.5 py-3.5')}>
            <span className="inline-flex rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-orange-700 dark:text-orange-300">
              Streak
            </span>
            <p className="mt-2.5 text-[1.75rem] font-semibold leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
              {streak}
              <span className="ml-1 text-sn-xs font-medium tracking-normal text-[color:var(--t3)]">
                day{streak === 1 ? '' : 's'}
              </span>
            </p>
          </div>
          <div className={cn(INSET_TILE, 'px-3.5 py-3.5')}>
            <span className="inline-flex rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-sky-700 dark:text-sky-300">
              Team rank
            </span>
            {isPending ? (
              <div className="mt-2.5 h-7 w-16 sn-sk rounded-md" />
            ) : (
              <p className="mt-2.5 text-[1.75rem] font-semibold leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
                {me ? `#${me.rank}` : '–'}
                {me ? (
                  <span className="ml-1 text-sn-xs font-medium tracking-normal text-[color:var(--t3)]">
                    of {sorted.length}
                  </span>
                ) : null}
              </p>
            )}
          </div>
        </div>

        <div>
          <div className="mb-2.5 flex items-center justify-between text-sn-xs">
            <span className="font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">This week</span>
            <span className={practicedToday ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'text-[color:var(--t2)]'}>
              {practicedToday ? 'Done for today' : 'Practice today to keep it going'}
            </span>
          </div>
          <ol className="flex justify-between gap-1.5">
            {WEEK_LABELS.map((label, i) => {
              const active = Boolean(week[i]);
              const today = i === todayIdx;
              return (
                <li key={`${label}-${i}`} className="flex flex-1 flex-col items-center gap-1.5">
                  <span
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full text-white transition-colors',
                      active ? 'bg-orange-500' : 'bg-[color:var(--s2)] ring-1 ring-inset ring-[color:var(--line2)]',
                      today && !active && 'ring-2 ring-orange-400/70',
                    )}
                    aria-label={`${label}: ${active ? 'practiced' : 'no practice'}`}
                  >
                    {active ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
                  </span>
                  <span
                    className={cn(
                      'text-[10px] font-medium',
                      today ? 'font-semibold text-[color:var(--t1)]' : 'text-[color:var(--t3)]',
                    )}
                  >
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-auto">
          {isPending ? (
            <div className="h-10 w-full sn-sk rounded-lg" />
          ) : !me ? (
            <p className="text-sn-sm text-[color:var(--t2)]">Complete a module or a scored roleplay to join the board.</p>
          ) : (
            <>
              <p className="text-sn-sm text-[color:var(--t2)]">
                {above && gap != null ? (
                  <>
                    <span className="font-semibold text-[color:var(--t1)]">{gap.toLocaleString()} XP</span> to pass{' '}
                    {above.name.split(' ')[0]} for #{above.rank}
                  </>
                ) : (
                  'You are leading the team. Keep it up.'
                )}
              </p>
              <div className="mt-2">
                <ProgressBar pct={towardNext} />
              </div>
            </>
          )}
        </div>
      </div>

      <PanelFooter>
        <span className="text-sn-xs text-[color:var(--t3)]">
          {me ? `${me.xp.toLocaleString()} XP total` : 'Earn XP from practice'}
        </span>
        <PillLink href="/hatch/learn/leaderboard">Leaderboard</PillLink>
      </PanelFooter>
    </section>
  );
}

/* ─── Section ───────────────────────────────────────────────────────── */

export function RepPracticeSection({ gamification }: { gamification: GamificationSummary | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <PracticeScorePanel />
        <TrainingHubPanel />
      </div>
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <PracticeDeskPanel />
        <MomentumPanel gamification={gamification} />
      </div>
    </div>
  );
}
