'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DetailedSessionScore } from '@/types';
import {
  ArrowLeft,
  ChevronRight,
  Eye,
  Mic,
  Timer,
  MessageSquare,
  BarChart2,
  Sparkles,
  Loader2,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// Score category config matching backend format
const scoreCategories = [
  { key: 'tonality' as const, label: 'Tonality & Confidence', icon: Mic },
  { key: 'pacing' as const, label: 'Pacing & Energy', icon: Timer },
  { key: 'objection_handling' as const, label: 'Objection Handling', icon: MessageSquare },
  { key: 'talk_listen_ratio' as const, label: 'Talk/Listen Balance', icon: BarChart2 },
];

function getScoreColor(score: number): string {
  if (score >= 80) return 'text-green-500';
  if (score >= 60) return 'text-amber-500';
  return 'text-red-500';
}

function getScoreLabel(score: number): string {
  if (score >= 90) return 'Excellent';
  if (score >= 80) return 'Very Good';
  if (score >= 70) return 'Good';
  if (score >= 60) return 'Fair';
  return 'Needs Work';
}

function getProgressColor(score: number): string {
  if (score >= 80) return 'bg-green-500';
  if (score >= 60) return 'bg-yellow-500';
  return 'bg-orange-500';
}

export default function PracticeResultsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scores, setScores] = useState<DetailedSessionScore | null>(null);

  // Get session info from URL params or state
  const sessionId = searchParams.get('sessionId');
  const personaName = searchParams.get('persona') || 'AI Practice';
  const leadName = searchParams.get('lead') || 'Sarah Johnson';
  const company = searchParams.get('company') || 'TechCorp Inc.';

  // Fetch scores from backend
  useEffect(() => {
    const fetchScores = async () => {
      if (!sessionId) {
        // If no session ID, use mock data for demo
        setIsLoading(false);
        setScores({
          session_id: 'mock-session-123',
          scores: {
            overall: 75,
            tonality: 65,
            pacing: 80,
            objection_handling: 100,
            talk_listen_ratio: 68,
          },
          strengths: [
            'Successfully addressed pricing concerns with ROI data and case studies',
            'Adapted communication style to match expressive personality effectively',
          ],
          improvements: [
            'Consider using more direct closing questions when dealing with expressive buyers',
            'Strengthen understanding of Enterprise Software technical features for deeper conversations',
          ],
          next_steps: [
            'Practice handling budget objections with concrete ROI examples',
            'Review product documentation for technical feature details',
          ],
          objections: [
            {
              total_raised: 3,
              total_overcome: 2,
              details: [
                { type: 'Price too high', raised: true, overcome: true },
                { type: 'Need to think about it', raised: true, overcome: true },
                { type: 'Budget constraints', raised: true, overcome: false },
              ],
            },
          ],
          metrics: {
            duration_seconds: 180,
            words_spoken: 450,
            talk_time_seconds: 120,
            listen_time_seconds: 60,
          },
        });
        return;
      }

      try {
        setIsLoading(true);
        setError(null);

        // Replace with your actual API endpoint
        const response = await fetch(`/api/sessions/${sessionId}/scores`);
        
        if (!response.ok) {
          throw new Error('Failed to fetch scores');
        }

        const data = await response.json();
        setScores(data);
      } catch (err) {
        console.error('Error fetching scores:', err);
        setError(err instanceof Error ? err.message : 'Failed to load results');
      } finally {
        setIsLoading(false);
      }
    };

    fetchScores();
  }, [sessionId]);

  const handlePracticeAgain = () => {
    router.push('/ai-practice');
  };

  const handleViewTranscript = () => {
    // TODO: Implement transcript view
    console.log('View transcript for session:', sessionId);
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex-1 overflow-y-auto px-8 py-8 bg-[#F6F0FF]">
          
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/training')}
                className="rounded-full w-12 h-12 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white"
              >
                <ArrowLeft className="w-6 h-6" />
              </Button>

              <div>
                <h1 className="text-3xl font-bold text-[#8B5CF6] tracking-wide">
                  PRACTICE RESULTS
                </h1>
                <p className="text-sm text-gray-600 mt-1">
                  Training session with {leadName} at {company}
                </p>
              </div>
            </div>

            {/* View Transcript Button */}
            <Button 
              onClick={handleViewTranscript}
              className="bg-[#8B5CF6] hover:bg-[#7C3AED] text-white rounded-full px-6 gap-2"
            >
              <Eye className="w-4 h-4" />
              View Transcript
            </Button>
          </div>

          {/* Progress Steps */}
          <div className="flex items-center justify-center gap-8 mb-8">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#8B5CF6] text-white flex items-center justify-center font-bold">
                ✓
              </div>
              <span className="font-semibold text-[#8B5CF6]">Prep</span>
            </div>

            <div className="h-px w-16 bg-[#8B5CF6]" />

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#8B5CF6] text-white flex items-center justify-center font-bold">
                ✓
              </div>
              <span className="font-semibold text-[#8B5CF6]">Call</span>
            </div>

            <div className="h-px w-16 bg-[#8B5CF6]" />

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#8B5CF6] text-white flex items-center justify-center font-bold">
                ✓
              </div>
              <span className="font-semibold text-[#8B5CF6]">Results</span>
            </div>
          </div>

          {/* Loading State */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-24">
              <Loader2 className="w-16 h-16 text-[#8B5CF6] animate-spin mb-4" />
              <h3 className="font-semibold text-gray-900 text-lg mb-1">Analyzing Your Call</h3>
              <p className="text-sm text-gray-600 text-center">
                AI is reviewing your transcript and audio for detailed feedback...
              </p>
            </div>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center py-24">
              <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
              <h3 className="font-semibold text-gray-900 text-lg mb-1">Analysis Failed</h3>
              <p className="text-sm text-gray-600 text-center mb-4">{error}</p>
              <Button 
                onClick={() => window.location.reload()}
                className="bg-[#8B5CF6] hover:bg-[#7C3AED] text-white"
              >
                Try Again
              </Button>
            </div>
          )}

          {/* Results */}
          {scores && !isLoading && !error && (
            <>
              {/* Main Results Card */}
              <div className="bg-white rounded-[24px] p-8 border border-[#8B5CF6] mb-6">
                <div className="grid grid-cols-2 gap-8">
                  
                  {/* Left: Overall Performance */}
                  <div className="flex flex-col items-center">
                    <h2 className="text-lg font-bold text-gray-900 mb-6">
                      OVERALL PERFORMANCE
                    </h2>

                    {/* Circular Progress */}
                    <div className="relative w-48 h-48 mb-4">
                      <svg className="w-full h-full transform -rotate-90">
                        <circle
                          cx="96"
                          cy="96"
                          r="88"
                          stroke="#E9D5FF"
                          strokeWidth="16"
                          fill="none"
                        />
                        <circle
                          cx="96"
                          cy="96"
                          r="88"
                          stroke="#8B5CF6"
                          strokeWidth="16"
                          fill="none"
                          strokeDasharray={`${(scores.scores.overall / 100) * 553} 553`}
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-5xl font-bold text-[#8B5CF6]">
                          {scores.scores.overall}%
                        </span>
                        <span className="text-sm text-gray-500 uppercase">Score</span>
                      </div>
                    </div>

                    <div className="px-6 py-2 border-2 border-gray-300 rounded-full text-sm font-medium text-gray-700">
                      {getScoreLabel(scores.scores.overall)}
                    </div>
                  </div>

                  {/* Right: Score Breakdown */}
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 mb-6">
                      SCORE BREAKDOWN
                    </h2>

                    <div className="space-y-4">
                      {scoreCategories.map(({ key, label, icon: Icon }) => {
                        const score = scores.scores[key as keyof typeof scores.scores];
                        const maxScore = 25; // All scores out of 25
                        const numericScore = typeof score === 'number' ? score : 0;
                        
                        return (
                          <div key={key}>
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <Icon className="w-4 h-4 text-gray-600" />
                                <span className="text-sm text-gray-700">{label}</span>
                              </div>
                              <span className="text-sm font-semibold text-gray-900">
                                {Math.round((numericScore / 100) * maxScore)}
                              </span>
                            </div>
                            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                              <div
                                className={cn('h-full', getProgressColor(numericScore))}
                                style={{ width: `${numericScore}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Difficulty & Personality */}
                    <div className="flex items-center gap-8 mt-6 pt-6 border-t border-gray-200">
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Difficulty Level</p>
                        <p className="text-sm font-semibold text-gray-900">Advanced</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Personality</p>
                        <p className="text-sm font-semibold text-gray-900">{personaName}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Strengths & Improvements */}
              <div className="grid grid-cols-2 gap-6 mb-6">
                
                {/* Strengths */}
                <div className="bg-white rounded-[24px] p-6 border border-[#8B5CF6]">
                  <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                    STRENGTHS
                  </h2>
                  <div className="space-y-3">
                    {scores.strengths.map((strength, index) => (
                      <div key={index} className="flex items-start gap-2">
                        <span className="text-green-500 mt-1">•</span>
                        <p className="text-sm text-gray-700 leading-relaxed">
                          {strength}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Areas for Improvement */}
                <div className="bg-white rounded-[24px] p-6 border border-[#8B5CF6]">
                  <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-amber-500" />
                    AREAS FOR IMPROVEMENT
                  </h2>
                  <div className="space-y-3">
                    {scores.improvements.map((improvement, index) => (
                      <div key={index} className="bg-[#FEF3C7] rounded-xl p-4">
                        <p className="text-sm text-gray-700 leading-relaxed">
                          {improvement}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* AI Feedback / Next Steps */}
              {scores.next_steps && scores.next_steps.length > 0 && (
                <div className="bg-[#E0F2FE] rounded-[24px] p-6 mb-6">
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles className="w-5 h-5 text-[#0284C7]" />
                    <h2 className="text-lg font-bold text-gray-900">
                      AI FEEDBACK & NEXT STEPS
                    </h2>
                  </div>
                  <ul className="space-y-2">
                    {scores.next_steps.map((step, index) => (
                      <li key={index} className="flex items-start gap-2 text-sm text-gray-700">
                        <span className="text-[#0284C7] font-semibold mt-0.5">{index + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Practice Again Button */}
              <div className="flex justify-center">
                <button
                  onClick={handlePracticeAgain}
                  className="h-16 px-12 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] text-white font-bold text-lg flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-transform shadow-lg shadow-purple-500/30"
                >
                  PRACTICE AGAIN
                  <ChevronRight className="w-6 h-6" />
                </button>
              </div>
            </>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}