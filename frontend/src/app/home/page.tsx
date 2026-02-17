'use client';

import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Flame, Trophy, Target, Zap, Award, ChevronRight } from 'lucide-react';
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
      reward: 'Reward: +500 XP',
      completed: ((gamData.total_sessions || 0) % 3) === 0 && (gamData.total_sessions || 0) > 0,
    });

    challenges.push({
      title: 'Maintain 7-Day Streak',
      progress: gamData.streak_current || 0,
      total: 7,
      reward: (gamData.streak_current || 0) >= 7 ? '+400 XP EARNED' : 'Reward: +400 XP',
      completed: (gamData.streak_current || 0) >= 7,
    });

    challenges.push({
      title: 'Score Above Average',
      progress: (gamData.average_score || 0) >= 80 ? 1 : 0,
      total: 1,
      reward: 'Reward: +300 XP',
      completed: (gamData.average_score || 0) >= 80,
    });

    const xpProgress = Math.min(gamData.xp_in_level || 0, gamData.xp_to_next || 1000);
    challenges.push({
      title: 'Reach Next Level',
      progress: xpProgress,
      total: gamData.xp_to_next || 1000,
      reward: 'Reward: Legendary Badge',
      completed: (gamData.xp_in_level || 0) >= (gamData.xp_to_next || 1000),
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

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'User';

  const level = summary?.level ?? 1;
  const currentXP = summary?.xp_in_level ?? 0;
  const xpToNextLevel = summary?.xp_to_next ?? 1000;
  const totalXP = summary?.xp_total ?? 0;
  const totalSessions = summary?.total_sessions ?? 0;
  const avgScore = Math.round(summary?.average_score ?? 0);
  const rank = summary?.rank ?? 0;
  const streak = summary?.streak_current ?? 0;

  // Derive achievements from gamification store (already loaded during auth init)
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

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 max-w-5xl mx-auto space-y-10">
          {/* ── HEADER ── */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Welcome back, {displayName}
              </h1>
              <p className="text-muted-foreground mt-1">Every conversation makes you better.</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 bg-warning/10 text-warning px-3 py-1.5 rounded-full text-sm font-semibold">
                <Flame className="w-4 h-4" />
                {streak} day streak
              </div>
              <div className="text-sm font-semibold text-accent bg-accent/10 px-3 py-1.5 rounded-full">
                {totalXP.toLocaleString()} XP
              </div>
            </div>
          </div>

          {/* ── LEVEL PROGRESS ── */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-bold text-foreground">Level {level}</span>
              <span className="text-xs text-muted-foreground font-medium">{currentXP} / {xpToNextLevel} XP</span>
            </div>
            <div className="w-full h-3 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all duration-500"
                style={{ width: `${(currentXP / xpToNextLevel) * 100}%` }}
              />
            </div>
          </div>

          {/* ── STATS ── */}
          <div className="grid grid-cols-3 gap-6">
            <div className="rounded-2xl border border-border p-5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Sessions</p>
              <p className="text-3xl font-bold text-foreground mt-1">{totalSessions}</p>
            </div>
            <div className="rounded-2xl border border-border p-5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Avg Score</p>
              <p className="text-3xl font-bold text-foreground mt-1">{avgScore}<span className="text-lg text-muted-foreground">/100</span></p>
            </div>
            <div className="rounded-2xl border border-border p-5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Rank</p>
              <p className="text-3xl font-bold text-foreground mt-1">#{rank}</p>
            </div>
          </div>

          {/* ── ACTION BUTTONS ── */}
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => router.push('/ai-practice')}
              className="flex items-center justify-between rounded-2xl bg-primary text-white px-6 py-5 transition-all hover:opacity-90 active:scale-[0.98]"
            >
              <div>
                <h3 className="text-lg font-bold">AI Practice</h3>
                <p className="text-white/70 text-sm">Research &amp; train on customers</p>
              </div>
              <ChevronRight className="w-6 h-6" />
            </button>
            <button
              onClick={() => router.push('/leads')}
              className="flex items-center justify-between rounded-2xl border-2 border-secondary text-foreground px-6 py-5 transition-all hover:bg-secondary/5 active:scale-[0.98]"
            >
              <div>
                <h3 className="text-lg font-bold">Train on a Lead</h3>
                <p className="text-muted-foreground text-sm">Practice with real leads</p>
              </div>
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* ── ACHIEVEMENTS ── */}
          <div>
            <h2 className="text-sm font-bold text-muted-foreground uppercase tracking-wide mb-4">Achievements</h2>
            <div className="flex gap-3">
              {gamLoading ? (
                [1, 2, 3, 4, 5].map((i) => (
                  <div key={`skeleton-${i}`} className="w-11 h-11 rounded-full bg-muted animate-pulse" />
                ))
              ) : (
                displayAchievements.map((achievement) => {
                  const IconComponent = getAchievementIcon(achievement.icon);
                  return (
                    <div
                      key={achievement.id}
                      className={`w-11 h-11 rounded-full flex items-center justify-center ${
                        achievement.earned ? 'bg-warning text-white' : 'bg-muted text-muted-foreground'
                      }`}
                      title={achievement.name}
                    >
                      <IconComponent className="w-5 h-5" />
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ── THREE COLUMNS ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Recent Sessions */}
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wide">Recent Sessions</h3>
                <button onClick={() => router.push('/sessions')} className="text-xs text-accent font-semibold hover:underline">
                  View All
                </button>
              </div>
              <div className="space-y-3">
                {loadingSessions ? (
                  [1, 2, 3].map((i) => (
                    <div key={`session-skeleton-${i}`} className="rounded-xl bg-muted h-16 animate-pulse" />
                  ))
                ) : recentSessions.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-6 text-center">No sessions yet. Start practicing!</p>
                ) : (
                  recentSessions.map((session) => (
                    <button
                      key={session.id}
                      onClick={() => router.push(`/training/${session.id}/results`)}
                      className="w-full flex items-center gap-3 rounded-xl p-3 hover:bg-muted transition-colors text-left"
                    >
                      <div className="w-9 h-9 rounded-full bg-accent/10 text-accent flex items-center justify-center font-bold text-sm flex-shrink-0">
                        {session.name.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground truncate">{session.name}</p>
                        <p className="text-xs text-muted-foreground">Score: {session.score}% &middot; +{session.xpEarned} XP</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Daily Challenges */}
            <div>
              <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wide mb-4">Daily Challenges</h3>
              <div className="space-y-4">
                {challenges.map((challenge, idx) => (
                  <div key={`challenge-${idx}`}>
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-sm font-semibold text-foreground">{challenge.title}</span>
                      <span className="text-xs text-muted-foreground">{challenge.progress}/{challenge.total}</span>
                    </div>
                    <div className="w-full h-2 bg-muted rounded-full">
                      <div
                        className="h-full bg-accent rounded-full transition-all duration-500"
                        style={{ width: `${(challenge.progress / challenge.total) * 100}%` }}
                      />
                    </div>
                    <p className={`text-xs font-semibold mt-1 ${challenge.completed ? 'text-success' : 'text-muted-foreground'}`}>
                      {challenge.reward}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* AI Insights */}
            <div>
              <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wide mb-4">AI Insights</h3>
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Target className="w-4 h-4 text-accent" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-foreground mb-1">Focus Area</h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {avgScore >= 80 ? (
                      <>Performing excellently at <span className="text-accent font-semibold">{avgScore}%</span>. Keep it up!</>
                    ) : avgScore >= 70 ? (
                      <>Improving! At <span className="text-accent font-semibold">{avgScore}%</span>. Focus on objection handling to reach 80%.</>
                    ) : (
                      <>Current average: <span className="text-accent font-semibold">{avgScore}%</span>. Complete more sessions to improve.</>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
