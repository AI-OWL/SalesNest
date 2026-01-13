'use client';

import React, { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, Minus, Flame, Crown, Medal, Award } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';

interface LeaderboardEntry {
  rank: number;
  name: string;
  avatar: string;
  score: number;
  streak: number;
  sessions: number;
  change: number;
}

interface Achievement {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  icon: string;
  bgColor: string;
}

export default function LeaderboardPage() {
  const [timeFilter, setTimeFilter] = useState<'all' | 'week' | 'month'>('all');
  const { user, getToken } = useAuthStore();
  const { summary, initialized, initialize } = useGamificationStore();
  
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initialize gamification store
  useEffect(() => {
    if (user && !initialized) {
      initialize().catch(err => console.error('Failed to initialize gamification:', err));
    }
  }, [user, initialized, initialize]);

  // Fetch leaderboard data
  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        setLoading(true);
        setError(null);
        const token = await getToken();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        
        const response = await fetch(`${apiUrl}/api/gamification/leaderboard`, {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch leaderboard');
        }

        const data = await response.json();
        
        // Transform backend data to frontend format
        const transformed = data.map((entry: any, index: number) => ({
          rank: entry.rank || index + 1,
          name: entry.name || entry.user_name || 'Unknown User',
          avatar: '👤',
          score: entry.xp_total || entry.total_points || 0,
          streak: entry.streak_current || entry.streak || 0,
          sessions: entry.total_sessions || entry.sessions || 0,
          change: entry.rank_change || 0,
        }));
        
        setLeaderboardData(transformed);
      } catch (err) {
        console.error('Error fetching leaderboard:', err);
        setError(err instanceof Error ? err.message : 'Failed to load leaderboard');
        // Fallback to mock data for development
        setLeaderboardData([
          { rank: 1, name: 'Alex Thompson', avatar: '👤', score: 9850, streak: 14, sessions: 156, change: 2 },
          { rank: 2, name: 'Maria Garcia', avatar: '👤', score: 9720, streak: 21, sessions: 142, change: -1 },
          { rank: 3, name: 'James Green', avatar: '👤', score: 9580, streak: 8, sessions: 137, change: 1 },
        ]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchLeaderboard();
    }
  }, [user, getToken, timeFilter]);

  // Current user data from summary
  const currentUser = {
    rank: summary?.rank || 5,
    name: user?.user_metadata?.full_name || user?.user_metadata?.name || 'You',
    avatar: '👤',
    totalPoints: summary?.xp_total || 0,
    dayStreaks: summary?.streak_current || 0,
    rankChange: 0, // This would need to be calculated separately or added to backend
  };

  const headerStats = {
    totalSessions: summary?.total_sessions || 0,
    avgScore: summary?.average_score || 0,
    rank: summary?.rank || 0,
    dayStreak: summary?.streak_current || 0,
  };

  const achievements: Achievement[] = [
    { 
      id: '1', 
      title: 'First Steps', 
      description: 'Complete your first practice session', 
      earned: true, 
      icon: '🎯',
      bgColor: 'bg-[#a07b83]'
    },
    { 
      id: '2', 
      title: 'Top Streak', 
      description: 'Maintain a 7-day streak', 
      earned: (summary?.streak_current || 0) >= 7, 
      icon: '🔥',
      bgColor: (summary?.streak_current || 0) >= 7 ? 'bg-[#a07b83]' : 'bg-gray-200'
    },
    { 
      id: '3', 
      title: 'Top Performer', 
      description: 'Reach the Top 20 on the leaderboard', 
      earned: (summary?.rank || 100) <= 20, 
      icon: '🏆',
      bgColor: (summary?.rank || 100) <= 20 ? 'bg-[#a07b83]' : 'bg-gray-200'
    },
    { 
      id: '4', 
      title: 'Voice Master', 
      description: 'Complete 100 voice training sessions', 
      earned: (summary?.total_sessions || 0) >= 100, 
      icon: '🎤',
      bgColor: (summary?.total_sessions || 0) >= 100 ? 'bg-[#a07b83]' : 'bg-gray-200'
    },
    { 
      id: '5', 
      title: 'Perfect Score', 
      description: 'Achieve 100% on any session', 
      earned: (summary?.best_score || 0) >= 100, 
      icon: '⭐',
      bgColor: (summary?.best_score || 0) >= 100 ? 'bg-[#a07b83]' : 'bg-gray-200'
    },
    { 
      id: '6', 
      title: 'Sales Legend', 
      description: 'Reach #1 on the leaderboard', 
      earned: (summary?.rank || 100) === 1, 
      icon: '👑',
      bgColor: (summary?.rank || 100) === 1 ? 'bg-[#a07b83]' : 'bg-gray-200'
    },
  ];

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Crown className="w-5 h-5 text-yellow-500" />;
    if (rank === 2) return <Medal className="w-5 h-5 text-gray-400" />;
    if (rank === 3) return <Award className="w-5 h-5 text-amber-600" />;
    return <span className="text-sm font-semibold">#{rank}</span>;
  };

  const getChangeIcon = (change: number) => {
    if (change > 0) return <TrendingUp className="w-4 h-4 text-green-600" />;
    if (change < 0) return <TrendingDown className="w-4 h-4 text-red-600" />;
    return <Minus className="w-4 h-4 text-gray-400" />;
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-[#f8f8f8] p-6 space-y-5 overflow-auto">
          
          {/* Header with Stats */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold">Leaderboard</h1>
              <p className="text-gray-600 mt-1">Compete with others and climb up the ranks</p>
            </div>
            
            {/* Stats Cards */}
            <div className="flex gap-3">
              <div className="bg-white rounded-lg border border-[#a07b83] px-5 py-3 min-w-[140px] shadow-sm">
                <div className="text-xs text-gray-500 mb-1">Total Practice Sessions</div>
                <div className="text-2xl font-bold">{headerStats.totalSessions}</div>
              </div>

              <div className="bg-white rounded-lg border border-[#a07b83] px-5 py-3 min-w-[140px] shadow-sm">
                <div className="text-xs text-gray-500 mb-1">Avg Score</div>
                <div className="text-2xl font-bold">
                  {headerStats.avgScore}
                  <span className="text-sm text-gray-500">/100</span>
                </div>
              </div>

              <div className="bg-white rounded-lg border border-[#a07b83] px-5 py-3 min-w-[140px] shadow-sm">
                <div className="text-xs text-gray-500 mb-1">Rank</div>
                <div className="text-2xl font-bold">#{headerStats.rank}</div>
              </div>

              <div className="bg-white rounded-lg border px-5 py-3 min-w-[140px] shadow-sm">
                <div className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                  <Flame className="w-3 h-3 text-rose-500" />
                  Day Streak
                </div>
                <div className="text-2xl font-bold">{headerStats.dayStreak} days</div>
              </div>
            </div>
          </div>

          {/* Current User Rank Card */}
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-full bg-white border-2 border-rose-300 flex items-center justify-center overflow-hidden">
                  <img src="/api/placeholder/80/80" alt="User" className="w-full h-full object-cover" />
                </div>
                <div>
                  <p className="text-sm text-[#a07b83] font-medium mb-1">Your Current Rank</p>
                  <p className="text-4xl font-bold">#{currentUser.rank}</p>
                </div>
              </div>
              
              <div className="flex gap-16 text-center">
                <div>
                  <p className="text-3xl font-bold">{currentUser.totalPoints.toLocaleString()}</p>
                  <p className="text-sm text-gray-600 mt-1">Total Points</p>
                </div>
                <div className="flex items-center gap-2">
                  <Flame className="w-6 h-6 text-rose-500" />
                  <div>
                    <p className="text-3xl font-bold">{currentUser.dayStreaks}</p>
                    <p className="text-sm text-gray-600 mt-1">Day streaks</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-green-600" />
                  <div>
                    <p className="text-3xl font-bold text-green-600">+{currentUser.rankChange}</p>
                    <p className="text-sm text-gray-600 mt-1">Rank Change</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-5 items-start">
            
            {/* Leaderboard Table */}
            <div className="col-span-2 bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
              {/* Time Filters */}
              <div className="flex gap-2 p-4 border-b border-gray-200">
                <button
                  onClick={() => setTimeFilter('all')}
                  className={`px-6 py-2 rounded-lg font-medium text-sm transition-all ${
                    timeFilter === 'all'
                      ? 'bg-[#a07b83] text-white'
                      : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'
                  }`}
                >
                  All Time
                </button>
                <button
                  onClick={() => setTimeFilter('week')}
                  className={`px-6 py-2 rounded-lg font-medium text-sm transition-all ${
                    timeFilter === 'week'
                      ? 'bg-[#a07b83] text-white'
                      : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'
                  }`}
                >
                  This Week
                </button>
                <button
                  onClick={() => setTimeFilter('month')}
                  className={`px-6 py-2 rounded-lg font-medium text-sm transition-all ${
                    timeFilter === 'month'
                      ? 'bg-[#a07b83] text-white'
                      : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-300'
                  }`}
                >
                  This Month
                </button>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="text-center">
                      <div className="w-12 h-12 border-4 border-[#a07b83] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                      <p className="text-gray-600">Loading leaderboard...</p>
                    </div>
                  </div>
                ) : error ? (
                  <div className="text-center py-12">
                    <p className="text-red-600 mb-2">⚠️ {error}</p>
                    <p className="text-gray-500 text-sm">Showing sample data</p>
                  </div>
                ) : leaderboardData.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-gray-600">No leaderboard data available</p>
                  </div>
                ) : null}
                
                {!loading && leaderboardData.length > 0 && (
                  <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left py-3 px-6 text-xs font-bold text-gray-700 uppercase">Rank</th>
                      <th className="text-left py-3 px-6 text-xs font-bold text-gray-700 uppercase">Name</th>
                      <th className="text-left py-3 px-6 text-xs font-bold text-gray-700 uppercase">Score</th>
                      <th className="text-left py-3 px-6 text-xs font-bold text-gray-700 uppercase">Streak</th>
                      <th className="text-left py-3 px-6 text-xs font-bold text-gray-700 uppercase">Sessions</th>
                      <th className="text-left py-3 px-6 text-xs font-bold text-gray-700 uppercase">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboardData.map((entry) => (
                      <tr
                        key={entry.rank}
                        className={`border-b border-gray-100 transition-colors ${
                          entry.name === currentUser.name
                            ? 'bg-rose-50'
                            : 'hover:bg-gray-50'
                        }`}
                      >
                        <td className="py-4 px-6">
                          {getRankIcon(entry.rank)}
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-gray-200 flex items-center justify-center">
                              👤
                            </div>
                            <span className="font-medium">{entry.name}</span>
                          </div>
                        </td>
                        <td className="py-4 px-6 font-bold">
                          {entry.score.toLocaleString()}
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-1.5">
                            <Flame className="w-4 h-4 text-rose-500" />
                            <span className="font-medium">{entry.streak} days</span>
                          </div>
                        </td>
                        <td className="py-4 px-6 font-medium">
                          {entry.sessions}
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-1.5">
                            {getChangeIcon(entry.change)}
                            <span className={`font-semibold ${
                              entry.change > 0 ? 'text-green-600' :
                              entry.change < 0 ? 'text-red-600' :
                              'text-gray-400'
                            }`}>
                              {entry.change > 0 ? '+' : ''}{entry.change !== 0 ? entry.change : '—'} {entry.change !== 0 ? entry.change : '0'}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
              </div>
            </div>

            {/* Achievements Panel */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-[#a07b83]">Your Achievements</h2>
                <span className="text-xs text-gray-500">
                  {achievements.filter(a => a.earned).length}/{achievements.length} earned
                </span>
              </div>
              
              <div className="space-y-2">
                {achievements.map((achievement) => (
                  <div
                    key={achievement.id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg transition-all ${
                      achievement.earned
                        ? 'bg-white border border-gray-200'
                        : 'bg-gray-50 border border-gray-200 opacity-50'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg flex-shrink-0 ${achievement.bgColor}`}>
                      {achievement.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-xs leading-tight">
                        {achievement.title}
                      </h3>
                      <p className="text-[11px] text-gray-600 leading-tight">
                        {achievement.description}
                      </p>
                    </div>
                    {achievement.earned && (
                      <div className="text-green-600 text-base flex-shrink-0">
                        ✓
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}