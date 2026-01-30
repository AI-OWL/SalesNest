'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Eye } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

interface SessionData {
  id: string;
  user_id: string;
  persona_id: string;
  lead_id?: string;
  session_type: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface LeadData {
  id: string;
  first_name: string;
  last_name: string;
  company_name: string;
  job_title?: string;
}

interface ScoreData {
  tonality_confidence: number;
  pacing_energy: number;
  objection_handling: number;
  talk_listen_balance: number;
  overall_score: number;
}

export default function AIPracticeResultsPage({ params }: { params: { sessionId?: string } }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { getToken } = useAuthStore();
  
  // Get sessionId from either URL path params or query params
  const sessionId = params?.sessionId || searchParams.get('sessionId');
  const mode = searchParams.get('mode');
  
  const [session, setSession] = useState<SessionData | null>(null);
  const [lead, setLead] = useState<LeadData | null>(null);
  const [scores, setScores] = useState<ScoreData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingScores, setIsGeneratingScores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const scoreTriggeredRef = useRef(false);

  useEffect(() => {
    const fetchResultsData = async () => {
      if (!sessionId) {
        console.error(' No session ID provided');
        setError('No session ID provided');
        setIsLoading(false);
        return;
      }

      

      try {
        const token = await getToken();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

        // Fetch session data
        
        const sessionResponse = await fetch(`${apiUrl}/api/training/sessions/${sessionId}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        if (!sessionResponse.ok) {
          throw new Error('Failed to fetch session');
        }

        const sessionData = await sessionResponse.json();
        
        setSession(sessionData);

        // Fetch lead data if available
        if (sessionData.lead_id) {
          
          const leadResponse = await fetch(`${apiUrl}/api/intelligence/leads/${sessionData.lead_id}`, {
            headers: { 'Authorization': `Bearer ${token}` },
          });

          if (leadResponse.ok) {
            const leadData = await leadResponse.json();
            
            setLead(leadData);
          } else {
            console.warn(' Failed to fetch lead, status:', leadResponse.status);
          }
        } else {
          console.warn(' No lead_id in session data');
        }

        // Fetch scores (backend returns 200 with status "ready" or "pending" - no 404)
        try {
          console.log(' Fetching scores...');
          const scoresResponse = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/scores`, {
            headers: { 'Authorization': `Bearer ${token}` },
          });

          if (!scoresResponse.ok) {
            console.warn(' Scores request failed:', scoresResponse.status);
          } else {
            const data = await scoresResponse.json();
            const status = data?.status;
            const scoresData = data?.scores;

            if (status === 'ready' && scoresData) {
              const mappedScores = {
                overall_score: scoresData.scores?.overall || 0,
                tonality_confidence: scoresData.scores?.tonality || 0,
                pacing_energy: scoresData.scores?.pacing || 0,
                objection_handling: scoresData.scores?.objection_handling || 0,
                talk_listen_balance: scoresData.scores?.talk_listen_ratio || 0,
              };
              setScores(mappedScores);
            } else if (status === 'pending' && !scoreTriggeredRef.current) {
              // Scores not ready yet - trigger scoring once (avoid double POST)
              scoreTriggeredRef.current = true;
              setIsGeneratingScores(true);
              console.log(' Scores pending, triggering scoring...');

              try {
                const scoreResponse = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/score`, {
                  method: 'POST',
                  headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                  },
                });

                if (scoreResponse.ok) {
                  const newScores = await scoreResponse.json();
                  const mappedScores = {
                    overall_score: newScores.scores?.overall || 0,
                    tonality_confidence: newScores.scores?.tonality || 0,
                    pacing_energy: newScores.scores?.pacing || 0,
                    objection_handling: newScores.scores?.objection_handling || 0,
                    talk_listen_balance: newScores.scores?.talk_listen_ratio || 0,
                  };
                  setScores(mappedScores);
                } else {
                  const errorText = await scoreResponse.text();
                  console.error(' Scoring failed:', scoreResponse.status, errorText);
                }
              } catch (err) {
                console.error(' Scoring error:', err);
              } finally {
                setIsGeneratingScores(false);
              }
            }
          }
        } catch (err) {
          console.warn(' Scores error:', err);
        }

      } catch (err) {
        console.error(' Error fetching results:', err);
        setError(err instanceof Error ? err.message : 'Failed to load results');
      } finally {
        setIsLoading(false);
      }
    };

    fetchResultsData();
  }, [sessionId, getToken]);

  const handleViewTranscript = () => {
    if (sessionId) {
      router.push(`/training/${sessionId}/transcript`);
    }
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex items-center justify-center h-screen bg-[#F6F0FF]">
            <div className="text-center">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-[#8B5CF6]"></div>
              <p className="mt-4 text-gray-700 font-medium">Loading results...</p>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (error || !session) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex items-center justify-center h-screen bg-[#F6F0FF]">
            <div className="text-center max-w-md bg-white rounded-2xl p-8 shadow-lg border border-gray-200">
              <div className="text-red-500 text-5xl mb-4">⚠️</div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Error Loading Results</h2>
              <p className="text-gray-600 mb-6">{error || 'Session not found'}</p>
              <Button
                onClick={() => router.push('/training')}
                className="bg-[#8B5CF6] hover:bg-[#7C3AED] text-white"
              >
                Back to Training
              </Button>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  const customerName = lead 
    ? `${lead.first_name} ${lead.last_name}`.trim() || lead.first_name || 'Customer'
    : 'Customer';
  
  const companyName = lead?.company_name || 'Company';

  const hasScores = scores !== null;
  const overallScore = hasScores ? (scores?.overall_score ?? 0) : 0;
  const getScoreLabel = (score: number) => {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good Effort';
    if (score >= 40) return 'Needs Improvement';
    return 'Keep Practicing';
  };

  const getScoreColor = (score: number) => {
    if (score >= 70) return 'text-green-600';
    if (score >= 50) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getBarColor = (score: number) => {
    if (score >= 70) return 'bg-green-500';
    if (score >= 50) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600" />
      </div>
    }>
    <ProtectedRoute>
      <AppShell>
        <div className="bg-[#F6F0FF] pb-12">{/* Added padding bottom */}
          {/* Header */}
          <div className="bg-white border-b border-gray-200 py-6 px-8">
            <div className="max-w-7xl mx-auto">
              <div className="flex items-center justify-between">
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
                    <h1 className="text-3xl font-bold text-[#8B5CF6]">PRACTICE RESULTS</h1>
                    <p className="text-sm text-gray-600 mt-1">
                      Training session with {customerName} at {companyName}
                    </p>
                  </div>
                </div>

                <Button
                  onClick={handleViewTranscript}
                  className="bg-[#8B5CF6] hover:bg-[#7C3AED] text-white flex items-center gap-2"
                >
                  <Eye className="w-4 h-4" />
                  View Transcript
                </Button>
              </div>

              {/* Progress Steps */}
              <div className="flex items-center gap-4 mt-6">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#8B5CF6] flex items-center justify-center text-white text-sm font-bold">
                    ✓
                  </div>
                  <span className="text-sm font-medium text-gray-700">Prep</span>
                </div>
                <div className="h-[2px] w-16 bg-[#8B5CF6]"></div>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#8B5CF6] flex items-center justify-center text-white text-sm font-bold">
                    ✓
                  </div>
                  <span className="text-sm font-medium text-gray-700">Call</span>
                </div>
                <div className="h-[2px] w-16 bg-[#8B5CF6]"></div>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#8B5CF6] flex items-center justify-center text-white text-sm font-bold">
                    3
                  </div>
                  <span className="text-sm font-medium text-[#8B5CF6]">Results</span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="max-w-7xl mx-auto px-8 py-8">
            {isGeneratingScores && (
              <div className="mb-6 flex items-center gap-3 rounded-lg bg-[#EDE9FE] border border-[#8B5CF6]/30 px-4 py-3 text-[#5B21B6]">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#8B5CF6] border-t-transparent" />
                <span className="font-medium">Generating your scores…</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-6">
              {/* Left: Overall Performance */}
              <div className="bg-white rounded-2xl p-8 border border-gray-200 shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-700 mb-6">
                  OVERALL PERFORMANCE
                </h2>

                <div className="flex flex-col items-center">
                  {/* Circular Score */}
                  <div className="relative w-48 h-48 mb-6">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="96"
                        cy="96"
                        r="88"
                        stroke="#E5E7EB"
                        strokeWidth="16"
                        fill="none"
                      />
                      {hasScores && (
                        <circle
                          cx="96"
                          cy="96"
                          r="88"
                          stroke="#8B5CF6"
                          strokeWidth="16"
                          fill="none"
                          strokeDasharray={`${(overallScore / 100) * 552.64} 552.64`}
                          strokeLinecap="round"
                        />
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      {hasScores ? (
                        <>
                          <span className={`text-5xl font-bold ${getScoreColor(overallScore)}`}>
                            {overallScore}%
                          </span>
                          <span className="text-sm text-gray-500 uppercase tracking-wide mt-1">
                            SCORE
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-4xl font-bold text-gray-400">—</span>
                          <span className="text-sm text-gray-400 uppercase tracking-wide mt-1">
                            {isGeneratingScores ? 'Generating…' : 'Score'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {hasScores ? (
                    <span className="px-6 py-2 bg-gray-100 rounded-full text-sm font-medium text-gray-700">
                      {getScoreLabel(overallScore)}
                    </span>
                  ) : (
                    <span className="px-6 py-2 bg-gray-100 rounded-full text-sm font-medium text-gray-400">
                      —
                    </span>
                  )}
                </div>
              </div>

              {/* Right: Score Breakdown */}
              <div className="bg-white rounded-2xl p-8 border border-gray-200 shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-700 mb-6">
                  SCORE BREAKDOWN
                </h2>

                <div className="space-y-6">
                  {/* Tonality */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">
                        🎤 Tonality & Confidence
                      </span>
                      <span className="text-lg font-bold text-gray-900">
                        {hasScores ? (scores?.tonality_confidence ?? 0) : '—'}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${hasScores ? getBarColor(scores?.tonality_confidence ?? 0) : 'bg-gray-300'}`}
                        style={{ width: hasScores ? `${scores?.tonality_confidence ?? 0}%` : '0%' }}
                      />
                    </div>
                  </div>

                  {/* Pacing */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">
                        ⏱️ Pacing & Energy
                      </span>
                      <span className="text-lg font-bold text-gray-900">
                        {hasScores ? (scores?.pacing_energy ?? 0) : '—'}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${hasScores ? getBarColor(scores?.pacing_energy ?? 0) : 'bg-gray-300'}`}
                        style={{ width: hasScores ? `${scores?.pacing_energy ?? 0}%` : '0%' }}
                      />
                    </div>
                  </div>

                  {/* Objection Handling */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">
                        🎯 Objection Handling
                      </span>
                      <span className="text-lg font-bold text-gray-900">
                        {hasScores ? (scores?.objection_handling ?? 0) : '—'}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${hasScores ? getBarColor(scores?.objection_handling ?? 0) : 'bg-gray-300'}`}
                        style={{ width: hasScores ? `${scores?.objection_handling ?? 0}%` : '0%' }}
                      />
                    </div>
                  </div>

                  {/* Talk/Listen */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">
                        📊 Talk/Listen Balance
                      </span>
                      <span className="text-lg font-bold text-gray-900">
                        {hasScores ? (scores?.talk_listen_balance ?? 0) : '—'}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${hasScores ? getBarColor(scores?.talk_listen_balance ?? 0) : 'bg-gray-300'}`}
                        style={{ width: hasScores ? `${scores?.talk_listen_balance ?? 0}%` : '0%' }}
                      />
                    </div>
                  </div>

                  {/* Session Info */}
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-200">
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Difficulty Level</p>
                      <p className="text-sm font-semibold text-gray-900 mt-1">Advanced</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Personality</p>
                      <p className="text-sm font-semibold text-gray-900 mt-1">Persona 1</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Strengths and Improvements */}
            <div className="grid grid-cols-2 gap-6 mt-6">
              {/* Strengths */}
              <div className="bg-white rounded-2xl p-8 border border-gray-200 shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-700 mb-6">
                  STRENGTHS
                </h2>

                <div className="space-y-4">
                  <div className="bg-purple-50 rounded-xl p-4 border border-purple-100">
                    <h3 className="font-bold text-[#7C3AED] mb-2">Strength Point 1</h3>
                    <p className="text-sm text-gray-700">Completed the training session</p>
                  </div>

                  <div className="bg-purple-50 rounded-xl p-4 border border-purple-100">
                    <h3 className="font-bold text-[#7C3AED] mb-2">Strength Point 2</h3>
                    <p className="text-sm text-gray-700">Engaged with the AI persona effectively</p>
                  </div>
                </div>
              </div>

              {/* Areas for Improvement */}
              <div className="bg-white rounded-2xl p-8 border border-gray-200 shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-700 mb-6">
                  AREAS FOR IMPROVEMENT
                </h2>

                <div className="space-y-4">
                  <div className="bg-orange-50 rounded-xl p-4 border border-orange-100">
                    <h3 className="font-bold text-orange-600 mb-2">Focus Area 1</h3>
                    <p className="text-sm text-gray-700">Practice more to improve scores</p>
                  </div>

                  <div className="bg-orange-50 rounded-xl p-4 border border-orange-100">
                    <h3 className="font-bold text-orange-600 mb-2">Focus Area 2</h3>
                    <p className="text-sm text-gray-700">Work on tonality and confidence</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
    </Suspense>
  );
}