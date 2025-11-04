'use client';

/**
 * Team Dashboard Page
 *
 * Shows team leaderboard and performance overview
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Trophy, TrendingUp, Target, Zap, Medal } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

interface TeamMember {
  id: string;
  name: string;
  total_sessions: number;
  average_score: number;
  best_score: number;
  rank: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Mock data for now
    setTeamMembers([
      { id: '1', name: 'Sarah Johnson', total_sessions: 15, average_score: 87, best_score: 94, rank: 1 },
      { id: '2', name: 'Mike Chen', total_sessions: 12, average_score: 82, best_score: 91, rank: 2 },
      { id: '3', name: 'Alex Rodriguez', total_sessions: 18, average_score: 79, best_score: 88, rank: 3 },
      { id: '4', name: 'Jamie Taylor', total_sessions: 9, average_score: 75, best_score: 83, rank: 4 },
      { id: '5', name: 'Chris Park', total_sessions: 7, average_score: 71, best_score: 79, rank: 5 },
    ]);
    setLoading(false);
  }, []);

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Trophy className="w-6 h-6 text-yellow-500" />;
    if (rank === 2) return <Medal className="w-6 h-6 text-gray-400" />;
    if (rank === 3) return <Medal className="w-6 h-6 text-orange-600" />;
    return <span className="text-gray-600 font-bold">{rank}</span>;
  };

  const getRankBadge = (rank: number) => {
    if (rank === 1) return 'bg-yellow-100 text-yellow-800 border-yellow-300';
    if (rank === 2) return 'bg-gray-100 text-gray-800 border-gray-300';
    if (rank === 3) return 'bg-orange-100 text-orange-800 border-orange-300';
    return 'bg-white';
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-purple-600 mx-auto mb-4"></div>
            <p className="text-lg text-gray-700">Loading team dashboard...</p>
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
          <h1 className="text-4xl font-bold text-gray-800 mb-2">Team Dashboard</h1>
          <p className="text-gray-600">See how your team is performing and compete for the top spot!</p>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <Button
            size="lg"
            onClick={() => router.push('/training')}
            className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
          >
            <Zap className="w-5 h-5 mr-2" />
            Start Training
          </Button>

          <Button
            size="lg"
            variant="outline"
            onClick={() => router.push('/history')}
          >
            <TrendingUp className="w-5 h-5 mr-2" />
            My History
          </Button>

          <Button
            size="lg"
            variant="outline"
            onClick={() => router.push('/goals')}
          >
            <Target className="w-5 h-5 mr-2" />
            Set Goals
          </Button>
        </div>

        {/* Team Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="pt-6 text-center">
              <div className="text-3xl font-bold text-purple-600">{teamMembers.length}</div>
              <div className="text-sm text-gray-600">Team Members</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 text-center">
              <div className="text-3xl font-bold text-blue-600">
                {teamMembers.reduce((sum, m) => sum + m.total_sessions, 0)}
              </div>
              <div className="text-sm text-gray-600">Total Sessions</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 text-center">
              <div className="text-3xl font-bold text-green-600">
                {Math.round(
                  teamMembers.reduce((sum, m) => sum + m.average_score, 0) / teamMembers.length
                )}
              </div>
              <div className="text-sm text-gray-600">Team Average</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 text-center">
              <div className="text-3xl font-bold text-orange-600">
                {Math.max(...teamMembers.map(m => m.best_score))}
              </div>
              <div className="text-sm text-gray-600">Highest Score</div>
            </CardContent>
          </Card>
        </div>

        {/* Leaderboard */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <Trophy className="w-6 h-6 text-yellow-500" />
              Team Leaderboard
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {teamMembers.map((member) => (
                <div
                  key={member.id}
                  className={`flex items-center gap-4 p-4 rounded-lg border-2 ${getRankBadge(member.rank)} transition-all hover:shadow-md`}
                >
                  {/* Rank */}
                  <div className="w-12 flex justify-center">
                    {getRankIcon(member.rank)}
                  </div>

                  {/* Avatar */}
                  <Avatar className="w-12 h-12">
                    <AvatarFallback className="bg-gradient-to-br from-purple-500 to-pink-500 text-white font-bold">
                      {member.name.split(' ').map(n => n[0]).join('')}
                    </AvatarFallback>
                  </Avatar>

                  {/* Name & Stats */}
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg">{member.name}</h3>
                    <div className="flex items-center gap-4 text-sm text-gray-600">
                      <span>{member.total_sessions} sessions</span>
                      <span>•</span>
                      <span>Best: {member.best_score}</span>
                    </div>
                  </div>

                  {/* Average Score */}
                  <div className="text-center">
                    <div className="text-3xl font-bold text-purple-600">
                      {member.average_score}
                    </div>
                    <div className="text-xs text-gray-500">Average</div>
                  </div>

                  {/* Badge for top 3 */}
                  {member.rank <= 3 && (
                    <Badge className={member.rank === 1 ? 'bg-yellow-500' : member.rank === 2 ? 'bg-gray-400' : 'bg-orange-500'}>
                      Top {member.rank}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Motivational Footer */}
        <div className="mt-8 text-center">
          <p className="text-gray-600">
            🎯 Keep training to climb the leaderboard and improve your sales skills!
          </p>
        </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
