'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useGamificationStore } from '@/store/gamificationStore';
import {
  RECENT_TRAINING_SESSIONS_QUERY_PREFIX,
  RECENT_TRAINING_SESSIONS_STALE_MS,
  TRAINING_HUB_RECENT_SESSIONS_LIMIT,
  TRAINING_HUB_COACH_SESSIONS_LIMIT,
} from '@/features/training/dashboardQuery';
import {
  fetchDashboardRecentSessionItems,
  DashboardSessionRow,
} from '@/features/training/DashboardRecentSessions';
import { TrainingHubBrowse } from '@/features/training/TrainingHubBrowse';
import { buildTrainingCoachPlan } from '@/features/training/trainingCoachPlan';
import {
  Zap,
  Rocket,
  FileBarChart,
  ChevronRight,
  Sparkles,
  ArrowDown,
  ExternalLink,
} from 'lucide-react';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';

interface DailyChallengeToday {
  id: string;
  title: string;
  scenario_brief?: string;
  xp_reward?: number;
  bonus_xp_top3?: number;
  user_attempt: { user_id: string; rank: number; score: number } | null;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span className="h-3 w-0.5 shrink-0 rounded-full" style={{ background: 'var(--sn-red)' }} aria-hidden />
      <p
        className="text-[11px] font-semibold uppercase tracking-[0.14em]"
        style={{ color: 'var(--sn-text-3)' }}
      >
        {children}
      </p>
    </div>
  );
}

interface HubCardProps {
  icon: React.ElementType;
  title: string;
  description: string;
  accent: string;
  tag?: string;
  onClick: () => void;
  variant?: 'gold' | 'rose' | 'violet';
}

function HubCard({ icon: Icon, title, description, accent, tag, onClick, variant = 'gold' }: HubCardProps) {
  const variantRing =
    variant === 'rose'
      ? 'hover:shadow-[0_0_40px_-8px_rgba(45,212,191,0.45)]'
      : variant === 'violet'
        ? 'hover:shadow-[0_0_40px_-8px_rgba(139,92,246,0.4)]'
        : 'hover:shadow-[0_0_40px_-8px_rgba(234,179,8,0.35)]';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`sn-panel-dark group relative flex w-full flex-col gap-4 overflow-hidden rounded-2xl p-5 text-left transition-all duration-200 hover:-translate-y-1 ${variantRing} active:scale-[0.99]`}
      style={{
        border: `1px solid ${accent}33`,
      }}
    >
      <div
        className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-25 blur-2xl"
        style={{ background: accent }}
        aria-hidden
      />
      <div className="relative flex items-start justify-between gap-3">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10"
          style={{ background: `${accent}22` }}
        >
          <Icon className="h-5 w-5" style={{ color: accent }} />
        </div>
        {tag && (
          <span
            className="rounded-full border px-2.5 py-0.5 text-[10px] font-bold"
            style={{ color: accent, borderColor: `${accent}55`, background: `${accent}14` }}
          >
            {tag}
          </span>
        )}
      </div>
      <div className="relative flex-1">
        <p className="text-sm font-bold leading-snug text-zinc-50">{title}</p>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{description}</p>
      </div>
      <ChevronRight
        className="relative h-4 w-4 self-end opacity-40 transition-opacity group-hover:opacity-90"
        style={{ color: accent }}
      />
    </button>
  );
}

