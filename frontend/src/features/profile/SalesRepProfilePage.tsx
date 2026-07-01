'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ActivityHeatmap } from '@/components/profile/ActivityHeatmap';
import {
  getMyGamification,
  getAchievements,
  getUserActivity,
  type GamificationSummary,
  type AchievementItem,
  type UserActivityResponse,
} from '@/features/gamification/api';
import {
  Award,
  Target,
  Flame,
  Zap,
  CheckCircle,
  Lock,
  Activity,
  AlertCircle,
  BarChart3,
  Phone,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { displayNameFromAuth } from '@/lib/utils/display';
import { cn } from '@/lib/utils';
import { SALES_REP_CONNECTED_APPS_PATH } from '@/components/settings/settings-menu-config';

const SURFACE = ENTERPRISE_SURFACE_PANEL;

const KPI_TILE = cn(
  'isolate flex min-h-[152px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
  'transition-[transform,border-color,box-shadow] duration-200',
  'motion-safe:hover:-translate-y-px',
  'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
);

const NAV_LINK = cn(
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3',
  'text-[12px] font-semibold text-[color:var(--t1)] transition-colors',
  'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
);

const NAV_LINK_GHOST = cn(
  'inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)]',
  'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]',
);

function formatRoleLabel(raw: string | undefined | null): string {
  if (raw == null || String(raw).trim() === '') return 'Sales rep';
  let t = String(raw).trim();
  if (/^salesrep$/i.test(t)) return 'Sales rep';
  t = t.replace(/[_-]+/g, ' ');
  return t
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function SalesRepProfilePage() {
  const { user, profile, role } = useAuthStore();
  const { summary: storeSummary, initialize: initGamification, initialized: gamInitialized } =
    useGamificationStore();

  const [summary, setSummary] = useState<GamificationSummary | null>(null);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [activity, setActivity] = useState<UserActivityResponse | null>(null);
  const [mainLoading, setMainLoading] = useState(true);
  const [activityLoading, setActivityLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user && !gamInitialized) void initGamification();
  }, [user, gamInitialized, initGamification]);

  useEffect(() => {
    const loadData = async () => {
      if (!user) {
        setMainLoading(false);
        setActivityLoading(false);
        return;
      }
      setMainLoading(true);
      setActivityLoading(true);
      setError(null);
      try {
        const [summaryData, achievementsData] = await Promise.all([
          getMyGamification().catch(() => null),
          getAchievements().catch(() => []),
        ]);
        setSummary(summaryData);
        setAchievements(achievementsData || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load profile data');
      } finally {
        setMainLoading(false);
      }

      try {
        const activityData = await getUserActivity(365).catch(() => null);
        setActivity(activityData);
      } finally {
        setActivityLoading(false);
      }
    };
    void loadData();
  }, [user]);

  const displayName = displayNameFromAuth(user, profile);
  const profileFullName =
    typeof profile?.full_name === 'string' ? profile.full_name.trim() : '';
  const fullName: string =
    profileFullName && !profileFullName.includes('@') ? profileFullName : displayName;
  const userInitials =
    fullName
      .split(' ')
      .filter((part) => part.length > 0)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'SN';

  const g = summary ?? storeSummary;
  const level = g?.level ?? 1;
  const userRank = g?.rank ?? null;
  const xpPct = g ? Math.round((g.xp_in_level / Math.max(g.xp_to_next, 1)) * 100) : 0;
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const streakDays = g?.streak_current ?? 0;
  const roleLabel = formatRoleLabel(profile?.role ?? role);

  if (!user) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-[50vh] items-center justify-center bg-[color:var(--bg)] px-6">
            <Alert variant="destructive" className="max-w-md">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>Please log in to view your profile.</AlertDescription>
            </Alert>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (mainLoading && !g && achievements.length === 0) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="sn-dashboard-readable flex min-h-[50vh] flex-col bg-[color:var(--bg)]">
            <RouteMorphLoading label="Loading profile" variant="embedded" />
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (error && !g && achievements.length === 0) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-[50vh] items-center justify-center bg-[color:var(--bg)] px-6">
            <Alert variant="destructive" className="max-w-md">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          <div className="sn-dashboard-readable w-full space-y-8">
            {/* ── Header (matches analytics) ───────────────────────────── */}
            <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                  Level {level}
                </p>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {fullName}
                </h1>
                <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                  {roleLabel}
                  {user.email ? (
                    <>
                      {' '}
                      · <span className="text-[color:var(--t3)]">{user.email}</span>
                    </>
                  ) : null}
                  . XP, practice streaks, and badges from your Hatch sessions.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href="/training" className={NAV_LINK}>
                    <Phone className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Practice hub
                    <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
                  </Link>
                  <Link href="/hatch/learn/analytics" className={NAV_LINK_GHOST}>
                    Analytics
                  </Link>
                  <Link href="/hatch/learn/leaderboard" className={NAV_LINK_GHOST}>
                    Leaderboard
                  </Link>
                  <Link href="/settings" className={NAV_LINK_GHOST}>
                    Settings
                  </Link>
                  <Link href={SALES_REP_CONNECTED_APPS_PATH} className={NAV_LINK_GHOST}>
                    Connected apps
                  </Link>
                </div>
              </div>

              <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto sm:min-w-[220px] sm:items-end">
                <div className="text-left sm:text-right">
                  <p className="text-[clamp(2.25rem,4.5vw,3rem)] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                    {level}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-[color:var(--t2)]">current level</p>
                  {g ? (
                    <p className="mt-1 text-[12px] font-semibold text-[color:var(--blue)]">
                      {xpPct}% to level {level + 1}
                    </p>
                  ) : null}
                </div>
                {g ? (
                  <div className="w-full sm:max-w-[280px]">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[color:var(--s4)]">
                      <div
                        className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700"
                        style={{ width: `${xpPct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-[color:var(--t3)]">
                      <span>{g.xp_in_level.toLocaleString()} XP</span>
                      <span>{g.xp_to_next.toLocaleString()} to go</span>
                    </div>
                  </div>
                ) : null}
              </div>
            </header>

            {/* ── Identity + streak (analytics coach panel pattern) ───── */}
            <section className={cn(SURFACE, 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-5 sm:px-6')}>
              <div className="flex items-start gap-4">
                <Avatar className="h-12 w-12 shrink-0 border border-[color:var(--line2)]">
                  <AvatarImage src={user.user_metadata?.avatar_url as string | undefined} />
                  <AvatarFallback className="bg-gradient-to-br from-[color:var(--blue)] to-[color:var(--pu)] text-sm font-bold text-white">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                    Your progress
                  </p>
                  <p className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">
                    {(g?.xp_total ?? 0).toLocaleString()} total XP
                    {streakDays > 0 ? (
                      <>
                        {' '}
                        ·{' '}
                        <span className="inline-flex items-center gap-1 text-orange-300/90">
                          <Flame className="size-3.5 shrink-0" aria-hidden />
                          {streakDays}-day streak
                        </span>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                    {unlockedCount > 0
                      ? `${unlockedCount} badge${unlockedCount === 1 ? '' : 's'} unlocked — keep practicing to level up and climb the leaderboard.`
                      : 'Complete practice sessions to earn XP, unlock badges, and fill in your activity calendar.'}
                  </p>
                </div>
                {userRank != null && userRank > 0 ? (
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-[36px] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)]">
                      #{userRank}
                    </p>
                    <p className="mt-1 text-[11px] text-[color:var(--t2)]">team rank</p>
                  </div>
                ) : null}
              </div>
            </section>

            {/* ── KPI tiles (analytics grid) ───────────────────────────── */}
            <section aria-label="Summary metrics">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                {[
                  {
                    name: 'Total XP',
                    value: (g?.xp_total ?? 0).toLocaleString(),
                    change: g ? `Level ${level}` : 'Start practicing',
                    deltaClass: 'text-[color:var(--blue)]',
                    Icon: Zap,
                    iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                    href: '/training',
                    cta: 'Practice hub',
                  },
                  {
                    name: 'Sessions',
                    value: String(g?.total_sessions ?? 0),
                    change: streakDays > 0 ? `${streakDays}d streak` : 'Build consistency',
                    deltaClass: streakDays > 0 ? 'text-orange-300/90' : 'text-[color:var(--t2)]',
                    Icon: Activity,
                    iconShell: 'bg-violet-500/10 text-violet-200 ring-1 ring-inset ring-violet-500/25',
                    href: '/hatch/learn/history',
                    cta: 'History',
                  },
                  {
                    name: 'Avg call score',
                    value: String(g?.average_score ?? 0),
                    change: g?.best_score ? `Best ${g.best_score}` : 'Scored practice',
                    deltaClass: 'text-[color:var(--t2)]',
                    Icon: Target,
                    iconShell: 'bg-white/[0.06] text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]',
                    href: '/hatch/learn/analytics',
                    cta: 'Analytics',
                  },
                  {
                    name: 'Badges',
                    value: `${unlockedCount}/${achievements.length || 0}`,
                    change:
                      achievements.length > 0
                        ? `${Math.round((unlockedCount / achievements.length) * 100)}% unlocked`
                        : 'Earn your first',
                    deltaClass: 'text-[color:var(--t2)]',
                    Icon: Award,
                    iconShell: 'bg-orange-500/10 text-orange-200 ring-1 ring-inset ring-orange-400/25',
                    href: '#achievements',
                    cta: 'View badges',
                  },
                ].map((item) => {
                  const Icon = item.Icon;
                  return (
                    <article key={item.name} className={KPI_TILE}>
                      <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <dt className="min-w-0 flex-1 text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
                            {item.name}
                          </dt>
                          <div
                            className={cn(
                              'flex size-9 shrink-0 items-center justify-center rounded-xl',
                              item.iconShell,
                            )}
                            aria-hidden
                          >
                            <Icon className="size-[18px]" strokeWidth={2} />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                            {item.value}
                          </dd>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
                              item.deltaClass,
                            )}
                          >
                            {item.change}
                          </span>
                        </div>
                      </div>
                      <div className="border-t border-[color:color-mix(in_oklab,white_10%,transparent)]">
                        <Link
                          href={item.href}
                          className="flex items-center justify-end px-5 py-3 text-[13px] font-medium text-[color:var(--blue)] transition-colors duration-200 hover:bg-white/[0.04]"
                        >
                          {item.cta} →
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </dl>
            </section>

            {/* ── Activity heatmap ───────────────────────────────────── */}
            <section aria-label="Practice calendar" className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
                  <TrendingUp className="size-[18px]" aria-hidden />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Practice calendar</h2>
                  <p className="mt-1 text-[12px] text-[color:var(--t2)]">
                    {activity
                      ? `${activity.total_active_days} active days · Longest streak ${activity.max_streak} days`
                      : 'Daily logins and training over the past year'}
                  </p>
                </div>
              </div>
              {activity ? (
                <ActivityHeatmap
                  activities={activity.activities}
                  startDate={activity.start_date}
                  endDate={activity.end_date}
                />
              ) : (
                <div className="py-10 text-center">
                  <BarChart3 className="mx-auto mb-3 h-8 w-8 text-[color:var(--t3)]" aria-hidden />
                  <p className="text-[13px] text-[color:var(--t2)]">
                    {activityLoading
                      ? 'Loading activity…'
                      : 'No activity yet. Complete a practice call to start your calendar.'}
                  </p>
                  {!activityLoading ? (
                    <Link href="/training" className={cn(NAV_LINK, 'mt-4 inline-flex')}>
                      <Phone className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                      Practice hub
                      <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
                    </Link>
                  ) : null}
                </div>
              )}
            </section>

            {/* ── Achievements ───────────────────────────────────────── */}
            <section id="achievements" aria-label="Achievements" className="pb-4">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                    Achievements
                  </p>
                  <h2 className="mt-1 text-[15px] font-semibold text-[color:var(--t1)]">Badges & milestones</h2>
                  <p className="mt-1 text-[12px] text-[color:var(--t2)]">
                    {unlockedCount} of {achievements.length} unlocked
                  </p>
                </div>
                <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--line2)]">
                  {unlockedCount}/{achievements.length}
                </span>
              </div>

              {achievements.length === 0 ? (
                <div className={cn(SURFACE, 'p-10 text-center')}>
                  <Award className="mx-auto mb-3 h-8 w-8 text-[color:var(--t3)]" aria-hidden />
                  <p className="text-[13px] text-[color:var(--t2)]">
                    No badges yet — finish practice sessions to earn your first milestone.
                  </p>
                </div>
              ) : (
                ['streak', 'training', 'performance', 'general'].map((category) => {
                  const list = achievements.filter((a) => a.category === category);
                  if (!list.length) return null;

                  const LABELS: Record<string, string> = {
                    streak: 'Streak',
                    training: 'Training',
                    performance: 'Performance',
                    general: 'General',
                  };

                  return (
                    <div key={category} className="mb-6 last:mb-0">
                      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                        {LABELS[category] ?? category}
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {list.map((achievement) => (
                          <article
                            key={achievement.code}
                            className={cn(
                              SURFACE,
                              'p-4 transition-[border-color,opacity] duration-200',
                              achievement.unlocked ? '' : 'opacity-55',
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className={cn(
                                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                                  achievement.unlocked
                                    ? 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20'
                                    : 'bg-white/[0.06] text-[color:var(--t3)] ring-1 ring-inset ring-[color:var(--line2)]',
                                )}
                              >
                                {achievement.unlocked ? (
                                  <Award className="size-[18px]" aria-hidden />
                                ) : (
                                  <Lock className="size-[18px]" aria-hidden />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-[13px] font-semibold leading-snug text-[color:var(--t1)]">
                                    {achievement.title}
                                  </p>
                                  {achievement.unlocked ? (
                                    <CheckCircle
                                      className="h-3.5 w-3.5 shrink-0 text-[color:var(--g)]"
                                      aria-hidden
                                    />
                                  ) : null}
                                </div>
                                <p className="mt-0.5 text-[11px] leading-relaxed text-[color:var(--t2)]">
                                  {achievement.description}
                                </p>
                                {achievement.max_progress > 0 ? (
                                  <div className="mt-2.5">
                                    <div className="mb-1 flex justify-between text-[10px] tabular-nums text-[color:var(--t3)]">
                                      <span>Progress</span>
                                      <span>
                                        {achievement.progress} / {achievement.max_progress}
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s4)]">
                                      <div
                                        className={cn(
                                          'h-full rounded-full',
                                          achievement.unlocked
                                            ? 'bg-[color:var(--blue)]'
                                            : 'bg-[color:var(--t3)]',
                                        )}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            (achievement.progress / achievement.max_progress) * 100,
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ) : null}
                                {achievement.xp_reward > 0 ? (
                                  <p
                                    className={cn(
                                      'mt-2 text-[10px] font-medium',
                                      achievement.unlocked
                                        ? 'text-[color:var(--blue)]'
                                        : 'text-[color:var(--t3)]',
                                    )}
                                  >
                                    +{achievement.xp_reward} XP
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        </HatchLearnDashboardShell>
      </AppShell>
    </ProtectedRoute>
  );
}
