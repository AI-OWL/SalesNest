'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { ScoreHero, FeedbackCards } from '@/components/scoring';
import { ArrowLeft, Eye, Play, Calendar, Clock, Building2, User, Sparkles } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { useInvalidateTrainingDashboardOnScores } from '@/features/training/useInvalidateTrainingDashboardOnScores';
import type { SessionScores, ObjectionAnalysis } from '@/types';

interface SessionData {
  id: string;
  user_id: string;
  persona_id?: string;
  lead_id?: string;
  session_type: string;
  status: string;
  created_at: string;
  updated_at: string;
  duration_seconds?: number;
  feedback?: string;
  strengths?: string[];
  improvements?: string[];
  metadata?: {
    mode?: string;
    scenario_title?: string;
  };
}

interface LeadData {
  id: string;
  first_name: string;
  last_name: string;
  company_name: string;
  job_title?: string;
  source?: string;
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

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getSessionTypeLabel(session: SessionData, lead: LeadData | null): 'AI' | 'Lead' {
  if (session.metadata?.mode === 'playground') return 'AI';
  if (!session.lead_id || (lead && lead.source === 'ai_practice')) return 'AI';
  return 'Lead';
}

const typeBadgeStyles: Record<'AI' | 'Lead', string> = {
  AI: 'bg-primary/10 text-primary border-primary/20',
  Lead: 'bg-muted text-foreground border-border',
};

export default function SessionDetailPage() {
  const router = useRouter();
  const routeParams = useParams();
  const sessionId = (routeParams?.sessionId as string) || '';

  const [session, setSession] = useState<SessionData | null>(null);
  const [lead, setLead] = useState<LeadData | null>(null);
  const [scoreData, setScoreData] = useState<ScoreData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingScores, setIsGeneratingScores] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scoreTriggeredRef = useRef(false);

  useInvalidateTrainingDashboardOnScores(sessionId, scoreData?.scores?.overall);

  useEffect(() => {
    scoreTriggeredRef.current = false;
  }, [sessionId]);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      if (!sessionId) {
        setError('No session ID provided');
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const [sessionRes, scoresRes] = await Promise.all([
          api.get<SessionData>(`/api/training/sessions/${sessionId}`, { timeoutMs: 45_000 }),
          api.get<{ status: string; scores?: ScoreData }>(`/api/scoring/sessions/${sessionId}/scores`, {
            timeoutMs: 45_000,
          }),
        ]);

        if (cancelled) return;

        if (sessionRes.error || !sessionRes.data) {
          throw new Error(sessionRes.error || 'Failed to fetch session');
        }

        const sessionData = sessionRes.data;
        setSession(sessionData);

        if (sessionData.lead_id) {
          const leadRes = await api.get<LeadData>(
            `/api/intelligence/leads/${sessionData.lead_id}`,
            { timeoutMs: 45_000 }
          );
          if (!cancelled && leadRes.data) setLead(leadRes.data);
        }

        if (scoresRes.data?.status === 'ready' && scoresRes.data.scores) {
          setScoreData(scoresRes.data.scores);
        } else if (scoresRes.data?.status === 'pending' && !scoreTriggeredRef.current) {
          scoreTriggeredRef.current = true;
          setIsGeneratingScores(true);
          void (async () => {
            try {
              const scoreRes = await api.post<ScoreData>(
                `/api/scoring/sessions/${sessionId}/score`,
                undefined,
                { timeoutMs: 120_000 }
              );
              if (!cancelled && scoreRes.data) setScoreData(scoreRes.data);
            } catch {
              console.error('Scoring failed');
            } finally {
              if (!cancelled) setIsGeneratingScores(false);
            }
          })();
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load session');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (isLoading) {
    return (
      <ProtectedRoute>
        <AppShell>
          <div className="flex items-center justify-center h-screen">
            <div className="text-center">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-2 border-muted-foreground/30 border-t-emerald-500" />
              <p className="mt-4 text-foreground font-medium">Loading session...</p>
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
              <h2 className="text-2xl font-bold text-foreground mb-4">Error Loading Session</h2>
              <p className="text-muted-foreground mb-6">{error || 'Session not found'}</p>
              <button
                onClick={() => router.push('/sessions')}
                className="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl font-bold text-sm transition-colors"
              >
                Back to Sessions
              </button>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  const sessionType = getSessionTypeLabel(session, lead);
  const customerName = lead
    ? `${lead.first_name} ${lead.last_name}`.trim() || lead.first_name || 'AI Persona'
    : 'AI Persona';
  const companyName = lead?.company_name || 'AI Practice';

  const strengths = scoreData?.strengths ?? session.strengths ?? [];
  const improvements = scoreData?.improvements ?? session.improvements ?? [];
  const nextSteps = scoreData?.next_steps ?? [];
  const feedback = session.feedback;

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 max-w-6xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <button
                onClick={() => router.push('/sessions')}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Sessions
              </button>
              <h1 className="text-2xl font-bold text-foreground tracking-tight">
                Session Details
              </h1>
              <p className="text-muted-foreground mt-1">
                {sessionType} session{customerName !== 'AI Persona' ? ` with ${customerName}` : ''} — {formatDate(session.created_at)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.push(`/training/${sessionId}/transcript`)}
                className="flex items-center gap-2 bg-card border border-border text-foreground px-4 py-2.5 rounded-xl font-bold text-sm
                  shadow-card transition-all duration-100 hover:shadow-card-hover"
              >
                <Eye className="w-4 h-4" />
                View Transcript
              </button>
              <button
                onClick={() => router.push('/training')}
                className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-bold text-sm
                  shadow-btn-3d transition-all duration-100 hover:brightness-110
                  active:shadow-btn-3d-active active:translate-y-[3px]"
              >
                <Play className="w-4 h-4" />
                Practice Again
              </button>
            </div>
          </div>

          {/* Generating banner */}
          {isGeneratingScores && (
            <div className="flex items-center gap-3 rounded-xl bg-primary/10 border border-primary/30 px-4 py-3 text-primary">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500/40 border-t-emerald-500" />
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
            strengths={strengths}
            improvements={improvements}
            nextSteps={nextSteps}
          />

          {/* Session Info Card */}
          <div className="bg-card rounded-2xl border border-border shadow-card p-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-foreground mb-5">
              Session Info
            </h2>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                  <User className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground font-medium">Type</p>
                  <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${typeBadgeStyles[sessionType]}`}>
                    {sessionType}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                  <Calendar className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground font-medium">Date</p>
                  <p className="text-sm font-bold text-foreground">{formatDate(session.created_at)}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground font-medium">Duration</p>
                  <p className="text-sm font-bold text-foreground">
                    {session.duration_seconds ? formatDuration(session.duration_seconds) : '—'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                  <Building2 className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground font-medium">Company</p>
                  <p className="text-sm font-bold text-foreground">{companyName}</p>
                </div>
              </div>
            </div>

            {/* AI Feedback */}
            {feedback && (
              <div className="rounded-xl bg-accent/10 border border-accent/20 p-4 flex gap-3">
                <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-accent" />
                </div>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-accent mb-1">AI Feedback</h3>
                  <p className="text-sm text-foreground leading-relaxed">{feedback}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
