'use client';

/**
 * Training Session Results Page
 *
 * Gamified score celebration screen with confetti and animations
 * Shows performance breakdown and next actions
 */

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import confetti from 'canvas-confetti';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Trophy, TrendingUp, Target, MessageSquare, BarChart3, Home, RotateCcw } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useAuthStore } from '@/store/authStore';

interface SessionScores {
  overall: number;
  tonality: number;
  pacing: number;
  objection_handling: number;
  talk_listen_ratio: number;
}

export default function ResultsPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;
  const { getToken } = useAuthStore();

  const [scores, setScores] = useState<SessionScores | null>(null);
  const [sessionData, setSessionData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [strengths, setStrengths] = useState<string[]>([]);
  const [improvements, setImprovements] = useState<string[]>([]);
  const [nextSteps, setNextSteps] = useState<string[]>([]);

  // Fetch scores on mount
  useEffect(() => {
    fetchScores();
  }, [sessionId]);

  // Trigger confetti when scores load
  useEffect(() => {
    if (scores && !loading) {
      // Delay to let page render
      const timer = setTimeout(() => {
        // Confetti burst
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
        });

        // Multiple bursts for high scores
        if (scores.overall >= 80) {
          setTimeout(() => {
            confetti({
              particleCount: 50,
              angle: 60,
              spread: 55,
              origin: { x: 0 },
            });
          }, 250);

          setTimeout(() => {
            confetti({
              particleCount: 50,
              angle: 120,
              spread: 55,
              origin: { x: 1 },
            });
          }, 400);
        }
      }, 300);

      return () => clearTimeout(timer);
    }
  }, [scores, loading]);

  const fetchScores = async () => {
    try {
      setLoading(true);

      const token = await getToken();

      // First, try to get existing scores
      let response = await fetch(`http://localhost:8000/api/scoring/sessions/${sessionId}/scores`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      // If no scores exist, generate them
      if (!response.ok) {
        response = await fetch(`http://localhost:8000/api/scoring/sessions/${sessionId}/score`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
      }

      if (!response.ok) {
        throw new Error('Failed to fetch scores');
      }

      const data = await response.json();

      setScores({
        overall: data.scores.overall,
        tonality: data.scores.tonality,
        pacing: data.scores.pacing,
        objection_handling: data.scores.objection_handling,
        talk_listen_ratio: data.scores.talk_listen_ratio,
      });

      setStrengths(data.strengths || []);
      setImprovements(data.improvements || []);
      setNextSteps(data.next_steps || []);

      // Set session data from metrics
      const metrics = data.metrics || {};
      setSessionData({
        duration: Math.round((metrics.duration_seconds || 0) / 60),
        turnCount: metrics.turn_count || 0,
        personaName: 'Sales Persona', // TODO: Fetch from session
        personaType: 'Training Session',
      });

    } catch (error) {
      console.error('Error fetching scores:', error);
      // Use mock data on error
      setScores({
        overall: 75,
        tonality: 80,
        pacing: 75,
        objection_handling: 70,
        talk_listen_ratio: 75,
      });
      setSessionData({
        duration: 10,
        turnCount: 20,
        personaName: 'Practice Session',
        personaType: 'Mock Data',
      });
    } finally {
      setLoading(false);
    }
  };

  // Get color based on score
  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-green-600';
    if (score >= 75) return 'text-blue-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  // Get feedback based on score
  const getOverallFeedback = (score: number) => {
    if (score >= 90) return { emoji: '🏆', title: 'Outstanding!', message: 'You absolutely crushed it!' };
    if (score >= 75) return { emoji: '🌟', title: 'Great Job!', message: 'Solid performance with room to grow' };
    if (score >= 60) return { emoji: '👍', title: 'Good Effort!', message: "You're on the right track" };
    return { emoji: '💪', title: 'Keep Practicing!', message: 'Every session makes you better' };
  };

  // Show loading state
  if (loading || !scores || !sessionData) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-orange-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-purple-600 mx-auto mb-4"></div>
            <p className="text-lg text-gray-700">Analyzing your performance...</p>
            <p className="text-sm text-gray-500 mt-2">This may take a few seconds</p>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  const feedback = getOverallFeedback(scores.overall);

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-orange-50 p-6">
        <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="text-8xl">{feedback.emoji}</div>
          <h1 className="text-4xl font-bold text-gray-800">{feedback.title}</h1>
          <p className="text-lg text-gray-600">{feedback.message}</p>
        </div>

        {/* Overall Score */}
        <Card className="border-4 border-purple-200 shadow-xl">
          <CardHeader className="text-center pb-2">
            <CardTitle className="text-2xl text-gray-700">Overall Score</CardTitle>
          </CardHeader>
          <CardContent className="text-center">
            <div className={`text-8xl font-bold ${getScoreColor(scores.overall)} mb-4`}>
              {scores.overall}
            </div>
            <Progress value={scores.overall} className="h-4" />
          </CardContent>
        </Card>

        {/* Score Breakdown */}
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5" />
              Performance Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Tonality */}
            <div>
              <div className="flex justify-between mb-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-purple-600" />
                  <span className="font-medium">Tonality & Confidence</span>
                </div>
                <span className={`font-bold ${getScoreColor(scores.tonality)}`}>
                  {scores.tonality}
                </span>
              </div>
              <Progress value={scores.tonality} className="h-2" />
            </div>

            {/* Pacing */}
            <div>
              <div className="flex justify-between mb-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  <span className="font-medium">Pacing & Energy</span>
                </div>
                <span className={`font-bold ${getScoreColor(scores.pacing)}`}>
                  {scores.pacing}
                </span>
              </div>
              <Progress value={scores.pacing} className="h-2" />
            </div>

            {/* Objection Handling */}
            <div>
              <div className="flex justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-green-600" />
                  <span className="font-medium">Objection Handling</span>
                </div>
                <span className={`font-bold ${getScoreColor(scores.objection_handling)}`}>
                  {scores.objection_handling}
                </span>
              </div>
              <Progress value={scores.objection_handling} className="h-2" />
            </div>

            {/* Talk/Listen Ratio */}
            <div>
              <div className="flex justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-orange-600" />
                  <span className="font-medium">Talk/Listen Balance</span>
                </div>
                <span className={`font-bold ${getScoreColor(scores.talk_listen_ratio)}`}>
                  {scores.talk_listen_ratio}
                </span>
              </div>
              <Progress value={scores.talk_listen_ratio} className="h-2" />
            </div>
          </CardContent>
        </Card>

        {/* AI Feedback Sections */}
        {strengths.length > 0 && (
          <Card className="bg-green-50 border-green-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-green-800">
                <Trophy className="w-5 h-5" />
                Key Strengths
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {strengths.map((strength, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-green-600">✓</span>
                    <span className="text-gray-700">{strength}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {improvements.length > 0 && (
          <Card className="bg-orange-50 border-orange-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-orange-800">
                <Target className="w-5 h-5" />
                Areas for Improvement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {improvements.map((improvement, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-orange-600">→</span>
                    <span className="text-gray-700">{improvement}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {nextSteps.length > 0 && (
          <Card className="bg-purple-50 border-purple-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-purple-800">
                <TrendingUp className="w-5 h-5" />
                Next Steps
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {nextSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-purple-600">{idx + 1}.</span>
                    <span className="text-gray-700">{step}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Session Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6 text-center">
              <div className="text-2xl font-bold text-purple-600">
                {sessionData.duration}m
              </div>
              <div className="text-sm text-gray-600">Duration</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6 text-center">
              <div className="text-2xl font-bold text-blue-600">
                {sessionData.turnCount}
              </div>
              <div className="text-sm text-gray-600">Turns</div>
            </CardContent>
          </Card>

          <Card className="col-span-2">
            <CardContent className="pt-6 text-center">
              <div className="text-lg font-bold text-gray-800">
                {sessionData.personaName}
              </div>
              <Badge variant="secondary">{sessionData.personaType}</Badge>
            </CardContent>
          </Card>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
          <Button
            variant="outline"
            size="lg"
            onClick={() => router.push(`/training/${sessionId}`)}
            className="gap-2"
          >
            <MessageSquare className="w-5 h-5" />
            View Transcript
          </Button>

          <Button
            size="lg"
            onClick={() => router.push('/training')}
            className="gap-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
          >
            <RotateCcw className="w-5 h-5" />
            Try Again
          </Button>

          <Button
            variant="secondary"
            size="lg"
            onClick={() => router.push('/')}
            className="gap-2"
          >
            <Home className="w-5 h-5" />
            Dashboard
          </Button>
        </div>

        {/* Motivational Footer */}
        <div className="text-center pt-6 pb-8">
          <p className="text-gray-600 text-sm">
            🚀 Keep practicing to level up your sales skills!
          </p>
        </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
