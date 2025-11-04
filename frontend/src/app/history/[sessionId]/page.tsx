'use client';

/**
 * Session Detail Page
 *
 * Shows full transcript and detailed scores for a single session
 */

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ArrowLeft, MessageSquare, User, Bot } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useAuthStore } from '@/store/authStore';

interface TranscriptEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export default function SessionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;
  const { getToken } = useAuthStore();

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [scores, setScores] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSessionDetails();
  }, [sessionId]);

  const fetchSessionDetails = async () => {
    try {
      const token = await getToken();

      // Fetch transcript
      const transcriptResponse = await fetch(
        `http://localhost:8000/api/training/sessions/${sessionId}`,
        {
          headers: { 'Authorization': `Bearer ${token}` },
        }
      );

      if (transcriptResponse.ok) {
        const sessionData = await transcriptResponse.json();
        setTranscript(sessionData.transcript || []);
      }

      // Fetch scores
      const scoresResponse = await fetch(
        `http://localhost:8000/api/scoring/sessions/${sessionId}/scores`,
        {
          headers: { 'Authorization': `Bearer ${token}` },
        }
      );

      if (scoresResponse.ok) {
        const scoresData = await scoresResponse.json();
        setScores(scoresData);
      }
    } catch (error) {
      console.error('Error fetching session details:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-purple-600 mx-auto mb-4"></div>
            <p className="text-lg text-gray-700">Loading session details...</p>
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
        <div className="mb-6 flex items-center gap-4">
          <Button variant="outline" onClick={() => router.push('/history')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to History
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-800">Session Details</h1>
            <p className="text-gray-600">Review your conversation and performance</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Transcript */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  Conversation Transcript
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-[600px] overflow-y-auto">
                {transcript.length === 0 ? (
                  <p className="text-center text-gray-500 py-8">
                    No transcript available for this session
                  </p>
                ) : (
                  <div className="space-y-4">
                    {transcript.map((entry, idx) => (
                      <div
                        key={idx}
                        className={`flex gap-3 ${
                          entry.role === 'user' ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                            entry.role === 'user'
                              ? 'bg-blue-100 text-blue-600'
                              : 'bg-purple-100 text-purple-600'
                          }`}
                        >
                          {entry.role === 'user' ? (
                            <User className="w-4 h-4" />
                          ) : (
                            <Bot className="w-4 h-4" />
                          )}
                        </div>

                        <div
                          className={`flex-1 ${
                            entry.role === 'user' ? 'text-right' : ''
                          }`}
                        >
                          <div
                            className={`inline-block rounded-lg px-4 py-2 max-w-[80%] ${
                              entry.role === 'user'
                                ? 'bg-blue-100 text-gray-800'
                                : 'bg-gray-100 text-gray-800'
                            }`}
                          >
                            <p className="text-sm">{entry.content}</p>
                          </div>
                          <p className="text-xs text-gray-500 mt-1">
                            {formatTime(entry.timestamp)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Scores */}
          <div className="space-y-4">
            {scores && (
              <>
                {/* Overall Score */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-center">Overall Score</CardTitle>
                  </CardHeader>
                  <CardContent className="text-center">
                    <div className="text-5xl font-bold text-purple-600 mb-2">
                      {scores.scores.overall}
                    </div>
                    <Progress value={scores.scores.overall} className="h-3" />
                  </CardContent>
                </Card>

                {/* Score Breakdown */}
                <Card>
                  <CardHeader>
                    <CardTitle>Performance Metrics</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm font-medium">Tonality</span>
                        <span className="text-sm font-bold">{scores.scores.tonality}</span>
                      </div>
                      <Progress value={scores.scores.tonality} className="h-2" />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm font-medium">Pacing</span>
                        <span className="text-sm font-bold">{scores.scores.pacing}</span>
                      </div>
                      <Progress value={scores.scores.pacing} className="h-2" />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm font-medium">Objections</span>
                        <span className="text-sm font-bold">
                          {scores.scores.objection_handling}
                        </span>
                      </div>
                      <Progress value={scores.scores.objection_handling} className="h-2" />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm font-medium">Talk/Listen</span>
                        <span className="text-sm font-bold">
                          {scores.scores.talk_listen_ratio}
                        </span>
                      </div>
                      <Progress value={scores.scores.talk_listen_ratio} className="h-2" />
                    </div>
                  </CardContent>
                </Card>

                {/* Strengths */}
                {scores.strengths && scores.strengths.length > 0 && (
                  <Card className="bg-green-50 border-green-200">
                    <CardHeader>
                      <CardTitle className="text-green-800">Strengths</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-1">
                        {scores.strengths.map((strength: string, idx: number) => (
                          <li key={idx} className="text-sm text-gray-700">
                            ✓ {strength}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}

                {/* Improvements */}
                {scores.improvements && scores.improvements.length > 0 && (
                  <Card className="bg-orange-50 border-orange-200">
                    <CardHeader>
                      <CardTitle className="text-orange-800">Improvements</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-1">
                        {scores.improvements.map((improvement: string, idx: number) => (
                          <li key={idx} className="text-sm text-gray-700">
                            → {improvement}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
