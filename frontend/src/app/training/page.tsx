'use client';

import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import {
  RECENT_TRAINING_SESSIONS_QUERY_PREFIX,
  RECENT_TRAINING_SESSIONS_STALE_MS,
  TRAINING_HUB_RECENT_SESSIONS_LIMIT,
} from '@/features/training/dashboardQuery';
import {
  fetchDashboardRecentSessionItems,
  DashboardSessionRow,
} from '@/features/training/DashboardRecentSessions';
import { TrainingHubBrowse } from '@/features/training/TrainingHubBrowse';
import {
  Zap, Rocket, BookOpen,
  ChevronRight,
} from 'lucide-react';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';

// ── Types ──────────────────────────────────────────────────────────────────

interface DailyChallengeToday {
  id: string;
  title: string;
  scenario_brief?: string;
  xp_reward?: number;
  bonus_xp_top3?: number;
  user_attempt: { user_id: string; rank: number; score: number } | null;
}

// ── Section heading ────────────────────────────────────────────────────────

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

// ── Hub card ───────────────────────────────────────────────────────────────

interface HubCardProps {
  icon: React.ElementType;
  title: string;
  description: string;
  href: string;
  accent: string;
  tag?: string;
  onClick: () => void;
}

function HubCard({ icon: Icon, title, description, accent, tag, onClick }: HubCardProps) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col gap-4 rounded-2xl p-5 text-left transition-all duration-150
        hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98] w-full"
      style={{ background: 'var(--sn-bg-card)', border: `1px solid ${accent}25` }}
    >
      <div className="flex items-start justify-between">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: `${accent}18` }}
        >
          <Icon className="w-5 h-5" style={{ color: accent }} />
        </div>
        {tag && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
            style={{ color: accent, borderColor: `${accent}40`, background: `${accent}10` }}>
            {tag}
          </span>
        )}
      </div>
      <div className="flex-1">
        <p className="text-sm font-semibold text-foreground leading-snug">{title}</p>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>
      </div>
      <ChevronRight className="w-4 h-4 self-end opacity-30 group-hover:opacity-70 transition-opacity"
        style={{ color: accent }} />
    </button>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function PracticeHubPage() {
  const router = useRouter();
  const { user } = useAuthStore();

  const { data: dashboardSessions = [], isPending: loadingDashboardSessions } = useQuery({
    queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX, user?.id],
    queryFn: () =>
      fetchDashboardRecentSessionItems(TRAINING_HUB_RECENT_SESSIONS_LIMIT),
    enabled: Boolean(user?.id),
    staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
  });

  const { data: challenge } = useQuery<DailyChallengeToday | null>({
    queryKey: ['daily-challenge-today'],
    queryFn: async () => {
      const r = await authFetch<DailyChallengeToday>('/api/daily-challenge/today');
      return r.data ?? null;
    },
    staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
  });

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="mx-auto w-full max-w-[min(100%,92rem)] space-y-10 p-6 not-italic font-sans lg:p-8">

          {/* ── Header ── */}
          <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
            <TrainingFlowBackButton href="/home" ariaLabel="Back to dashboard" className="mt-1 shrink-0" />
            <div className="min-w-0 space-y-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Practice</h1>
              <p className="max-w-4xl text-sm leading-relaxed text-muted-foreground">
                Everything you need to sharpen your sales game.
              </p>
            </div>
          </header>

          <div className="h-px bg-gradient-to-r from-transparent via-border/80 to-transparent" aria-hidden />

          <TrainingHubBrowse />

          {/* ── More ways to practice ── */}
          <div>
            <SectionLabel>More ways to practice</SectionLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <HubCard
                icon={Zap}
                title="Daily Challenge"
                description={
                  challenge
                    ? challenge.user_attempt
                      ? `✓ Done · ${challenge.title}`
                      : challenge.title
                    : "Today's focused challenge"
                }
                href="/daily-challenge"
                accent="var(--sn-gold)"
                tag={challenge?.xp_reward ? `+${challenge.xp_reward} XP` : 'TODAY'}
                onClick={() => router.push('/daily-challenge')}
              />
              <HubCard
                icon={Rocket}
                title="30-Day Fast Track"
                description="Structured program from uncertain to unstoppable in 30 days."
                href="/fast-track"
                accent="var(--sn-red)"
                tag="PROGRAM"
                onClick={() => router.push('/fast-track')}
              />
              <HubCard
                icon={BookOpen}
                title="Deal Debrief"
                description="Connect real deal outcomes to your practice data for AI insights."
                href="/deals/debrief"
                accent="var(--sn-blue)"
                tag="INSIGHTS"
                onClick={() => router.push('/deals/debrief')}
              />
            </div>
          </div>

          {/* ── Recent sessions (same card + rows as home dashboard) ── */}
          <div
            className="rounded-2xl border border-border/80 p-5 shadow-card sm:p-6"
            style={{ background: 'var(--sn-bg-card)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="section-label">Recent Sessions</h3>
              <button
                type="button"
                onClick={() => router.push('/sessions')}
                className="link text-[11px]"
              >
                View all →
              </button>
            </div>
            {loadingDashboardSessions ? (
              <div className="space-y-2">
                {Array.from({ length: TRAINING_HUB_RECENT_SESSIONS_LIMIT }, (_, i) => (
                  <div key={i} className="flex items-center gap-3 p-3">
                    <div className="w-9 h-9 rounded-full sn-skeleton" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-32 rounded sn-skeleton" />
                      <div className="h-3 w-24 rounded sn-skeleton" />
                    </div>
                    <div className="h-4 w-10 rounded sn-skeleton" />
                  </div>
                ))}
              </div>
            ) : dashboardSessions.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-sm" style={{ color: 'var(--sn-text-2)' }}>No sessions yet</p>
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('training-hub-practice')?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="link mt-2 block text-center"
                >
                  Pick a scenario to start →
                </button>
              </div>
            ) : (
              <div className="space-y-0.5">
                {dashboardSessions.map((s) => (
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
      </AppShell>
    </ProtectedRoute>
  );
}
