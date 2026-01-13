'use client';

import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Flame, Trophy, Target, Zap, Award, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useGamificationStore } from '@/store/gamificationStore';
import { useAuthStore } from '@/store/authStore';

interface Session {
  id: string | number;
  name: string;
  company: string;
  sessionType: string;
  score: number;
  xpEarned: number;
}

interface Challenge {
  title: string;
  progress: number;
  total: number;
  reward: string;
}

interface Insight {
  area: string;
  message: string;
}

export default function Home() {
  const router = useRouter();
  const { user, getToken } = useAuthStore();
  const { summary, initialized, initialize } = useGamificationStore();
  
  const [recentSessions, setRecentSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user && !initialized) {
      initialize();
    }
  }, [user, initialized, initialize]);

  // Fetch recent sessions
  useEffect(() => {
    const fetchRecentSessions = async () => {
      try {
        setLoading(true);
        const token = await getToken();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        
        const response = await fetch(`${apiUrl}/api/training/sessions?limit=3`, {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch sessions');
        }

        const data = await response.json();
        const sessionsArray = Array.isArray(data) ? data : data.sessions || [];
        
        const transformed = sessionsArray.slice(0, 3).map((session: any) => ({
          id: session.session_id || session.id,
          name: session.lead_name || 'Sarah Johnson',
          company: session.company || 'TechCorp',
          sessionType: 'Lead Training',
          score: Math.round(session.overall_score || 0),
          xpEarned: 400,
        }));
        
        setRecentSessions(transformed.length > 0 ? transformed : mockSessions);
      } catch (err) {
        console.error('Error fetching recent sessions:', err);
        setRecentSessions(mockSessions);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchRecentSessions();
    }
  }, [user, getToken]);

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'Catherine';

  // Mock data
  const mockSessions: Session[] = [
    { id: '1', name: 'Sarah Johnson', company: 'TechCorp', sessionType: 'Lead Training', score: 57, xpEarned: 400 },
    { id: '2', name: 'Sarah Johnson', company: 'TechCorp', sessionType: 'Lead Training', score: 32, xpEarned: 400 },
    { id: '3', name: 'Sarah Johnson', company: 'TechCorp', sessionType: 'Lead Training', score: 0, xpEarned: 400 },
  ];

  const challenges: Challenge[] = [
    { title: 'Complete 3 Sessions', progress: 2, total: 3, reward: '+500 XP' },
    { title: 'Handle 5 Objections', progress: 5, total: 5, reward: '+ 400 XP EARNED' },
    { title: 'Handle 5 Objections', progress: 5, total: 5, reward: '+ 400 XP EARNED' },
    { title: 'Maintain streak', progress: 7, total: 28, reward: 'Reward: Legendary Badge' },
  ];

  const insights: Insight[] = [
    { area: 'Focus Area', message: 'Your objection handling improved by 15% this week. Keep practicing with enterprise leads!' },
    { area: 'Focus Area', message: 'Your objection handling improved by 15% this week. Keep practicing with enterprise leads!' },
    { area: 'Focus Area', message: 'Your objection handling improved by 15% this week. Keep practicing with enterprise leads!' },
  ];

  const level = 8;
  const xpGained = 5000;
  const totalSessions = summary?.total_sessions ?? 43;
  const avgScore = summary?.average_score ?? 41;
  const rank = summary?.rank ?? 1;
  const streak = summary?.streak_current ?? 8;

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-gray-50 p-6 space-y-6 min-h-screen overflow-auto">

          {/* ================= WELCOME HEADER ================= */}
          <div className="bg-white rounded-2xl border border-[#105C64] shadow-sm p-8">
            {/* Top Row */}
            <div className="flex items-start justify-between mb-6">
              <div>
                <h1 className="text-4xl font-bold text-teal-700 mb-2">
                  WELCOME, {displayName.toUpperCase()}!
                </h1>
                <p className="text-gray-600 text-lg">Every conversation makes you better!</p>
              </div>
              
              <div className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2">
                <Flame className="w-4 h-4" />
                Day Streak 🔥 {streak} days
              </div>
            </div>

            {/* Stats Pills */}
            <div className="flex gap-3 mb-4">
              <div className="border-2 border-teal-600 rounded-full px-8 py-3 bg-white">
                <p className="text-xs text-teal-700 mb-1 text-center">Total Practice Sessions</p>
                <p className="text-2xl font-bold text-gray-900 text-center">{totalSessions}</p>
              </div>
              <div className="border-2 border-teal-600 rounded-full px-8 py-3 bg-white">
                <p className="text-xs text-teal-700 mb-1 text-center">Avg Score</p>
                <p className="text-2xl font-bold text-gray-900 text-center">{avgScore}/100</p>
              </div>
              <div className="border-2 border-teal-600 rounded-full px-8 py-3 bg-white">
                <p className="text-xs text-teal-700 mb-1 text-center">Rank</p>
                <p className="text-2xl font-bold text-gray-900 text-center">#{rank}</p>
              </div>
            </div>

            {/* Level Progress Bar */}
            <div className="bg-gradient-to-r from-cyan-100 to-teal-100 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-gray-900">LEVEL {level}</span>
                <span className="text-base font-bold text-gray-900">{xpGained} XP GAINED</span>
              </div>
            </div>
          </div>

          {/* ================= ACTION BUTTONS ================= */}
          <div className="flex justify-center gap-8">
            <button
              onClick={() => router.push('/leads')}
              className="group text-white rounded-[173px] shadow-[0_3px_0_0_rgba(0,0,0,1)] transition-all hover:shadow-[0_4px_0_0_rgba(0,0,0,1)] hover:translate-y-[-1px]"
              style={{
                width: '401px',
                height: '88.75px',
                background: 'linear-gradient(180deg, #007F88 0%, #105C64 100%)',
              }}
            >
              <div className="flex items-center justify-between px-8">
                <div className="text-left">
                  <h3 className="text-xl font-bold mb-1">AI PRACTICE</h3>
                  <p className="text-white/90 text-sm">Research & train on customers</p>
                </div>
                <ChevronRight className="w-6 h-6 text-white group-hover:translate-x-1 transition-transform" />
              </div>
            </button>

            <button
              onClick={() => router.push('/ai-practice')}
              className="group text-white rounded-[173px] shadow-[0_3px_0_0_rgba(0,0,0,1)] transition-all hover:shadow-[0_4px_0_0_rgba(0,0,0,1)] hover:translate-y-[-1px]"
              style={{
                width: '401px',
                height: '88.75px',
                background: 'linear-gradient(180deg, #007F88 0%, #105C64 100%)',
              }}
            >
              <div className="flex items-center justify-between px-8">
                <div className="text-left">
                  <h3 className="text-xl font-bold mb-1">TRAIN ON A LEAD</h3>
                  <p className="text-white/90 text-sm">Practice with leads</p>
                </div>
                <ChevronRight className="w-6 h-6 text-white group-hover:translate-x-1 transition-transform" />
              </div>
            </button>
          </div>

          {/* ================= ACHIEVEMENTS & THREE COLUMNS CONTAINER ================= */}
          <div className="rounded-3xl p-8 space-y-6" style={{ background: 'linear-gradient(135deg, #5DAFB8 0%, #4AA5AF 100%)' }}>
            
            {/* ACHIEVEMENTS & BADGES */}
            <div className="bg-[#bef4f7] rounded-2xl px-10 py-8">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-[#105C64]">ACHIEVEMENTS & BADGES</h2>
                <div className="flex gap-5">
                  <div className="w-20 h-20 bg-orange-500 rounded-full flex items-center justify-center shadow-lg">
                    <Award className="w-10 h-10 text-white" />
                  </div>
                  <div className="w-20 h-20 bg-orange-500 rounded-full flex items-center justify-center shadow-lg">
                    <Trophy className="w-10 h-10 text-white" />
                  </div>
                  <div className="w-20 h-20 bg-orange-500 rounded-full flex items-center justify-center shadow-lg">
                    <Flame className="w-10 h-10 text-white" />
                  </div>
                  <div className="w-20 h-20 bg-orange-500 rounded-full flex items-center justify-center shadow-lg">
                    <Target className="w-10 h-10 text-white" />
                  </div>
                  <div className="w-20 h-20 bg-orange-500 rounded-full flex items-center justify-center shadow-lg">
                    <Zap className="w-10 h-10 text-white" />
                  </div>
                </div>
              </div>
            </div>

            {/* THREE COLUMN LAYOUT */}
            <div className="grid grid-cols-3 gap-6">
            
            {/* RECENT SESSIONS */}
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              {/* Header */}
              <div className="px-6 py-5 bg-gradient-to-r from-cyan-50 to-teal-50 border-b border-gray-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-[#105C64]">RECENT SESSIONS</h3>
                  <Button 
                    variant="link" 
                    className="text-teal-700 hover:text-teal-800 text-sm font-semibold p-0 h-auto"
                    onClick={() => router.push('/sessions')}
                  >
                    View All
                  </Button>
                </div>
              </div>
              <div className="p-6 space-y-3">
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="w-10 h-10 border-4 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : (
                  recentSessions.map((session) => (
                    <div 
                      key={session.id} 
                      className="flex items-center gap-4 bg-white border  rounded-[10px] p-4"
                      style={{
                        width: '320px',
                        height: '87px',
                      }}
                    >
                      <div className="w-[60px] h-[60px] bg-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
                        <span className="text-white font-bold text-lg">
                          {session.name.split(' ').map(n => n[0]).join('')}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-gray-900 mb-1 truncate">{session.name} - {session.company}</p>
                        <p className="text-sm text-gray-600 mb-1">{session.sessionType} • Score: {session.score}%</p>
                        <p className="text-orange-600 font-bold text-sm">+ {session.xpEarned} XP EARNED</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* DAILY CHALLENGES */}
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              {/* Header */}
              <div className="px-6 py-5 bg-gradient-to-r from-cyan-50 to-teal-50 border-b border-gray-200">
                <h3 className="text-lg font-bold text-[#105C64]">DAILY CHALLENGES</h3>
              </div>
              {/* Content */}
              <div className="p-6 space-y-5">
                {challenges.map((challenge, idx) => (
                  <div key={idx} className="pb-5 border-b border-gray-100 last:border-0 last:pb-0">
                    <div className="flex items-start justify-between mb-2">
                      <p className="font-bold text-gray-900">{challenge.title}</p>
                      <span className="text-teal-700 font-bold">{challenge.progress}/{challenge.total}</span>
                    </div>
                    <p className="text-orange-600 font-semibold text-sm">{challenge.reward}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* AI INSIGHTS */}
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
              {/* Header */}
              <div className="px-6 py-5 bg-gradient-to-r from-cyan-50 to-teal-50 border-b border-gray-200">
                <h3 className="text-lg font-bold text-[#105C64]">AI INSIGHTS</h3>
              </div>
              {/* Content */}
              <div className="p-6 space-y-5">
                {insights.map((insight, idx) => (
                  <div key={idx} className="flex items-start gap-4">
                    <div className="w-10 h-10 bg-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
                      <Target className="w-5 h-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-gray-900 mb-2">{insight.area}</p>
                      <p className="text-sm text-gray-600 leading-relaxed">{insight.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
          
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}