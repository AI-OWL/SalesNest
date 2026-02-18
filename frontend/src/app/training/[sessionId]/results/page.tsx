'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Eye } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import type { SessionScores, ObjectionAnalysis } from '@/types';
import { ScoreHero } from './ScoreHero';
import { FeedbackCards } from './FeedbackCards';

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
  session_id: string;
  scores: SessionScores;
  objections?: ObjectionAnalysis;
  strengths: string[];
  improvements: string[];
  next_steps: string[];
  xp_awarded?: number;
  metrics?: Record<string, unknown>;
}

export default function AIPracticeResultsPage({ params }: { params: { sessionId?: string } }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const sessionId = params?.sessionId || searchParams.get('sessionId');

  const [session, setSession] = useState<SessionData | null>(null);
  const [lead, setLead] = useState<LeadData | null>(null);
  const [scoreData, setScoreData] = useState<ScoreData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingScores, setIsGeneratingScores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scoreTriggeredRef = useRef(false);

  useEffect(() => {
    const fetchResultsData = async () => {
      if (!sessionId) {
        setError('No session ID provided');
        setIsLoading(false);
        return;
      }

      try {
        // Fetch session and scores in parallel
        const [sessionRes, scoresRes] = await Promise.all([
          api.get<SessionData>(`/api/training/sessions/${sessionId}`),
          api.get<{ status: string; scores?: ScoreData }>(`/api/scoring/sessions/${sessionId}/scores`),
        ]);

        if (sessionRes.error || !sessionRes.data) {
          throw new Error(sessionRes.error || 'Failed to fetch session');
        }

        const sessionData = sessionRes.data;
        setSession(sessionData);

        // Fetch lead data (needs session.lead_id)
        if (sessionData.lead_id) {
          const leadRes = await api.get<LeadData>(`/api/intelligence/leads/${sessionData.lead_id}`);
          if (leadRes.data) setLead(leadRes.data);
        }

        // Process scores
        if (scoresRes.data?.status === 'ready' && scoresRes.data.scores) {
          setScoreData(scoresRes.data.scores);
        } else if (scoresRes.data?.status === 'pending' && !scoreTriggeredRef.current) {
          scoreTriggeredRef.current = true;
          setIsGeneratingScores(true);
          try {
            const scoreRes = await api.post<ScoreData>(`/api/scoring/sessions/${sessionId}/score`);
            if (scoreRes.data) setScoreData(scoreRes.data);
          } catch (err) {
            console.error('Scoring error:', err);
          } finally {
            setIsGeneratingScores(false);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load results');
      } finally {
        setIsLoading(false);
      }
    };

    fetchResultsData();
  }, [sessionId]);

  if (isLoading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex items-center justify-center h-screen">
            <div className="text-center">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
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
            <div className="text-center max-w-md bg-card rounded-2xl p-8 shadow-card border border-border">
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

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    }>
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 max-w-6xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <button
                onClick={() => router.push('/training')}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Training
              </button>
              <h1 className="text-2xl font-bold text-foreground tracking-tight">
                Practice Results
              </h1>
              <p className="text-muted-foreground mt-1">
                Training session with {customerName} at {companyName}
              </p>
            </div>
            <button
              onClick={() => router.push(`/training/${sessionId}/transcript`)}
              className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-bold text-sm
                shadow-btn-3d transition-all duration-100 hover:brightness-110
                active:shadow-btn-3d-active active:translate-y-[3px]"
            >
              <Eye className="w-4 h-4" />
              View Transcript
            </button>
          </div>

          {/* Generating banner */}
          {isGeneratingScores && (
            <div className="flex items-center gap-3 rounded-xl bg-primary/10 border border-primary/30 px-4 py-3 text-primary">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <span className="font-medium">Generating your scores…</span>
            </div>
          )}

          {/* Score hero */}
          <ScoreHero
            scores={scoreData?.scores ?? null}
            xpAwarded={scoreData?.xp_awarded}
            objections={scoreData?.objections}
            isGenerating={isGeneratingScores}
          />

          {/* Feedback cards */}
          <FeedbackCards
            strengths={scoreData?.strengths ?? []}
            improvements={scoreData?.improvements ?? []}
            nextSteps={scoreData?.next_steps ?? []}
          />
        </div>
      </AppShell>
    </ProtectedRoute>
    </Suspense>
  );
}
