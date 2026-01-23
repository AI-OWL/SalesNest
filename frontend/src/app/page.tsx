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

// Helper interface for fetching leads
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
  
  // ✅ USE GAMIFICATION STORE - Instant data from cache!
  const { summary } = useGamificationStore();

  const [recentSessions, setRecentSessions] = useState<Session[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);

  // Separate loading states for progressive loading
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingAchievements, setLoadingAchievements] = useState(true);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  // Generate challenges when summary data is available
  useEffect(() => {
    if (summary) {
      const generatedChallenges = generateChallenges(summary);
      setChallenges(generatedChallenges);
    }
  }, [summary]);

  // Load secondary data (sessions & achievements) once user is available
  useEffect(() => {
    if (!user) return;
    loadSecondaryData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Load SECONDARY data in background (sessions, achievements)
  const loadSecondaryData = async () => {
    try {
      const token = await getToken();
      if (!token) return;

      console.log('📊 Loading secondary data in background...');

      // 1. Fetch Sessions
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

        // 2. Extract Lead IDs to fetch names
        const leadIds = [...new Set(limitedSessions
          .filter((s: any) => s.lead_id)
          .map((s: any) => s.lead_id))];

        // 3. Fetch Lead Details (if any exist)
        const leadsMap = new Map<string, Lead>();
        if (leadIds.length > 0) {
          try {
            await Promise.all(
              leadIds.map(async (id) => {
                const res = await fetch(`${apiUrl}/api/intelligence/leads/${id}`, {
                  headers: { Authorization: `Bearer ${token}` }
                });
                if (res.ok) {
                  const lead = await res.json();
                  leadsMap.set(id as string, lead);
                }
              })
            );
          } catch (err) {
            console.error('Error fetching lead details:', err);
          }
        }

        // 4. Transform data merging session + lead info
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

      // Load achievements (lowest priority)
      if (!user?.id) {
        setLoadingAchievements(false);
        return;
      }

      Promise.all([
        fetch(`${apiUrl}/api/gamification/achievements`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${apiUrl}/api/gamification/user/${user.id}/achievements`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ])
        .then(async ([allRes, userRes]) => {
          if (allRes.ok && userRes.ok) {
            const allAchievements = await allRes.json();
            const userAchievements = await userRes.json();

            const earnedIds = new Set(userAchievements.map((ua: any) => ua.achievement_id));
            const achievementsWithStatus = allAchievements.map((ach: any) => ({
              ...ach,
              earned: earnedIds.has(ach.id),
            }));

            setAchievements(achievementsWithStatus);
          }
        })
        .catch((err) => console.error('Error loading achievements:', err))
        .finally(() => setLoadingAchievements(false));

      console.log('✅ Secondary data loading complete');
    } catch (err) {
      console.error('Error loading secondary data:', err);
      setLoadingSessions(false);
      setLoadingAchievements(false);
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

  const earnedAchievements = achievements.filter((a) => a.earned).slice(0, 5);
  const displayAchievements = earnedAchievements.length > 0 ? earnedAchievements : achievements.slice(0, 5);

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-white p-6 space-y-6 min-h-screen overflow-auto">
          {/* WELCOME HEADER */}
          <div className="relative mb-20">
            <div className="bg-white rounded-2xl border-2 shadow-sm p-8 pb-12" style={{ borderColor: '#9358ED' }}>
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h1 className="text-4xl font-bold mb-2 uppercase" style={{ color: '#9358ED' }}>
                    WELCOME, {displayName}!
                  </h1>
                  <p className="text-gray-600 text-lg font-medium">Every conversation makes you better!</p>
                </div>

                <div className="flex gap-3">
                  {/* Day Streak Badge */}
                  <div className="bg-orange-400 text-white px-5 py-2 rounded-full font-bold flex items-center gap-2 shadow-sm">
                    <span className="text-xs uppercase">Day Streak</span>
                    <Flame className="w-5 h-5 fill-white" strokeWidth={0} />
                    <span>{streak} days</span>
                  </div>
                  
                  {/* Total XP Badge */}
                  <div className="bg-white border-2 border-[#E9D5FF] px-4 py-2 rounded-full font-bold text-[#9358ED] shadow-sm">
                    <span className="text-xs uppercase mr-2">XP</span>
                    <span>{totalXP.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="rounded-full px-10 py-2 border-2 border-[#E9D5FF] flex flex-col items-center min-w-[140px]">
                  <p className="text-[11px] font-bold text-[#9358ED] uppercase mb-0">Total Practice Sessions</p>
                  <p className="text-2xl font-extrabold text-[#542E91]">{totalSessions}</p>
                </div>
                <div className="rounded-full px-10 py-2 border-2 border-[#E9D5FF] flex flex-col items-center min-w-[140px]">
                  <p className="text-[11px] font-bold text-[#9358ED] uppercase mb-0">Avg Score</p>
                  <p className="text-2xl font-extrabold text-[#542E91]">{avgScore}/100</p>
                </div>
                <div className="rounded-full px-10 py-2 border-2 border-[#E9D5FF] flex flex-col items-center min-w-[140px]">
                  <p className="text-[11px] font-bold text-[#9358ED] uppercase mb-0">Rank</p>
                  <p className="text-2xl font-extrabold text-[#542E91]">#{rank}</p>
                </div>
              </div>
            </div>

            <div
              className="absolute left-0 right-0 h-12 flex items-center justify-between px-8 rounded-b-xl"
              style={{
                bottom: '-20px',
                margin: '0 2px',
                background: 'linear-gradient(90deg, #F3E8FF 0%, #FFFFFF 100%)',
                borderTop: '1px solid #F3E8FF',
              }}
            >
              <span className="text-lg font-extrabold text-gray-900">LEVEL {level}</span>
              <div className="flex items-center gap-2">
                <div className="w-48 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#9358ED] to-[#542E91] transition-all duration-500"
                    style={{ width: `${(currentXP / xpToNextLevel) * 100}%` }}
                  ></div>
                </div>
                <span className="text-lg font-extrabold text-gray-900">
                  {currentXP}/{xpToNextLevel} XP
                </span>
              </div>
            </div>
          </div>

          {/* ACTION BUTTONS */}
          <div className="flex justify-center gap-8 mt-8 mb-8">
            <button
              onClick={() => router.push('/ai-practice')}
              className="group relative rounded-full text-white transition-all hover:scale-[1.02] hover:shadow-lg"
              style={{
                width: '400px',
                height: '80px',
                background: 'linear-gradient(180deg, #9358ED 0%, #542E91 100%)',
                boxShadow: '0 4px 0 #3B1E6B',
              }}
            >
              <div className="flex items-center justify-between px-8 h-full">
                <div className="text-left">
                  <h3 className="text-2xl font-bold leading-none">AI PRACTICE</h3>
                  <p className="text-white/80 text-xs mt-1 font-medium">Research & train on customers</p>
                </div>
                <ChevronRight className="w-8 h-8 text-white" />
              </div>
            </button>

            <button
              onClick={() => router.push('/leads')}
              className="group relative rounded-full bg-white transition-all hover:scale-[1.02] hover:shadow-lg"
              style={{
                width: '400px',
                height: '80px',
                border: '3px solid #542E91',
                boxShadow: '0 4px 0 #542E91',
              }}
            >
              <div className="flex items-center justify-between px-8 h-full">
                <div className="text-left">
                  <h3 className="text-2xl font-bold leading-none text-gray-900">TRAIN ON A LEAD</h3>
                  <p className="text-gray-500 text-xs mt-1 font-medium">Practice with leads</p>
                </div>
                <ChevronRight className="w-8 h-8 text-gray-900" />
              </div>
            </button>
          </div>

          {/* BOTTOM CONTAINER */}
          <div className="rounded-[30px] p-8 space-y-8" style={{ background: '#F9F5FF' }}>
            {/* Achievements Header */}
            <div className="bg-white rounded-2xl px-8 py-6 shadow-sm flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-800 uppercase tracking-wide">ACHIEVEMENTS & BADGES</h2>
              <div className="flex gap-4">
                {loadingAchievements ? (
                  <>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={`skeleton-${i}`} className="w-12 h-12 rounded-full bg-gray-200 animate-pulse"></div>
                    ))}
                  </>
                ) : (
                  displayAchievements.map((achievement) => {
                    const IconComponent = getAchievementIcon(achievement.icon);
                    return (
                      <div
                        key={achievement.id}
                        className={`w-12 h-12 rounded-full flex items-center justify-center border-2 border-white shadow-md ${
                          achievement.earned ? 'bg-[#F59E0B]' : 'bg-gray-300'
                        }`}
                        title={achievement.name}
                      >
                        <IconComponent className="w-6 h-6 text-white" />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Three Column Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* RECENT SESSIONS */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-purple-100 flex flex-col h-full">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-gray-800 uppercase">RECENT SESSIONS</h3>
                  <span
                    className="text-xs text-purple-600 font-bold cursor-pointer hover:underline"
                    onClick={() => router.push('/history')}
                  >
                    View All
                  </span>
                </div>

                <div className="space-y-4 flex-1">
                  {loadingSessions ? (
                    <>
                      {[1, 2, 3].map((i) => (
                        <div key={`session-skeleton-${i}`} className="bg-gray-100 rounded-xl p-3 h-20 animate-pulse"></div>
                      ))}
                    </>
                  ) : recentSessions.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                      <p className="mb-2">No sessions yet</p>
                      <p className="text-sm">Start your first training session!</p>
                    </div>
                  ) : (
                    recentSessions.map((session, idx) => (
                      <div
                        key={session.id}
                        className="bg-[#F6F0FF] rounded-xl p-3 flex items-center gap-3 relative overflow-hidden group hover:bg-[#F3E8FF] transition-colors cursor-pointer"
                        onClick={() => router.push(`/training/${session.id}/results`)}
                      >
                        <div className="w-10 h-10 rounded-full bg-[#9358ED] flex items-center justify-center text-white font-bold flex-shrink-0">
                          {session.name.charAt(0)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-sm text-gray-900 truncate">
                            {session.name} - {session.company}
                          </h4>
                          <p className="text-[10px] text-gray-500 font-medium">
                            Lead Training • Score: {session.score}%
                          </p>
                          <p className="text-[10px] text-orange-500 font-bold mt-0.5">+ {session.xpEarned} XP EARNED</p>
                        </div>
                        {idx === 0 && <span className="absolute right-2 top-2 w-2 h-2 rounded-full bg-orange-400"></span>}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* DAILY CHALLENGES */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-purple-100 flex flex-col h-full">
                <h3 className="font-bold text-gray-800 uppercase mb-6">DAILY CHALLENGES</h3>
                <div className="space-y-6 flex-1">
                  {challenges.map((challenge, idx) => (
                    <div key={`challenge-${idx}`} className="border-b border-gray-100 last:border-0 pb-4 last:pb-0">
                      <div className="flex justify-between items-center mb-2">
                        <span className="font-bold text-sm text-gray-800">{challenge.title}</span>
                        <span className="text-xs font-bold text-gray-400">
                          {challenge.progress}/{challenge.total}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-gray-200 rounded-full mb-1">
                        <div
                          className="h-full bg-[#9358ED] rounded-full transition-all duration-500"
                          style={{ width: `${(challenge.progress / challenge.total) * 100}%` }}
                        ></div>
                      </div>
                      <p className={`text-xs font-bold ${challenge.completed ? 'text-green-500' : 'text-orange-500'}`}>
                        {challenge.reward}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* AI INSIGHTS */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-purple-100 flex flex-col h-full">
                <h3 className="font-bold text-gray-800 uppercase mb-6">AI INSIGHTS</h3>
                <div className="bg-[#F6F0FF] rounded-2xl p-4 flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#9358ED] flex items-center justify-center flex-shrink-0 mt-1">
                    <Target className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-gray-900 mb-1">Focus Area</h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      {avgScore >= 80 ? (
                        <>
                          You're performing excellently with an average score of{' '}
                          <span className="text-[#9358ED] font-bold">{avgScore}%</span>. Keep up the great work!
                        </>
                      ) : avgScore >= 70 ? (
                        <>
                          Your scores are improving! Current average:{' '}
                          <span className="text-[#9358ED] font-bold">{avgScore}%</span>. Focus on objection handling to
                          reach 80%.
                        </>
                      ) : (
                        <>
                          Keep practicing! Your current average is <span className="text-[#9358ED] font-bold">{avgScore}%</span>.
                          Complete more sessions to improve your skills.
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}