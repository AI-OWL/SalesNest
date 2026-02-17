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

        // Fetch session and scores in parallel (both only need sessionId)
        const [sessionResponse, scoresResponse] = await Promise.all([
          fetch(`${apiUrl}/api/training/sessions/${sessionId}`, {
            headers: { 'Authorization': `Bearer ${token}` },
          }),
          fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/scores`, {
            headers: { 'Authorization': `Bearer ${token}` },
          }),
        ]);

        if (!sessionResponse.ok) {
          throw new Error('Failed to fetch session');
        }

        const sessionData = await sessionResponse.json();
        setSession(sessionData);

        // Fetch lead data (needs session.lead_id, so must be sequential)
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

        // Process scores (already fetched in parallel above)
        try {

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
          <div className="flex items-center justify-center h-screen">
            <div className="text-center">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
              <p className="mt-4 text-foreground font-medium">Loading results...</p>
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
          <div className="flex items-center justify-center h-screen">
            <div className="text-center max-w-md bg-card rounded-2xl p-8 shadow-lg border border-border">
              <div className="text-red-500 text-5xl mb-4">⚠️</div>
              <h2 className="text-2xl font-bold text-foreground mb-4">Error Loading Results</h2>
              <p className="text-muted-foreground mb-6">{error || 'Session not found'}</p>
              <Button
                onClick={() => router.push('/training')}
                className="bg-primary hover:bg-primary-hover text-white"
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
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    }>
    <ProtectedRoute>
      <AppShell>
        <div className="bg-muted pb-12">{/* Added padding bottom */}
          {/* Header */}
          <div className="bg-card border-b border-border py-6 px-8">
            <div className="max-w-7xl mx-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => router.push('/training')}
                    className="rounded-full w-12 h-12 bg-primary hover:bg-primary-hover text-white"
                  >
                    <ArrowLeft className="w-6 h-6" />
                  </Button>
                  <div>
                    <h1 className="text-3xl font-bold text-primary">PRACTICE RESULTS</h1>
                    <p className="text-sm text-muted-foreground mt-1">
                      Training session with {customerName} at {companyName}
                    </p>
                  </div>
                </div>

                <Button
                  onClick={handleViewTranscript}
                  className="bg-primary hover:bg-primary-hover text-white flex items-center gap-2"
                >
                  <Eye className="w-4 h-4" />
                  View Transcript
                </Button>
              </div>

              {/* Progress Steps */}
              <div className="flex items-center gap-4 mt-6">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-sm font-bold">
                    ✓
                  </div>
                  <span className="text-sm font-medium text-foreground">Prep</span>
                </div>
                <div className="h-[2px] w-16 bg-primary"></div>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-sm font-bold">
                    ✓
                  </div>
                  <span className="text-sm font-medium text-foreground">Call</span>
                </div>
                <div className="h-[2px] w-16 bg-primary"></div>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-sm font-bold">
                    3
                  </div>
                  <span className="text-sm font-medium text-primary">Results</span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="max-w-7xl mx-auto px-8 py-8">
            {isGeneratingScores && (
              <div className="mb-6 flex items-center gap-3 rounded-lg bg-primary/10 border border-primary/30 px-4 py-3 text-primary">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span className="font-medium">Generating your scores…</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-6">
              {/* Left: Overall Performance */}
              <div className="bg-card rounded-2xl p-8 border border-border shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-foreground mb-6">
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
                        stroke="hsl(var(--border))"
                        strokeWidth="16"
                        fill="none"
                      />
                      {hasScores && (
                        <circle
                          cx="96"
                          cy="96"
                          r="88"
                          stroke="hsl(var(--primary))"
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
                          <span className="text-sm text-muted-foreground uppercase tracking-wide mt-1">
                            SCORE
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-4xl font-bold text-muted-foreground">—</span>
                          <span className="text-sm text-muted-foreground uppercase tracking-wide mt-1">
                            {isGeneratingScores ? 'Generating…' : 'Score'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {hasScores ? (
                    <span className="px-6 py-2 bg-muted rounded-full text-sm font-medium text-foreground">
                      {getScoreLabel(overallScore)}
                    </span>
                  ) : (
                    <span className="px-6 py-2 bg-muted rounded-full text-sm font-medium text-muted-foreground">
                      —
                    </span>
                  )}
                </div>
              </div>

              {/* Right: Score Breakdown */}
              <div className="bg-card rounded-2xl p-8 border border-border shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-foreground mb-6">
                  SCORE BREAKDOWN
                </h2>

                <div className="space-y-6">
                  {/* Tonality */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-foreground">
                        🎤 Tonality & Confidence
                      </span>
                      <span className="text-lg font-bold text-foreground">
                        {hasScores ? (scores?.tonality_confidence ?? 0) : '—'}
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${hasScores ? getBarColor(scores?.tonality_confidence ?? 0) : 'bg-border-strong'}`}
                        style={{ width: hasScores ? `${scores?.tonality_confidence ?? 0}%` : '0%' }}
                      />
                    </div>
                  </div>

                  {/* Pacing */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-foreground">
                        ⏱️ Pacing & Energy
                      </span>
                      <span className="text-lg font-bold text-foreground">
                        {hasScores ? (scores?.pacing_energy ?? 0) : '—'}
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${hasScores ? getBarColor(scores?.pacing_energy ?? 0) : 'bg-border-strong'}`}
                        style={{ width: hasScores ? `${scores?.pacing_energy ?? 0}%` : '0%' }}
                      />
                    </div>
                  </div>

                  {/* Objection Handling */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-foreground">
                        🎯 Objection Handling
                      </span>
                      <span className="text-lg font-bold text-foreground">
                        {hasScores ? (scores?.objection_handling ?? 0) : '—'}
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${hasScores ? getBarColor(scores?.objection_handling ?? 0) : 'bg-border-strong'}`}
                        style={{ width: hasScores ? `${scores?.objection_handling ?? 0}%` : '0%' }}
                      />
                    </div>
                  </div>

                  {/* Talk/Listen */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-foreground">
                        📊 Talk/Listen Balance
                      </span>
                      <span className="text-lg font-bold text-foreground">
                        {hasScores ? (scores?.talk_listen_balance ?? 0) : '—'}
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${hasScores ? getBarColor(scores?.talk_listen_balance ?? 0) : 'bg-border-strong'}`}
                        style={{ width: hasScores ? `${scores?.talk_listen_balance ?? 0}%` : '0%' }}
                      />
                    </div>
                  </div>

                  {/* Session Info */}
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Difficulty Level</p>
                      <p className="text-sm font-semibold text-foreground mt-1">Advanced</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Personality</p>
                      <p className="text-sm font-semibold text-foreground mt-1">Persona 1</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Strengths and Improvements */}
            <div className="grid grid-cols-2 gap-6 mt-6">
              {/* Strengths */}
              <div className="bg-card rounded-2xl p-8 border border-border shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-foreground mb-6">
                  STRENGTHS
                </h2>

                <div className="space-y-4">
                  <div className="bg-primary/10 rounded-xl p-4 border border-primary/10">
                    <h3 className="font-bold text-primary mb-2">Strength Point 1</h3>
                    <p className="text-sm text-foreground">Completed the training session</p>
                  </div>

                  <div className="bg-primary/10 rounded-xl p-4 border border-primary/10">
                    <h3 className="font-bold text-primary mb-2">Strength Point 2</h3>
                    <p className="text-sm text-foreground">Engaged with the AI persona effectively</p>
                  </div>
                </div>
              </div>

              {/* Areas for Improvement */}
              <div className="bg-card rounded-2xl p-8 border border-border shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-foreground mb-6">
                  AREAS FOR IMPROVEMENT
                </h2>

                <div className="space-y-4">
                  <div className="bg-orange-50 rounded-xl p-4 border border-orange-100">
                    <h3 className="font-bold text-orange-600 mb-2">Focus Area 1</h3>
                    <p className="text-sm text-foreground">Practice more to improve scores</p>
                  </div>

                  <div className="bg-orange-50 rounded-xl p-4 border border-orange-100">
                    <h3 className="font-bold text-orange-600 mb-2">Focus Area 2</h3>
                    <p className="text-sm text-foreground">Work on tonality and confidence</p>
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