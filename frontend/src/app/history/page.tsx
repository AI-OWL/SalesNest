'use client';

/**
 * Session History Page
 *
 * Lists all past training sessions with scores and details
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Calendar, Clock, Eye } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useAuthStore } from '@/store/authStore';

interface TrainingSession {
  id: string;
  persona_id: string;
  status: string;
  started_at: string;
  ended_at?: string;
  duration_seconds?: number;
  overall_score?: number;
}

export default function HistoryPage() {
  const router = useRouter();
  const { getToken } = useAuthStore();
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const token = await getToken();

      const response = await fetch('http://localhost:8000/api/training/sessions', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setSessions(data);
      }
    } catch (error) {
      console.error('Error fetching sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds) return 'N/A';
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m`;
  };

  const getScoreColor = (score?: number) => {
    if (!score) return 'text-gray-400';
    if (score >= 90) return 'text-green-600';
    if (score >= 75) return 'text-blue-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getScoreBadge = (score?: number) => {
    if (!score) return { text: 'Pending', variant: 'outline' as const };
    if (score >= 90) return { text: 'Excellent', variant: 'default' as const };
    if (score >= 75) return { text: 'Good', variant: 'secondary' as const };
    if (score >= 60) return { text: 'Fair', variant: 'secondary' as const };
    return { text: 'Needs Work', variant: 'outline' as const };
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-purple-600 mx-auto mb-4"></div>
            <p className="text-lg text-gray-700">Loading your training history...</p>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-orange-50 p-6">
        <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">Training History</h1>
          <p className="text-gray-600">Review your past sessions and track your progress</p>
        </div>

        {/* Sessions List */}
        {sessions.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <div className="text-6xl mb-4">📚</div>
              <h3 className="text-2xl font-bold text-gray-700 mb-2">No sessions yet</h3>
              <p className="text-gray-600 mb-6">Start your first training session to see it here!</p>
              <Button onClick={() => router.push('/training')}>
                Start Training
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {sessions.map((session) => {
              const scoreBadge = getScoreBadge(session.overall_score);

              return (
                <Card
                  key={session.id}
                  className="hover:shadow-lg transition-shadow cursor-pointer"
                  onClick={() => router.push(`/history/${session.id}`)}
                >
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      {/* Left: Session Info */}
                      <div className="flex items-center gap-4 flex-1">
                        <Avatar className="w-12 h-12">
                          <AvatarFallback className="bg-gradient-to-br from-purple-500 to-pink-500 text-white">
                            AI
                          </AvatarFallback>
                        </Avatar>

                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-1">
                            <h3 className="font-semibold text-lg">Training Session</h3>
                            <Badge variant={scoreBadge.variant}>{scoreBadge.text}</Badge>
                            {session.status === 'in_progress' && (
                              <Badge variant="outline" className="bg-blue-50">In Progress</Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-4 text-sm text-gray-600">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              {formatDate(session.started_at)}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-4 h-4" />
                              {formatDuration(session.duration_seconds)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Score */}
                      <div className="flex items-center gap-6">
                        {session.overall_score !== undefined && (
                          <div className="text-center">
                            <div className={`text-4xl font-bold ${getScoreColor(session.overall_score)}`}>
                              {session.overall_score}
                            </div>
                            <div className="text-sm text-gray-500">Score</div>
                          </div>
                        )}

                        <Button variant="outline" size="sm" className="gap-2">
                          <Eye className="w-4 h-4" />
                          View Details
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Stats Summary */}
        {sessions.length > 0 && (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardContent className="pt-6 text-center">
                <div className="text-3xl font-bold text-purple-600">
                  {sessions.length}
                </div>
                <div className="text-sm text-gray-600">Total Sessions</div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 text-center">
                <div className="text-3xl font-bold text-blue-600">
                  {Math.round(
                    sessions
                      .filter(s => s.overall_score)
                      .reduce((sum, s) => sum + (s.overall_score || 0), 0) /
                    sessions.filter(s => s.overall_score).length || 0
                  )}
                </div>
                <div className="text-sm text-gray-600">Average Score</div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 text-center">
                <div className="text-3xl font-bold text-green-600">
                  <TrendingUp className="w-8 h-8 mx-auto" />
                </div>
                <div className="text-sm text-gray-600">Keep Improving!</div>
              </CardContent>
            </Card>
          </div>
        )}
        </div>
      </div>
    </ProtectedRoute>
  );
}
