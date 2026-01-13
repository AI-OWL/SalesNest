'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { SessionDetailModal } from '@/components/sessiondetail/SessionDetailModal';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
  Search,
  SlidersHorizontal,
  Clock,
  Plus,
  Flame
} from 'lucide-react';

interface Session {
  id: string | number;
  title: string;
  description: string;
  duration: string;
  date: string;
  score: number;
  created_at?: string;
  session_id?: string;
}

export default function SessionsPage() {
  const router = useRouter();
  const { user, getToken } = useAuthStore();
  const { summary, initialized, initialize } = useGamificationStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSession, setSelectedSession] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user && !initialized) {
      initialize().catch(err => console.error('Failed to initialize gamification:', err));
    }
  }, [user, initialized, initialize]);

  // Fetch sessions from backend
  useEffect(() => {
    const fetchSessions = async () => {
      try {
        setLoading(true);
        setError(null);
        const token = await getToken();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        
        const response = await fetch(`${apiUrl}/api/training/sessions`, {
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
        
        // Transform backend data to frontend format
        const transformed = sessionsArray.map((session: any) => ({
          id: session.session_id || session.id,
          title: session.title || 'Training Session Title',
          description: session.feedback || session.description || 'Practice session',
          duration: formatDuration(session.duration_seconds || session.duration || 0),
          date: formatDate(session.created_at || session.date),
          score: Math.round(session.overall_score || session.score || 0),
        }));
        
        setSessions(transformed);
      } catch (err) {
        console.error('Error fetching sessions:', err);
        setError(err instanceof Error ? err.message : 'Failed to load sessions');
        // Fallback to mock data
        setSessions([
          { id: 1, title: 'Training Session Title', description: 'Excellent objection handling', duration: '12m 34s', date: 'Today', score: 100 },
          { id: 2, title: 'Training Session Title', description: 'Work on value proposition', duration: '12m 34s', date: 'Today', score: 75 },
          { id: 3, title: 'Training Session Title', description: 'Poor tonality and confidence', duration: '12m 34s', date: 'Today', score: 30 },
        ]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchSessions();
    }
  }, [user, getToken]);

  // Helper function to format duration
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  // Helper function to format date
  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Yesterday';
    } else {
      const daysAgo = Math.floor((today.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
      return `${daysAgo}d ago`;
    }
  };

  const stats = {
    totalSessions: summary?.total_sessions ?? 0,
    avgScore: summary?.average_score ?? 0,
    rank: summary?.rank ?? 0,
    streak: summary?.streak_current ?? 0,
    totalTime: '23h 24m', // This would need to be calculated from sessions
    thisWeek: sessions.filter(s => {
      const sessionDate = new Date(s.date);
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      return sessionDate > weekAgo;
    }).length,
    bestScore: summary?.best_score ?? 0
  };

  const getScoreBadgeColor = (score: number) => {
    if (score >= 90) return 'bg-green-100 text-green-700 border-green-300';
    if (score >= 70) return 'bg-yellow-100 text-yellow-700 border-yellow-300';
    return 'bg-red-100 text-red-700 border-red-300';
  };

  // Filter sessions by search query
  const filteredSessions = sessions.filter(session =>
    session.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    session.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-[#f8f8f8] p-6 space-y-5 overflow-auto">
          
          {/* Header with Stats */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold">Training Sessions</h1>
              <p className="text-gray-600 mt-1">Review your practice history and performance</p>
            </div>
            
            {/* Stats Cards */}
            <div className="flex gap-3">
              <div className="bg-white rounded-lg border border-[#a07b83] px-5 py-3 min-w-[140px] shadow-sm">
                <div className="text-xs text-gray-500 mb-1">Total Practice Sessions</div>
                <div className="text-2xl font-bold">{stats.totalSessions}</div>
              </div>

              <div className="bg-white rounded-lg border border-[#a07b83] px-5 py-3 min-w-[140px] shadow-sm">
                <div className="text-xs text-gray-500 mb-1">Avg Score</div>
                <div className="text-2xl font-bold">
                  {stats.avgScore}
                  <span className="text-sm text-gray-500">/100</span>
                </div>
              </div>

              <div className="bg-white rounded-lg border border-[#a07b83] px-5 py-3 min-w-[140px] shadow-sm">
                <div className="text-xs text-gray-500 mb-1">Rank</div>
                <div className="text-2xl font-bold">#{stats.rank}</div>
              </div>

              <div className="bg-white rounded-lg border px-5 py-3 min-w-[140px] shadow-sm">
                <div className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                  <Flame className="w-3 h-3 text-rose-500" />
                  Day Streak
                </div>
                <div className="text-2xl font-bold">{stats.streak} days</div>
              </div>
            </div>
          </div>

          {/* Main Card Container */}
          <div className="bg-white rounded-xl border border-[#a07b83] p-6 shadow-sm">
            {/* Summary Cards */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-white rounded-xl border border-[#a07b83] p-6">
                <div className="text-sm font-medium text-[#a07b83] mb-2">Total Time</div>
                <div className="text-3xl font-bold">{stats.totalTime}</div>
              </div>

              <div className="bg-white rounded-xl border border-[#a07b83] p-6">
                <div className="text-sm font-medium text-[#a07b83] mb-2">This Week</div>
                <div className="text-3xl font-bold">{stats.thisWeek}</div>
              </div>

              <div className="bg-white rounded-xl border border-[#a07b83] p-6">
                <div className="text-sm font-medium text-[#a07b83] mb-2">Best Score</div>
                <div className="text-3xl font-bold">{stats.bestScore}%</div>
              </div>
            </div>

            {/* Search and New Session Bar */}
            <div className="flex items-center gap-3 mb-6">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Button variant="outline" size="icon">
                <SlidersHorizontal className="w-4 h-4" />
              </Button>
              <Button 
                className="bg-[#a07b83] hover:bg-[#8f6a70] text-white"
                onClick={() => router.push('/leads')}
              >
                <Plus className="w-4 h-4 mr-2" />
                New Session
              </Button>
            </div>

            {/* Sessions List - Updated Layout */}
            <div className="space-y-3">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center">
                    <div className="w-12 h-12 border-4 border-[#a07b83] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                    <p className="text-gray-600">Loading sessions...</p>
                  </div>
                </div>
              ) : error ? (
                <div className="text-center py-12">
                  <p className="text-red-600 mb-2">⚠️ {error}</p>
                  <p className="text-gray-500 text-sm">Showing sample data</p>
                </div>
              ) : filteredSessions.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-gray-600 mb-4">
                    {searchQuery ? `No sessions found matching "${searchQuery}"` : 'No training sessions yet'}
                  </p>
                  <Button 
                    className="bg-[#a07b83] hover:bg-[#8f6a70] text-white"
                    onClick={() => router.push('/leads')}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Start Your First Session
                  </Button>
                </div>
              ) : null}
              
              {!loading && filteredSessions.length > 0 && filteredSessions.map((session) => (
                <div 
                  key={session.id}
                  className="flex items-center justify-between p-4 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
                >
                  {/* Left side: Title and Description */}
                  <div className="flex-1">
                    <h3 className="font-semibold text-base mb-0.5">Training Session Title</h3>
                    <p className="text-sm text-gray-500">{session.description}</p>
                  </div>
                  
                  {/* Right side: Time, Date, Score, View button */}
                  <div className="flex items-center gap-4">
                    {/* Time and Date column */}
                    <div className="text-right min-w-[90px]">
                      <div className="flex items-center gap-1.5 text-sm text-gray-500 justify-end mb-0.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{session.duration}</span>
                      </div>
                      <div className="text-sm text-gray-500">
                        {session.date}
                      </div>
                    </div>
                    
                    {/* Score badge */}
                    <div className={`px-4 py-1.5 rounded-full text-sm font-bold border min-w-[70px] text-center ${getScoreBadgeColor(session.score)}`}>
                      {session.score}%
                    </div>
                    
                    {/* View button */}
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => {
                        setSelectedSession(session);
                        setIsModalOpen(true);
                      }}
                      className="min-w-[70px] bg-gray-100 hover:bg-gray-200 border-gray-300"
                    >
                      View
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Session Detail Modal */}
        {selectedSession && (
          <SessionDetailModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            session={selectedSession}
            onPracticeAgain={() => router.push('/leads')}
          />
        )}
      </AppShell>
    </ProtectedRoute>
  );
}