'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ActivityHeatmap } from '@/components/profile/ActivityHeatmap';
import {
  getMyGamification,
  getAchievements,
  getLeaderboard,
  getUserActivity,
  type GamificationSummary,
  type AchievementItem,
  type UserActivityResponse,
  type LeaderboardEntry,
} from '@/features/gamification/api';
import {
  Trophy,
  Award,
  Target,
  Flame,
  Edit,
  Zap,
  Star,
  CheckCircle,
  Lock,
  Activity,
  AlertCircle,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';

/* ─── Design tokens (mirror dashboard/workspace) ─────────────────── */
const WORKSPACE_CARD =
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] shadow-sm';

const FLAT_PANEL = cn(
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm',
);

/* ─── Sub-components ─────────────────────────────────────────────── */
function SectionHeader({
  eyebrow,
  title,
  subtitle,
  right,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
          {eyebrow}
        </p>
        <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
          {title}
        </h2>
        {subtitle && (
          <p className="max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
            {subtitle}
          </p>
        )}
      </div>
      {right}
    </div>
  );
}

function Pill({
  icon: Icon,
  label,
  color,
  bg,
  border,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  color: string;
  bg: string;
  border: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
      style={{ background: bg, color, border: `1px solid ${border}` }}
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

/* ─── Page ───────────────────────────────────────────────────────── */
export default function ProfilePage() {
  const { user } = useAuthStore();
  const [summary, setSummary] = useState<GamificationSummary | null>(null);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [activity, setActivity] = useState<UserActivityResponse | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadData = async () => {
      if (!user) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        const [summaryData, achievementsData, activityData, leaderboardData] = await Promise.all([
          getMyGamification().catch((err) => {
            console.error('Failed to load gamification summary:', err);
            return null;
          }),
          getAchievements().catch((err) => {
            console.error('Failed to load achievements:', err);
            return [];
          }),
          getUserActivity(365).catch((err) => {
            console.error('Failed to load activity:', err);
            return null;
          }),
          getLeaderboard(100).catch((err) => {
            console.error('Failed to load leaderboard:', err);
            return [];
          }),
        ]);
        setSummary(summaryData);
        setAchievements(achievementsData || []);
        setActivity(activityData);
        setLeaderboard(leaderboardData || []);
      } catch (err) {
        console.error('Error loading profile data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load profile data');
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, [user]);

  const userInitials =
    user?.email?.split('@')[0].slice(0, 2).toUpperCase() ?? 'SN';
  const userName = user?.email?.split('@')[0] ?? 'User';

  const userRankEntry = leaderboard.find((e) => e.user_id === user?.id);
  const userRank =
    userRankEntry?.rank ??
    (userRankEntry
      ? leaderboard.findIndex((e) => e.user_id === user?.id) + 1
      : null) ??
    summary?.rank ??
    null;

  const xpPct = summary
    ? Math.round((summary.xp_in_level / Math.max(summary.xp_to_next, 1)) * 100)
    : 0;

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  /* ── Error / unauthenticated ── */
  if (!user) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]">
            <div className="px-7 py-8">
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>Please log in to view your profile.</AlertDescription>
              </Alert>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  /* ── Loading skeleton ── */
  if (isLoading) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
            <div className="flex min-h-0 flex-1 flex-col gap-[14px] overflow-y-auto px-7 pb-10 pt-7">
              {/* header skeleton */}
              <div className="flex items-center gap-5">
                <Skeleton className="h-[72px] w-[72px] shrink-0 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-3 w-24 rounded" />
                  <Skeleton className="h-7 w-48 rounded" />
                  <Skeleton className="h-4 w-64 rounded" />
                  <div className="flex gap-2">
                    <Skeleton className="h-5 w-20 rounded-full" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                </div>
              </div>
              {/* stats skeleton */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[...Array(4)].map((_, i) => (
                  <Skeleton key={i} className="h-24 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-52 rounded-2xl" />
              <Skeleton className="h-64 rounded-2xl" />
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  /* ── Hard error ── */
  if (error && !summary && achievements.length === 0) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]">
            <div className="px-7 py-8">
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  /* ── Main render ── */
  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
          <div className="flex min-h-0 flex-1 flex-col gap-[22px] overflow-y-auto px-7 pb-12 pt-0">

            {/* ─── Page header ─────────────────────────────────────── */}
            <header className="flex w-full min-w-0 shrink-0 items-start justify-between gap-6 pt-7">
              <div className="flex min-w-0 items-center gap-5">
                {/* Avatar with level badge */}
                <div className="relative shrink-0">
                  <Avatar
                    className="h-[72px] w-[72px] ring-2 ring-offset-2"
                    style={
                      {
                        '--tw-ring-color': 'var(--blue)',
                        '--tw-ring-offset-color': 'var(--bg)',
                      } as React.CSSProperties
                    }
                  >
                    <AvatarImage src="" />
                    <AvatarFallback
                      className="text-xl font-bold text-white"
                      style={{
                        background: 'linear-gradient(135deg, var(--blue) 0%, var(--pu) 100%)',
                      }}
                    >
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                  <div
                    className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white shadow-md"
                    style={{ background: 'var(--blue)' }}
                  >
                    {summary?.level ?? 1}
                  </div>
                </div>

                {/* Name + meta */}
                <div className="min-w-0">
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                    Sales Rep
                  </p>
                  <h1 className="mb-1 text-[26px] font-bold leading-[1.05] tracking-[-0.035em] text-[color:var(--t1)] capitalize">
                    {userName}
                  </h1>
                  <p className="mb-2 text-[13px] leading-snug text-[color:var(--t2)]">{user.email}</p>

                  {/* Status pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    {userRank && userRank > 0 && (
                      <Pill
                        icon={Trophy}
                        label={`Rank #${userRank}`}
                        color="var(--a)"
                        bg="rgba(255,159,10,0.12)"
                        border="rgba(255,159,10,0.22)"
                      />
                    )}
                    {summary && (
                      <Pill
                        icon={Zap}
                        label={`${summary.xp_total.toLocaleString()} XP`}
                        color="var(--blue)"
                        bg="var(--bt)"
                        border="var(--bb)"
                      />
                    )}
                    {summary?.streak_current ? (
                      <Pill
                        icon={Flame}
                        label={`${summary.streak_current}d streak`}
                        color="var(--r)"
                        bg="rgba(255,69,58,0.1)"
                        border="rgba(255,69,58,0.2)"
                      />
                    ) : null}
                    {unlockedCount > 0 && (
                      <Pill
                        icon={Award}
                        label={`${unlockedCount} badges`}
                        color="var(--pu)"
                        bg="rgba(167,139,250,0.1)"
                        border="rgba(167,139,250,0.2)"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Edit profile button */}
              <button
                type="button"
                className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-[12px] font-medium transition-colors duration-150 hover:border-[color:var(--bb)] hover:text-[color:var(--blue)]"
                style={{
                  background: 'var(--s2)',
                  border: '1px solid var(--line2)',
                  color: 'var(--t1)',
                }}
              >
                <Edit className="h-3.5 w-3.5" />
                Edit Profile
              </button>
            </header>

            {/* ─── Divider ─────────────────────────────────────────── */}
            <div className="h-px w-full shrink-0" style={{ background: 'var(--line)' }} />

            {/* ─── Stat cards ──────────────────────────────────────── */}
            <section aria-label="Performance stats">
              <SectionHeader eyebrow="Overview" title="Your Stats" />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    {
                      label: 'Total XP',
                      value: summary?.xp_total?.toLocaleString() ?? '0',
                      icon: Zap,
                      color: 'var(--blue)',
                      bg: 'var(--bt)',
                      ring: 'var(--bb)',
                    },
                    {
                      label: 'Sessions',
                      value: summary?.total_sessions?.toLocaleString() ?? '0',
                      icon: Activity,
                      color: 'var(--g)',
                      bg: 'var(--gt)',
                      ring: 'var(--gb)',
                    },
                    {
                      label: 'Avg Score',
                      value: String(summary?.average_score ?? 0),
                      icon: Target,
                      color: 'var(--pu)',
                      bg: 'rgba(167,139,250,0.09)',
                      ring: 'rgba(167,139,250,0.2)',
                    },
                    {
                      label: 'Best Score',
                      value: String(summary?.best_score ?? 0),
                      icon: Star,
                      color: 'var(--a)',
                      bg: 'var(--at)',
                      ring: 'var(--ab)',
                    },
                  ] as {
                    label: string;
                    value: string;
                    icon: React.ComponentType<{ className?: string }>;
                    color: string;
                    bg: string;
                    ring: string;
                  }[]
                ).map(({ label, value, icon: Icon, color, bg, ring }) => (
                  <div key={label} className={cn(WORKSPACE_CARD, 'p-5')}>
                    <div
                      className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-lg"
                      style={{ background: bg, border: `1px solid ${ring}`, color }}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div
                      className="text-[22px] font-bold leading-none tracking-[-0.03em]"
                      style={{ color }}
                    >
                      {value}
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-[color:var(--t2)]">{label}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* ─── XP Progress ─────────────────────────────────────── */}
            {summary && (
              <section aria-label="XP Progress">
                <SectionHeader
                  eyebrow="Progression"
                  title="XP & Level Progress"
                  subtitle={`Level ${summary.level} · ${summary.xp_in_level.toLocaleString()} / ${summary.xp_to_next.toLocaleString()} XP to next level`}
                />
                <div className={cn(FLAT_PANEL, 'p-5')}>
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-bold text-white"
                        style={{ background: 'var(--blue)' }}
                      >
                        {summary.level}
                      </div>
                      <span className="text-[13px] font-semibold text-[color:var(--t1)]">
                        Level {summary.level}
                      </span>
                    </div>
                    <span className="text-[12px] font-medium tabular-nums text-[color:var(--t2)]">
                      {xpPct}% to next
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ background: 'var(--s4)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${xpPct}%`,
                        background: 'linear-gradient(90deg, var(--blue) 0%, var(--pu) 100%)',
                      }}
                    />
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] tabular-nums text-[color:var(--t3)]">
                    <span>{summary.xp_in_level.toLocaleString()} XP</span>
                    <span>{summary.xp_to_next.toLocaleString()} XP</span>
                  </div>
                </div>
              </section>
            )}

            {/* ─── Activity heatmap ────────────────────────────────── */}
            <section aria-label="Activity heatmap">
              <SectionHeader
                eyebrow="Consistency"
                title="Activity Heatmap"
                subtitle={
                  activity
                    ? `${activity.total_active_days} active days in the past year · Max streak: ${activity.max_streak} days`
                    : 'Daily training and login activity over the past year'
                }
              />
              <div className={cn(FLAT_PANEL, 'overflow-x-auto p-5')}>
                {activity ? (
                  <ActivityHeatmap
                    activities={activity.activities}
                    startDate={activity.start_date}
                    endDate={activity.end_date}
                  />
                ) : (
                  <div className="py-10 text-center text-[13px] text-[color:var(--t2)]">
                    {isLoading
                      ? 'Loading activity data…'
                      : 'No activity yet. Start training to see your heatmap!'}
                  </div>
                )}
              </div>
            </section>

            {/* ─── Achievements ────────────────────────────────────── */}
            <section aria-label="Achievements" className="pb-2">
              <SectionHeader
                eyebrow="Achievements"
                title="All Badges & Milestones"
                subtitle={`${unlockedCount} of ${achievements.length} unlocked — keep training to earn more`}
                right={
                  <span
                    className="mt-1 shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
                    style={{
                      background: 'var(--bt)',
                      color: 'var(--blue)',
                      border: '1px solid var(--bb)',
                    }}
                  >
                    {unlockedCount} / {achievements.length}
                  </span>
                }
              />

              {achievements.length === 0 ? (
                <div className={cn(FLAT_PANEL, 'p-10 text-center')}>
                  <Award className="mx-auto mb-3 h-8 w-8 text-[color:var(--t3)]" />
                  <p className="text-[13px] text-[color:var(--t2)]">
                    No achievements yet — keep training to earn your first badge!
                  </p>
                </div>
              ) : (
                ['streak', 'training', 'performance', 'general'].map((category) => {
                  const list = achievements.filter((a) => a.category === category);
                  if (!list.length) return null;

                  const LABELS: Record<string, string> = {
                    streak: 'Streak Badges',
                    training: 'Training Badges',
                    performance: 'Performance Badges',
                    general: 'General Achievements',
                  };

                  return (
                    <div key={category} className="mb-6 last:mb-0">
                      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
                        {LABELS[category] ?? category}
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {list.map((achievement) => (
                          <div
                            key={achievement.code}
                            className={cn(
                              WORKSPACE_CARD,
                              'relative overflow-hidden p-4 transition-all duration-200',
                              achievement.unlocked
                                ? 'hover:border-[color:var(--bb)]'
                                : 'opacity-50',
                            )}
                          >
                            {achievement.unlocked && (
                              <div
                                className="pointer-events-none absolute inset-0"
                                style={{
                                  background:
                                    'radial-gradient(ellipse 80% 60% at 0% 0%, rgba(79,142,247,0.07), transparent 60%)',
                                }}
                              />
                            )}
                            <div className="relative flex items-start gap-3">
                              {/* Icon well */}
                              <div
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                                style={{
                                  background: achievement.unlocked ? 'var(--bt)' : 'var(--s4)',
                                  border: `1px solid ${achievement.unlocked ? 'var(--bb)' : 'var(--line)'}`,
                                  color: achievement.unlocked ? 'var(--blue)' : 'var(--t3)',
                                }}
                              >
                                {achievement.unlocked ? (
                                  <Award className="h-4 w-4" />
                                ) : (
                                  <Lock className="h-4 w-4" />
                                )}
                              </div>

                              {/* Content */}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                                    {achievement.title}
                                  </p>
                                  {achievement.unlocked && (
                                    <CheckCircle
                                      className="h-3.5 w-3.5 shrink-0"
                                      style={{ color: 'var(--g)' }}
                                    />
                                  )}
                                </div>
                                <p className="mt-0.5 text-[11px] leading-relaxed text-[color:var(--t2)]">
                                  {achievement.description}
                                </p>

                                {/* Progress */}
                                {achievement.max_progress > 0 && (
                                  <div className="mt-2.5">
                                    <div className="mb-1 flex justify-between text-[10px] tabular-nums text-[color:var(--t3)]">
                                      <span>Progress</span>
                                      <span>
                                        {achievement.progress} / {achievement.max_progress}
                                      </span>
                                    </div>
                                    <div
                                      className="h-1.5 w-full overflow-hidden rounded-full"
                                      style={{ background: 'var(--s4)' }}
                                    >
                                      <div
                                        className="h-full rounded-full"
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            (achievement.progress / achievement.max_progress) * 100,
                                          )}%`,
                                          background: achievement.unlocked
                                            ? 'linear-gradient(90deg, var(--blue) 0%, var(--g) 100%)'
                                            : 'var(--t3)',
                                        }}
                                      />
                                    </div>
                                  </div>
                                )}

                                {achievement.xp_reward > 0 && (
                                  <p
                                    className="mt-2 text-[10px] font-medium"
                                    style={{
                                      color: achievement.unlocked ? 'var(--blue)' : 'var(--t3)',
                                    }}
                                  >
                                    +{achievement.xp_reward} XP
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
