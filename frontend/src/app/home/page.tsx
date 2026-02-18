'use client';

import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Flame, Trophy, Target, Zap, Award, ChevronRight, Play, Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';

interface Session {
  id: string | number;
  name: string;
  company: string;
  sessionType: string;
  score: number;
  xpEarned: number;
}

interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  tier: string;
  earned: boolean;
  earned_at?: string;
}

interface Challenge {
  title: string;
  progress: number;
  total: number;
  reward: string;
  completed: boolean;
}

interface Lead {
  id: string;
  full_name: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function Home() {
  const router = useRouter();
  const { user, getToken } = useAuthStore();

  const { summary, achievements: gamAchievements, loading: gamLoading } = useGamificationStore();

  const [recentSessions, setRecentSessions] = useState<Session[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);

  const [loadingSessions, setLoadingSessions] = useState(true);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  useEffect(() => {
    if (summary) {
      const generatedChallenges = generateChallenges(summary);
      setChallenges(generatedChallenges);
    }
  }, [summary]);

  useEffect(() => {
    if (!user) return;
    loadSecondaryData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const loadSecondaryData = async () => {
    try {
      const token = await getToken();
      if (!token) return;

      const sessionsResponse = await fetch(`${apiUrl}/api/training/sessions?limit=3`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (sessionsResponse.ok) {
        const data = await sessionsResponse.json();
        const sessionsArray = Array.isArray(data) ? data : data.sessions || [];
        const limitedSessions = sessionsArray.slice(0, 3);

        const leadIds = [...new Set(limitedSessions
          .filter((s: any) => s.lead_id)
          .map((s: any) => s.lead_id))];

        const leadsMap = new Map<string, Lead>();
        if (leadIds.length > 0) {
          try {
            const batchResponse = await fetch(
              `${apiUrl}/api/intelligence/leads/batch?ids=${leadIds.join(',')}`,
              { headers: { Authorization: `Bearer ${token}` } }
            );
            if (batchResponse.ok) {
              const batchData = await batchResponse.json();
              Object.entries(batchData.leads || {}).forEach(([id, lead]: [string, any]) => {
                leadsMap.set(id, lead);
              });
            }
          } catch (err) {
            console.error('Error fetching lead details:', err);
          }
        }

        const transformed = limitedSessions.map((session: any) => {
          const lead = session.lead_id ? leadsMap.get(session.lead_id) : null;

          let displayName = 'Unknown Lead';
          let displayCompany = 'Company';

          if (lead) {
            displayName = lead.full_name ||
              (lead.first_name ? `${lead.first_name} ${lead.last_name || ''}` : 'Unknown Lead');
            displayCompany = lead.company_name || 'Company';
          } else if (!session.lead_id) {
            displayName = "AI Persona";
            displayCompany = "Training";
          }

          return {
            id: session.session_id || session.id,
            name: displayName,
            company: displayCompany,
            sessionType: 'Lead Training',
            score: Math.round(session.overall_score || 0),
            xpEarned: calculateXPEarned(session.overall_score || 0),
          };
        });

        setRecentSessions(transformed);
      }
      setLoadingSessions(false);
    } catch (err) {
      console.error('Error loading secondary data:', err);
      setLoadingSessions(false);
    }
  };

  const calculateXPEarned = (score: number): number => {
    if (score >= 90) return 500;
    if (score >= 80) return 400;
    if (score >= 70) return 300;
    if (score >= 60) return 200;
    return 100;
  };

  const generateChallenges = (gamData: any): Challenge[] => {
    const challenges: Challenge[] = [];

    challenges.push({
      title: 'Complete 3 Sessions Today',
      progress: Math.min((gamData.total_sessions || 0) % 3, 3),
      total: 3,
      reward: '+500 XP',
      completed: ((gamData.total_sessions || 0) % 3) === 0 && (gamData.total_sessions || 0) > 0,
    });

    challenges.push({
      title: 'Score Above Average',
      progress: (gamData.average_score || 0) >= 80 ? 1 : 0,
      total: 1,
      reward: '+300 XP',
      completed: (gamData.average_score || 0) >= 80,
    });

    return challenges;
  };

  const getAchievementIcon = (iconName: string) => {
    const iconMap: { [key: string]: any } = {
      trophy: Trophy,
      flame: Flame,
      target: Target,
      zap: Zap,
      award: Award,
    };
    return iconMap[iconName?.toLowerCase()] || Award;
  };

  // Build streak week: which of the last 7 days were active
  const getStreakWeek = () => {
    const streak = summary?.streak_current ?? 0;
    const today = new Date().getDay(); // 0=Sun, 1=Mon...
    // Convert to Mon=0 index
    const todayIdx = today === 0 ? 6 : today - 1;

    return DAY_LABELS.map((label, i) => {
      // Mark days up to today based on streak count
      const daysBack = todayIdx - i;
      const isActive = daysBack >= 0 && daysBack < streak;
      const isToday = i === todayIdx;
      return { label, isActive, isToday };
    });
  };

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'User';

  const currentXP = summary?.xp_in_level ?? 0;
  const xpToNextLevel = summary?.xp_to_next ?? 1000;
  const totalXP = summary?.xp_total ?? 0;
  const totalSessions = summary?.total_sessions ?? 0;
  const avgScore = Math.round(summary?.average_score ?? 0);
  const rank = summary?.rank ?? 0;
  const streak = summary?.streak_current ?? 0;

  const achievements: Achievement[] = gamAchievements.map((ach: any) => ({
    id: ach.id || ach.code,
    name: ach.title || ach.name,
    description: ach.description || '',
    icon: ach.icon || 'award',
    tier: ach.tier || 'bronze',
    earned: ach.earned ?? false,
    earned_at: ach.earned_at,
  }));
  const earnedAchievements = achievements.filter((a) => a.earned).slice(0, 5);
  const displayAchievements = earnedAchievements.length > 0 ? earnedAchievements : achievements.slice(0, 5);

  const xpPercent = xpToNextLevel > 0 ? (currentXP / xpToNextLevel) * 100 : 0;
  const streakWeek = getStreakWeek();

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 max-w-6xl mx-auto">

          {/* ══════════ HEADER AREA ══════════ */}
          <div className="mb-8">
            {/* Top row: welcome + badges */}
            <div className="flex items-start justify-between mb-4">
              <div>
                <h1 className="text-3xl font-bold text-foreground tracking-tight">
                  Welcome back, {displayName}
                </h1>
                <p className="text-muted-foreground mt-1">Every conversation makes you better.</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 bg-accent/15 text-accent px-4 py-2 rounded-full text-sm font-bold shadow-card">
                  <Flame className="w-4 h-4" />
                  {streak}
                </div>
                <div className="bg-primary/10 text-primary px-4 py-2 rounded-full text-sm font-bold shadow-card">
                  {totalXP.toLocaleString()} XP
                </div>
              </div>
            </div>

            {/* XP progress bar - compact, inline with header */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-2.5 bg-muted rounded-full overflow-hidden shadow-[inset_0_1px_3px_rgba(0,0,0,0.12)]">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-700 ease-out"
                  style={{ width: `${xpPercent}%` }}
                />
              </div>
              <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">
                {currentXP} / {xpToNextLevel} XP
              </span>
            </div>
          </div>

          {/* ══════════ TWO COLUMN LAYOUT ══════════ */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">

            {/* ════════════ LEFT COLUMN ════════════ */}
            <div className="space-y-6">

              {/* ── START TRAINING (3D button) ── */}
              <button
                onClick={() => router.push('/training')}
                className="w-full bg-primary rounded-2xl p-6 flex items-center justify-between text-left group
                  shadow-btn-3d translate-y-0
                  transition-all duration-100
                  hover:brightness-110
                  active:shadow-btn-3d-active active:translate-y-[3px]"
              >
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-xl bg-white/20 flex items-center justify-center">
                    <Play className="w-7 h-7 text-white fill-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white">Start Training</h2>
                    <p className="text-white/70 text-sm mt-0.5">AI practice or train on real leads</p>
                  </div>
                </div>
                <ChevronRight className="w-6 h-6 text-white/60 group-hover:text-white group-hover:translate-x-1 transition-all" />
              </button>

              {/* ── RECENT SESSIONS ── */}
              <div className="bg-card rounded-2xl border border-border shadow-card p-6">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-sm font-bold text-foreground uppercase tracking-wide">Recent Sessions</h3>
                  <button
                    onClick={() => router.push('/sessions')}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    View All
                  </button>
                </div>

                <div className="space-y-1">
                  {loadingSessions ? (
                    [1, 2, 3].map((i) => (
                      <div key={`skel-${i}`} className="rounded-xl bg-muted h-16 animate-pulse" />
                    ))
                  ) : recentSessions.length === 0 ? (
                    <div className="text-center py-8">
                      <p className="text-sm text-muted-foreground mb-3">No sessions yet</p>
                      <button
                        onClick={() => router.push('/training')}
                        className="text-sm font-bold text-primary hover:underline"
                      >
                        Start your first session
                      </button>
                    </div>
                  ) : (
                    recentSessions.map((session) => (
                      <button
                        key={session.id}
                        onClick={() => router.push(`/training/${session.id}/results`)}
                        className="w-full flex items-center gap-4 rounded-xl p-3 hover:bg-muted/50 transition-colors text-left"
                      >
                        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm flex-shrink-0 border border-primary/20">
                          {session.name.charAt(0)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-foreground truncate">{session.name}</p>
                          <p className="text-xs text-muted-foreground">{session.company}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-sm font-bold text-foreground">{session.score}%</p>
                          <p className="text-xs text-accent font-semibold">+{session.xpEarned} XP</p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* ── AI INSIGHTS ── */}
              <div className="bg-card rounded-2xl border border-border shadow-card p-6">
                <h3 className="text-sm font-bold text-foreground uppercase tracking-wide mb-4">AI Insights</h3>
                <div className="flex gap-3">
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 border border-primary/20">
                    <Target className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-foreground mb-1">Focus Area</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {avgScore >= 80 ? (
                        <>Performing great at <span className="text-primary font-semibold">{avgScore}%</span>. Keep it up!</>
                      ) : avgScore >= 70 ? (
                        <>Improving! At <span className="text-primary font-semibold">{avgScore}%</span>. Focus on objection handling.</>
                      ) : (
                        <>Current average: <span className="text-primary font-semibold">{avgScore}%</span>. Complete more sessions to improve.</>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* ════════════ RIGHT COLUMN (Sidebar) ════════════ */}
            <div className="space-y-6">

              {/* ── STREAK WEEK ── */}
              <div className="bg-card rounded-2xl border border-border shadow-card p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-foreground uppercase tracking-wide">This Week</h3>
                  <span className="text-xs text-muted-foreground font-medium">{streak} day streak</span>
                </div>
                <div className="flex items-center justify-between">
                  {streakWeek.map((day, i) => (
                    <div key={i} className="flex flex-col items-center gap-2">
                      <span className="text-[11px] font-medium text-muted-foreground">{day.label}</span>
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                          day.isActive
                            ? 'bg-accent text-white shadow-[0_2px_8px_rgba(245,158,11,0.3)]'
                            : day.isToday
                              ? 'border-2 border-accent/40 text-accent'
                              : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {day.isActive ? (
                          <Check className="w-4 h-4" strokeWidth={3} />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-30" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* ── QUICK STATS ── */}
              <div className="bg-card rounded-2xl border border-border shadow-card p-5">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div>
                    <p className="text-2xl font-bold text-foreground">{totalSessions}</p>
                    <p className="text-[11px] text-muted-foreground font-medium mt-0.5">Sessions</p>
                  </div>
                  <div className="border-x border-border">
                    <p className="text-2xl font-bold text-foreground">{avgScore}<span className="text-sm text-muted-foreground font-normal">%</span></p>
                    <p className="text-[11px] text-muted-foreground font-medium mt-0.5">Avg Score</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">#{rank}</p>
                    <p className="text-[11px] text-muted-foreground font-medium mt-0.5">Rank</p>
                  </div>
                </div>
              </div>

              {/* ── DAILY CHALLENGES ── */}
              <div className="bg-card rounded-2xl border border-border shadow-card p-6">
                <h3 className="text-sm font-bold text-foreground uppercase tracking-wide mb-5">Daily Challenges</h3>
                <div className="space-y-5">
                  {challenges.map((challenge, idx) => (
                    <div key={`ch-${idx}`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-foreground">{challenge.title}</span>
                        <span className="text-xs text-muted-foreground font-medium">{challenge.progress}/{challenge.total}</span>
                      </div>
                      <div className="w-full h-2.5 bg-muted rounded-full overflow-hidden shadow-[inset_0_1px_3px_rgba(0,0,0,0.12)]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            challenge.completed ? 'bg-success' : 'bg-accent'
                          }`}
                          style={{ width: `${Math.min((challenge.progress / challenge.total) * 100, 100)}%` }}
                        />
                      </div>
                      <p className={`text-xs font-semibold mt-1.5 ${challenge.completed ? 'text-success' : 'text-muted-foreground'}`}>
                        {challenge.reward}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* ── ACHIEVEMENTS (compact) ── */}
              <div className="bg-card rounded-2xl border border-border shadow-card p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-foreground uppercase tracking-wide">Achievements</h3>
                </div>
                <div className="flex items-center justify-between">
                  {gamLoading ? (
                    [1, 2, 3, 4, 5].map((i) => (
                      <div key={`ach-skel-${i}`} className="w-10 h-10 rounded-full bg-muted animate-pulse" />
                    ))
                  ) : (
                    displayAchievements.map((achievement) => {
                      const IconComponent = getAchievementIcon(achievement.icon);
                      return (
                        <div
                          key={achievement.id}
                          className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                            achievement.earned
                              ? 'bg-accent text-white shadow-[0_2px_6px_rgba(245,158,11,0.3)]'
                              : 'bg-muted text-muted-foreground'
                          }`}
                          title={achievement.name}
                        >
                          <IconComponent className="w-4 h-4" />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
