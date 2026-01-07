'use client';

import React, { useState } from 'react';
import { Trophy, TrendingUp, TrendingDown, Minus, Flame, Crown, Medal, Award } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';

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
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 6; // Show 6 rows to match achievements height

  // Mock data - replace with actual data from your API
  const currentUser = {
    rank: 5,
    name: 'Catherine Brown',
    avatar: '👤',
    totalPoints: 9210,
    dayStreaks: 7,
    rankChange: 3,
  };

  const headerStats = {
    totalSessions: 34,
    avgScore: 85,
    rank: 5,
    winStreak: 7,
  };

  const leaderboardData: LeaderboardEntry[] = [
    { rank: 1, name: 'Alex Thompson', avatar: '👤', score: 9850, streak: 14, sessions: 156, change: 2 },
    { rank: 2, name: 'Maria Garcia', avatar: '👤', score: 9720, streak: 21, sessions: 142, change: -1 },
    { rank: 3, name: 'James Green', avatar: '👤', score: 9580, streak: 8, sessions: 137, change: 1 },
    { rank: 4, name: 'Sophia Williams', avatar: '👤', score: 9340, streak: 12, sessions: 127, change: 0 },
    { rank: 5, name: 'Catherine Brown', avatar: '👤', score: 9210, streak: 7, sessions: 108, change: 3 },
    { rank: 6, name: 'Emma Davis', avatar: '👤', score: 9050, streak: 9, sessions: 134, change: -2 },
    { rank: 7, name: 'Michael Lee', avatar: '👤', score: 8920, streak: 7, sessions: 119, change: 1 },
    { rank: 8, name: 'Olivia Martinez', avatar: '👤', score: 8780, streak: 4, sessions: 108, change: -2 },
    { rank: 9, name: 'William John', avatar: '👤', score: 8850, streak: 1, sessions: 122, change: 3 },
    { rank: 10, name: 'Alex Thompson', avatar: '👤', score: 8850, streak: 2, sessions: 134, change: -2 },
    { rank: 11, name: 'Alex Thompson', avatar: '👤', score: 8850, streak: 6, sessions: 133, change: 2 },
    { rank: 12, name: 'Alex Thompson', avatar: '👤', score: 8850, streak: 71, sessions: 123, change: -2 },
    { rank: 13, name: 'Alex Thompson', avatar: '👤', score: 8850, streak: 9, sessions: 112, change: -2 },
    { rank: 14, name: 'Alex Thompson', avatar: '👤', score: 8850, streak: 9, sessions: 145, change: 3 },
  ];

  const achievements: Achievement[] = [
    { 
      id: '1', 
      title: 'First Steps', 
      description: 'Complete your first practice session', 
      earned: true, 
      icon: '🎯',
      bgColor: 'bg-gradient-to-br from-rose-400 to-pink-500'
    },
    { 
      id: '2', 
      title: 'Top Streak', 
      description: 'Maintain a 7-day streak', 
      earned: true, 
      icon: '🔥',
      bgColor: 'bg-gradient-to-br from-orange-500 to-red-500'
    },
    { 
      id: '3', 
      title: 'Top Performer', 
      description: 'Reach the Top 20 on the leaderboard', 
      earned: true, 
      icon: '🏆',
      bgColor: 'bg-gradient-to-br from-yellow-500 to-orange-500'
    },
    { 
      id: '4', 
      title: 'Voice Master', 
      description: 'Complete 100 voice training sessions', 
      earned: true, 
      icon: '🎤',
      bgColor: 'bg-gradient-to-br from-purple-500 to-pink-500'
    },
    { 
      id: '5', 
      title: 'Perfect Score', 
      description: 'Achieve 100% on any session', 
      earned: false, 
      icon: '⭐',
      bgColor: 'bg-slate-200'
    },
    { 
      id: '6', 
      title: 'Sales Legend', 
      description: 'Reach #1 on the leaderboard', 
      earned: false, 
      icon: '👑',
      bgColor: 'bg-slate-200'
    },
  ];

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Crown className="w-5 h-5 text-yellow-500" />;
    if (rank === 2) return <Medal className="w-5 h-5 text-gray-400" />;
    if (rank === 3) return <Award className="w-5 h-5 text-amber-600" />;
    return <span className="text-sm font-semibold text-slate-600">#{rank}</span>;
  };

  const getChangeIcon = (change: number) => {
    if (change > 0) return <TrendingUp className="w-4 h-4 text-emerald-600" />;
    if (change < 0) return <TrendingDown className="w-4 h-4 text-rose-600" />;
    return <Minus className="w-4 h-4 text-slate-400" />;
  };

  // Pagination calculations
  const totalPages = Math.ceil(leaderboardData.length / rowsPerPage);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = startIndex + rowsPerPage;
  const currentRows = leaderboardData.slice(startIndex, endIndex);

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen p-8">
          <div className="max-w-[1400px] mx-auto">
            
            {/* Header with inline stats */}
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-4xl font-black text-slate-900">Leaderboard</h1>
                <p className="text-slate-600 mt-1">Compete with others and climb up the ranks</p>
              </div>
              
              {/* Inline Stats */}
              <div className="flex items-center gap-8">
                <div>
                  <p className="text-sm text-slate-500 mb-1">Total Practice Sessions</p>
                  <p className="text-3xl font-bold text-slate-900">{headerStats.totalSessions}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 mb-1">Avg Score</p>
                  <p className="text-3xl font-bold text-slate-900">{headerStats.avgScore}<span className="text-lg text-slate-500">/100</span></p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 mb-1">Rank</p>
                  <p className="text-3xl font-bold text-slate-900">#{headerStats.rank}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 mb-1">Win Streak</p>
                  <p className="text-3xl font-bold text-slate-900">{headerStats.winStreak} <span className="text-base text-slate-500">days</span></p>
                </div>
              </div>
            </div>

            {/* Current User Rank Card - FULL WIDTH */}
            <div className="bg-gradient-to-r from-pink-50 to-rose-50 border border-pink-200 rounded-2xl p-6 mb-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-pink-400 to-rose-400 flex items-center justify-center text-3xl shadow-md">
                    👤
                  </div>
                  <div>
                    <p className="text-sm text-rose-700 font-medium mb-1">Your Current Rank</p>
                    <p className="text-4xl font-black text-rose-900">#{currentUser.rank}</p>
                  </div>
                </div>
                
                <div className="flex gap-16 text-center">
                  <div>
                    <p className="text-3xl font-bold text-rose-900">{currentUser.totalPoints.toLocaleString()}</p>
                    <p className="text-sm text-rose-700 mt-1">Total Points</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Flame className="w-6 h-6 text-orange-500" />
                    <div>
                      <p className="text-3xl font-bold text-rose-900">{currentUser.dayStreaks}</p>
                      <p className="text-sm text-rose-700 mt-1">Day streaks</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-emerald-600" />
                    <div>
                      <p className="text-3xl font-bold text-emerald-600">+{currentUser.rankChange}</p>
                      <p className="text-sm text-rose-700 mt-1">Rank Change</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              
              {/* Left Column - Filters + Table in ONE container */}
              <div className="lg:col-span-2 h-full">
                <div className="bg-white border border-slate-200 shadow-sm overflow-hidden h-full flex flex-col">
                  {/* Time Filters - Inside the container */}
                  <div className="flex gap-2 p-4 border-b border-slate-200">
                    <button
                      onClick={() => setTimeFilter('all')}
                      className={`px-6 py-2.5 font-semibold text-sm transition-all ${
                        timeFilter === 'all'
                          ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white'
                          : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-300'
                      }`}
                    >
                      All Time
                    </button>
                    <button
                      onClick={() => setTimeFilter('week')}
                      className={`px-6 py-2.5 font-semibold text-sm transition-all ${
                        timeFilter === 'week'
                          ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white'
                          : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-300'
                      }`}
                    >
                      This Week
                    </button>
                    <button
                      onClick={() => setTimeFilter('month')}
                      className={`px-6 py-2.5 font-semibold text-sm transition-all ${
                        timeFilter === 'month'
                          ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white'
                          : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-300'
                      }`}
                    >
                      This Month
                    </button>
                  </div>

                  {/* Leaderboard Table */}
                  <div className="overflow-x-auto flex-1">
                    <table className="w-full">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200">
                          <th className="text-left py-4 px-6 text-xs font-bold text-slate-700 uppercase tracking-wider">Rank</th>
                          <th className="text-left py-4 px-6 text-xs font-bold text-slate-700 uppercase tracking-wider">Name</th>
                          <th className="text-left py-4 px-6 text-xs font-bold text-slate-700 uppercase tracking-wider">Score</th>
                          <th className="text-left py-4 px-6 text-xs font-bold text-slate-700 uppercase tracking-wider">Streak</th>
                          <th className="text-left py-4 px-6 text-xs font-bold text-slate-700 uppercase tracking-wider">Sessions</th>
                          <th className="text-left py-4 px-6 text-xs font-bold text-slate-700 uppercase tracking-wider">Change</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentRows.map((entry, index) => (
                          <tr
                            key={index}
                            className={`border-b border-slate-100 transition-colors ${
                              entry.name === currentUser.name
                                ? 'bg-pink-50'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-4 px-6">
                              <div className="flex items-center">
                                {getRankIcon(entry.rank)}
                              </div>
                            </td>
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-lg">
                                  👤
                                </div>
                                <span className={`font-semibold ${
                                  entry.name === currentUser.name ? 'text-rose-900' : 'text-slate-900'
                                }`}>
                                  {entry.name}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-6">
                              <span className="font-bold text-slate-900">{entry.score.toLocaleString()}</span>
                            </td>
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-1.5">
                                <Flame className="w-4 h-4 text-orange-500" />
                                <span className="font-medium text-slate-700">{entry.streak} days</span>
                              </div>
                            </td>
                            <td className="py-4 px-6">
                              <span className="text-slate-700 font-medium">{entry.sessions}</span>
                            </td>
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-1.5">
                                {getChangeIcon(entry.change)}
                                <span className={`font-semibold ${
                                  entry.change > 0 ? 'text-emerald-600' :
                                  entry.change < 0 ? 'text-rose-600' :
                                  'text-slate-400'
                                }`}>
                                  {entry.change > 0 ? '+' : ''}{entry.change !== 0 ? entry.change : '0'}
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Controls */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200">
                      <p className="text-sm text-slate-600">
                        Showing {startIndex + 1} to {Math.min(endIndex, leaderboardData.length)} of {leaderboardData.length} entries
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                          disabled={currentPage === 1}
                          className={`px-4 py-2 text-sm font-medium border transition-colors ${
                            currentPage === 1
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          Previous
                        </button>
                        <div className="flex gap-1">
                          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                            <button
                              key={page}
                              onClick={() => setCurrentPage(page)}
                              className={`px-3 py-2 text-sm font-medium transition-colors ${
                                currentPage === page
                                  ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white'
                                  : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {page}
                            </button>
                          ))}
                        </div>
                        <button
                          onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                          disabled={currentPage === totalPages}
                          className={`px-4 py-2 text-sm font-medium border transition-colors ${
                            currentPage === totalPages
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column - Achievements */}
              <div>
                <div className="bg-white border border-slate-200 shadow-sm p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-bold text-slate-900">Your Achievements</h2>
                    <span className="text-sm text-slate-500">{achievements.filter(a => a.earned).length}/{achievements.length} earned</span>
                  </div>
                  
                  <div className="space-y-3">
                    {achievements.map((achievement) => (
                      <div
                        key={achievement.id}
                        className={`flex items-center gap-4 p-4 rounded-xl transition-all ${
                          achievement.earned
                            ? 'bg-emerald-50 border border-emerald-100'
                            : 'bg-slate-50 border border-slate-200 opacity-60'
                        }`}
                      >
                        <div className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl shadow-sm ${achievement.bgColor}`}>
                          {achievement.icon}
                        </div>
                        <div className="flex-1">
                          <h3 className={`font-bold text-sm ${achievement.earned ? 'text-slate-900' : 'text-slate-500'}`}>
                            {achievement.title}
                          </h3>
                          <p className={`text-xs mt-0.5 ${achievement.earned ? 'text-slate-600' : 'text-slate-400'}`}>
                            {achievement.description}
                          </p>
                        </div>
                        {achievement.earned && (
                          <div className="text-emerald-600 text-xl font-bold">
                            ✓
                          </div>
                        )}
                      </div>
                    ))}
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