export default function PracticeHubPage() {
  const router = useRouter();
  const { user, role, initialized: authInitialized } = useAuthStore();
  const { summary, initialize, initialized } = useGamificationStore();

  useEffect(() => {
    if (user && !initialized) void initialize();
  }, [user, initialized, initialize]);

  useEffect(() => {
    if (!role) return;
    if (role !== 'salesrep') {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [role, router]);

  const { data: dashboardSessions = [], isPending: loadingDashboardSessions } = useQuery({
    queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX, user?.id],
    queryFn: () => fetchDashboardRecentSessionItems(TRAINING_HUB_COACH_SESSIONS_LIMIT),
    enabled: Boolean(user?.id) && authInitialized && role === 'salesrep',
    staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
  });

  const recentSlice = useMemo(
    () => dashboardSessions.slice(0, TRAINING_HUB_RECENT_SESSIONS_LIMIT),
    [dashboardSessions],
  );

  const coachPlan = useMemo(
    () => buildTrainingCoachPlan(dashboardSessions, summary),
    [dashboardSessions, summary],
  );

  const { data: challenge } = useQuery<DailyChallengeToday | null>({
    queryKey: ['daily-challenge-today'],
    queryFn: async () => {
      const r = await authFetch<DailyChallengeToday>('/api/daily-challenge/today');
      return r.data ?? null;
    },
    staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
    enabled: authInitialized && role === 'salesrep',
  });

  const scrollToPractice = () => {
    document.getElementById('training-hub-practice')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!authInitialized) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">
            Loading…
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (role !== 'salesrep') {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">
            Redirecting…
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="relative min-h-screen bg-background pb-16 font-sans text-foreground">
          <div className="sn-aurora-hero-strong pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-40" aria-hidden />
          <div className="relative mx-auto w-full max-w-[min(100%,92rem)] space-y-12 px-6 pb-2 pt-[max(1.75rem,env(safe-area-inset-top,0px))] not-italic sm:pt-10 lg:px-8 lg:pt-12">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
              <TrainingFlowBackButton href="/home" ariaLabel="Back to dashboard" className="sm:mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-200">
                    AI coach
                  </span>
                  <span className="text-[11px] text-muted-foreground">Personalized · {new Date().getFullYear()}</span>
                </div>
                <h1 className="sn-page-title text-foreground">Practice</h1>
                <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
                  We surface what to run next from your history — you show up and talk.
                </p>
              </div>
            </header>

            <section className="sn-panel-dark relative overflow-hidden rounded-3xl border border-border dark:border-white/10 shadow-2xl">
              <div
                className="pointer-events-none absolute inset-0 opacity-35"
                style={{
                  background:
                    'radial-gradient(ellipse 60% 80% at 0% 0%, rgba(45,212,191,0.18), transparent 50%), radial-gradient(ellipse 50% 60% at 100% 100%, rgba(167,139,250,0.15), transparent 45%)',
                }}
                aria-hidden
              />
              <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.15fr_1fr] lg:items-center">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-violet-700 dark:text-violet-200">
                    <Sparkles className="h-5 w-5 shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-widest text-violet-700/90 dark:text-violet-300/90">
                      What to do next
                    </span>
                  </div>
                  <h2 className="font-sans text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-3xl">
                    {coachPlan.headline}
                  </h2>
                  <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">{coachPlan.subline}</p>
                  <ul className="space-y-2.5">
                    {coachPlan.bullets.map((line, i) => (
                      <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-foreground/90 dark:text-zinc-300">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-br from-violet-400 to-fuchsia-500" />
                        {line}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={scrollToPractice}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110"
                    >
                      <ArrowDown className="h-4 w-4" />
                      Jump to scenarios
                    </button>
                    {coachPlan.prioritySessionId && (
                      <button
                        type="button"
                        onClick={() => router.push(`/sessions/${coachPlan.prioritySessionId}`)}
                        className="inline-flex items-center gap-2 rounded-full border border-border dark:border-white/15 bg-muted/35 dark:bg-white/5 px-4 py-2.5 text-sm font-semibold text-foreground transition hover:bg-muted/60 dark:hover:bg-white/10"
                      >
                        Open priority session
                        <ExternalLink className="h-3.5 w-3.5 opacity-70" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                  {coachPlan.metrics.map((m) => (
                    <div
                      key={m.label}
                      className="rounded-2xl border border-border dark:border-white/10 bg-muted/35 dark:bg-black/25 px-4 py-4 backdrop-blur-sm"
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{m.label}</p>
                      <p className="mt-2 text-2xl font-black tabular-nums text-foreground">{m.value}</p>
                      {m.hint && <p className="mt-1 text-[11px] text-muted-foreground">{m.hint}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <TrainingHubBrowse coachPreset={coachPlan.coachPreset} />

            <div>
              <SectionLabel>More ways to level up</SectionLabel>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <HubCard
                  icon={Zap}
                  title="Daily Challenge"
                  description={
                    challenge
                      ? challenge.user_attempt
                        ? `Done for today · ${challenge.title}`
                        : challenge.title
                      : "Today's focused challenge — short, sharp, scored."
                  }
                  accent="#eab308"
                  variant="gold"
                  tag={challenge?.xp_reward ? `+${challenge.xp_reward} XP` : 'TODAY'}
                  onClick={() => router.push('/daily-challenge')}
                />
                <HubCard
                  icon={Rocket}
                  title="30-Day Fast Track"
                  description="Structured reps from uncertain to unstoppable — one day at a time."
                  accent="var(--sn-red)"
                  variant="rose"
                  tag="PROGRAM"
                  onClick={() => router.push('/fast-track')}
                />
                <HubCard
                  icon={FileBarChart}
                  title="Session reports"
                  description="Every scored run has a full breakdown — trends, talk tracks, and what to fix next."
                  accent="#a78bfa"
                  variant="violet"
                  tag="INSIGHTS"
                  onClick={() => router.push('/sessions')}
                />
              </div>
            </div>

            <div className="sn-panel-dark-soft overflow-hidden rounded-3xl border border-border dark:border-white/10 shadow-xl">
              <div className="flex flex-col gap-3 border-b border-border dark:border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Recent sessions</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Latest reps — tap a row for detail.</p>
                </div>
                <button
                  type="button"
                  onClick={() => router.push('/sessions')}
                  className="self-start text-sm font-semibold text-[var(--sn-red)] hover:underline sm:self-auto"
                >
                  View all →
                </button>
              </div>
              <div className="p-3 sm:p-4">
                {loadingDashboardSessions ? (
                  <div className="space-y-2">
                    {Array.from({ length: TRAINING_HUB_RECENT_SESSIONS_LIMIT }, (_, i) => (
                      <div key={i} className="flex items-center gap-3 p-3">
                        <div className="h-9 w-9 rounded-full sn-skeleton" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3.5 w-32 rounded sn-skeleton" />
                          <div className="h-3 w-24 rounded sn-skeleton" />
                        </div>
                        <div className="h-4 w-10 rounded sn-skeleton" />
                      </div>
                    ))}
                  </div>
                ) : recentSlice.length === 0 ? (
                  <div className="py-10 text-center">
                    <p className="text-sm text-muted-foreground">No sessions yet</p>
                    <button type="button" onClick={scrollToPractice} className="link mt-3 text-sm font-semibold">
                      Start below →
                    </button>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {recentSlice.map((s) => (
                      <DashboardSessionRow
                        key={s.id}
                        session={s}
                        onClick={() => router.push(`/sessions/${s.id}`)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
              SalesNest uses AI and simulated conversations. Scores are directional — use them to improve, not as
              guarantees.
            </p>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
