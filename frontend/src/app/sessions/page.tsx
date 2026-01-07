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
  Plus
} from 'lucide-react';

export default function SessionsPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { summary, initialized, initialize } = useGamificationStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSession, setSelectedSession] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    if (user && !initialized) {
      initialize().catch(err => console.error('Failed to initialize gamification:', err));
    }
  }, [user, initialized, initialize]);

  // Mock sessions data
  const sessions = [
    { id: 1, title: 'Training Session Title', description: 'Excellent objection handling', duration: '12m 34s', date: 'Today', score: 100 },
    { id: 2, title: 'Training Session Title', description: 'Work on value proposition', duration: '12m 34s', date: 'Today', score: 75 },
    { id: 3, title: 'Training Session Title', description: 'Poor tonality and confidence', duration: '12m 34s', date: 'Today', score: 30 },
    { id: 4, title: 'Training Session Title', description: 'Excellent objection handling', duration: '12m 34s', date: 'Today', score: 100 },
    { id: 5, title: 'Training Session Title', description: 'Poor tonality and confidence', duration: '12m 34s', date: 'Today', score: 30 },
    { id: 6, title: 'Training Session Title', description: 'Poor tonality and confidence', duration: '12m 34s', date: 'Today', score: 30 },
    { id: 7, title: 'Training Session Title', description: 'Work on value proposition', duration: '12m 34s', date: 'Today', score: 65 },
    { id: 8, title: 'Training Session Title', description: 'Poor tonality and confidence', duration: '12m 34s', date: 'Today', score: 30 },
  ];

  const stats = {
    totalSessions: summary?.total_sessions ?? 34,
    avgScore: summary?.average_score ?? 85,
    rank: summary?.rank ?? 5,
    streak: summary?.streak_current ?? 7,
    totalTime: '23h 24m',
    thisWeek: 7,
    bestScore: 95
  };

  const getScoreBadgeColor = (score: number) => {
    if (score >= 90) return 'bg-green-100 text-green-700 border-green-300';
    if (score >= 70) return 'bg-yellow-100 text-yellow-700 border-yellow-300';
    return 'bg-red-100 text-red-700 border-red-300';
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 space-y-6">
          
          {/* Header with Stats */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-4xl font-bold text-foreground mb-2">Training Sessions</h1>
              <p className="text-muted-foreground">Review your practice history and performance</p>
            </div>
            
            {/* Stats Cards */}
            <div className="flex gap-4">
              <div className="px-6 py-3 bg-white border border-border rounded-md shadow-sm">
                <p className="text-xs font-medium text-muted-foreground mb-1">Total Practice Sessions</p>
                <p className="text-2xl font-bold text-foreground">{stats.totalSessions}</p>
              </div>

              <div className="px-6 py-3 bg-white border border-border rounded-md shadow-sm">
                <p className="text-xs font-medium text-muted-foreground mb-1">Avg Score</p>
                <p className="text-2xl font-bold text-foreground">
                  {stats.avgScore}
                  <span className="text-sm text-muted-foreground">/100</span>
                </p>
              </div>

              <div className="px-6 py-3 bg-white border border-border rounded-md shadow-sm">
                <p className="text-xs font-medium text-muted-foreground mb-1">Rank</p>
                <p className="text-2xl font-bold text-foreground">#{stats.rank}</p>
              </div>

              <div className="px-6 py-3 bg-white space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-foreground">Win Streak</p>
                  <p className="text-sm font-semibold text-foreground">{stats.streak} days</p>
                </div>
                <div className="w-32 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-rose-400 to-rose-600"
                    style={{ width: `${Math.min((stats.streak / 7) * 100, 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-4">
            <Card className="bg-white border border-border">
              <CardContent className="p-6">
                <p className="text-sm font-medium text-muted-foreground mb-2">Total Time</p>
                <p className="text-3xl font-bold text-foreground">{stats.totalTime}</p>
              </CardContent>
            </Card>

            <Card className="bg-white border border-border">
              <CardContent className="p-6">
                <p className="text-sm font-medium text-muted-foreground mb-2">This Week</p>
                <p className="text-3xl font-bold text-foreground">{stats.thisWeek}</p>
              </CardContent>
            </Card>

            <Card className="bg-white border border-border">
              <CardContent className="p-6">
                <p className="text-sm font-medium text-muted-foreground mb-2">Best Score</p>
                <p className="text-3xl font-bold text-foreground">{stats.bestScore}%</p>
              </CardContent>
            </Card>
          </div>

          {/* Sessions List Card */}
          <Card className="bg-white">
            <CardContent className="p-6">
              
              {/* Search and New Session Bar */}
              <div className="flex items-center gap-4 mb-6">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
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
                  className="bg-rose-600 hover:bg-rose-700 text-white"
                  onClick={() => router.push('/leads')}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  New Session
                </Button>
              </div>

              {/* Sessions List */}
              <div className="space-y-3">
                {sessions.map((session) => (
                  <div 
                    key={session.id}
                    className="flex items-center justify-between p-4 rounded-lg border border-border hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex-1">
                      <h3 className="font-semibold text-foreground mb-1">{session.title}</h3>
                      <p className="text-sm text-muted-foreground">{session.description}</p>
                    </div>
                    
                    <div className="flex items-center gap-6">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Clock className="w-4 h-4" />
                        <span>{session.duration}</span>
                      </div>
                      
                      <span className="text-sm text-muted-foreground min-w-[60px]">
                        {session.date}
                      </span>
                      
                      <span className={`px-3 py-1 rounded-full text-sm font-bold border ${getScoreBadgeColor(session.score)}`}>
                        {session.score}%
                      </span>
                      
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => {
                          setSelectedSession(session);
                          setIsModalOpen(true);
                        }}
                      >
                        View
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

            </CardContent>
          </Card>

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