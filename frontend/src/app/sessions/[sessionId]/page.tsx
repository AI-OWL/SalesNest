'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { PageHeader } from '@/components/ui/PageHeader';
import { ScoreHero, FeedbackCards } from '@/components/scoring';
import { Eye, Play, Calendar, Clock, Building2, User, Sparkles } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { useInvalidateTrainingDashboardOnScores } from '@/features/training/useInvalidateTrainingDashboardOnScores';
import type { SessionScores, ObjectionAnalysis } from '@/types';
import { PRACTICE_AGAIN_WITH_HATCH } from '@/lib/copy/humanize';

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

function getSessionTypeLabel(session: SessionData, lead: LeadData | null): 'Hatch' | 'Lead' {
  if (session.metadata?.mode === 'playground') return 'Hatch';
  if (!session.lead_id || (lead && lead.source === 'ai_practice')) return 'Hatch';
  return 'Lead';
}

const typeBadgeStyles: Record<'Hatch' | 'Lead', string> = {
  Hatch: 'bg-primary/10 text-primary border-primary/20',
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
              <div className="inline-block h-12 w-12 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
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
                onClick={() => router.push('/team')}
                className="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl font-bold text-sm transition-colors"
              >
                Back to team
              </button>
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  const sessionType = getSessionTypeLabel(session, lead);
  const customerName = lead
    ? `${lead.first_name} ${lead.last_name}`.trim() || lead.first_name || 'Hatch Persona'
    : 'Hatch Persona';
  const companyName = lead?.company_name || 'Hatch Practice';

  const strengths = scoreData?.strengths ?? session.strengths ?? [];
  const improvements = scoreData?.improvements ?? session.improvements ?? [];
  const nextSteps = scoreData?.next_steps ?? [];
  const feedback = session.feedback;

  const moduleTitle = session.metadata?.scenario_title?.trim() || 'Practice session';
  const durationMin =
    session.duration_seconds != null && session.duration_seconds > 0
      ? Math.max(1, Math.round(session.duration_seconds / 60))
      : null;

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="sn-scrollbar-none flex min-h-0 flex-1 flex-col overflow-y-auto">
          <PageHeader
            overline="Session detail"
            title={customerName}
            description={`${moduleTitle} · ${formatDate(session.created_at)}${durationMin != null ? ` · ${durationMin} min` : ''}`}
            backHref="/team"
            backLabel="Back to team"
            actions={
              <>
                <button
                  type="button"
                  className="btn-ghost inline-flex items-center gap-2 text-sn-xs font-semibold"
                  onClick={() => router.push(`/training/${sessionId}/transcript`)}
                >
                  <Eye className="h-4 w-4" />
                  View Transcript
                </button>
                <button
                  type="button"
                  className="btn-primary inline-flex items-center gap-2 text-sn-xs font-semibold"
                  onClick={() => router.push('/training#training-hub-practice')}
                >
                  <Play className="h-4 w-4" />
                  {PRACTICE_AGAIN_WITH_HATCH}
                </button>
              </>
            }
          />
          <div className="mx-auto w-full min-w-0 max-w-none space-y-6 px-4 pb-8 pt-0 sm:px-7">
          {/* Generating banner */}
          {isGeneratingScores && (
            <div className="flex items-center gap-3 rounded-xl bg-primary/10 border border-primary/30 px-4 py-3 text-primary">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-[color:color-mix(in_oklab\,var(--blue)_35%\,transparent)] border-t-[color:var(--blue)]" />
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
            onPracticeWithBot={() => router.push('/training#training-hub-practice')}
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
                  <p className="text-sn-xs text-muted-foreground font-medium">Type</p>
                  <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-sn-xs font-bold border ${typeBadgeStyles[sessionType]}`}>
                    {sessionType}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                  <Calendar className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sn-xs text-muted-foreground font-medium">Date</p>
                  <p className="text-sm font-bold text-foreground">{formatDate(session.created_at)}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sn-xs text-muted-foreground font-medium">Duration</p>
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
                  <p className="text-sn-xs text-muted-foreground font-medium">Company</p>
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
                  <h3 className="text-xs font-bold uppercase tracking-wide text-accent mb-1">Hatch Feedback</h3>
                  <p className="text-sm text-foreground leading-relaxed">{feedback}</p>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
