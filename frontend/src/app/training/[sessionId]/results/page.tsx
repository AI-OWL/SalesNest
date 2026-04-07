'use client';

import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { BackButton } from '@/components/navigation/BackButton';
import { Button } from '@/components/ui/button';
import { RotateCw, ChevronDown, ChevronUp, User, Bot, Download, Sparkles } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { postSessionMicroInsight } from '@/features/analytics/api';
import { useAuthStore } from '@/store/authStore';
import { normalizeBig5To100 } from '@/lib/big5Display';
import { useGamificationStore } from '@/store/gamificationStore';
import { useInvalidateTrainingDashboardOnScores } from '@/features/training/useInvalidateTrainingDashboardOnScores';
import type { SessionScores, ObjectionAnalysis } from '@/types';

// ── Types ─────────────────────────────────────────────────────────────────────

interface SessionData {
  id: string;
  user_id: string;
  persona_id: string;
  lead_id?: string;
  session_type: string;
  status: string;
  created_at: string;
  metadata?: {
    flow?: string;
    mode?: string;
    scenario_title?: string;
    scenario_id?: string;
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

interface PersonaData {
  id: string;
  name: string;
  disc_type?: string;
  personality_type_16?: string;
  persona_cluster?: string;
  tone?: string;
  background?: string;
  big5_traits?: Record<string, number>;
}

interface UserTurnCoaching {
  user_said: string;
  what_was_wrong?: string;
  better_approach?: string;
  /** @deprecated API may still return this instead of better_approach */
  coaching?: string;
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

interface TranscriptMessage {
  speaker: 'user' | 'ai';
  text: string;
  timestamp: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const SCORE_META: { key: keyof SessionScores; label: string; color: string }[] = [
  { key: 'tonality',          label: 'Tonality',          color: '#3B82F6' },
  { key: 'pacing',            label: 'Pacing',            color: '#0D9488' },
  { key: 'objection_handling',label: 'Objection Handling',color: '#E53935' },
  { key: 'talk_listen_ratio', label: 'Talk/Listen Ratio', color: '#22C55E' },
  { key: 'overall',           label: 'Overall Score',     color: '#F59E0B' },
];

function scoreTier(s: number) {
  if (s >= 80) return { label: 'Excellent',     color: '#22C55E' };
  if (s >= 65) return { label: 'Good',          color: '#3B82F6' };
  if (s >= 50) return { label: 'Developing',    color: '#F59E0B' };
  return           { label: 'Needs Practice',  color: '#E53935' };
}

function fmt(ts: string) {
  try {
    return new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch { return ts; }
}

/** Normalize for fuzzy match between transcript lines and coaching quotes */
function normText(s: string) {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Map transcript message index → coaching row (one-to-one greedy match by overlap).
 */
function coachingByTranscriptIndex(
  transcript: TranscriptMessage[],
  coaching: UserTurnCoaching[],
): Map<number, UserTurnCoaching> {
  const out = new Map<number, UserTurnCoaching>();
  const usedCoach = new Set<number>();
  transcript.forEach((msg, i) => {
    if (msg.speaker !== 'user') return;
    const t = normText(msg.text);
    if (!t) return;
    let bestJ = -1;
    let bestScore = 0;
    coaching.forEach((c, j) => {
      if (usedCoach.has(j)) return;
      const u = normText(c.user_said);
      if (!u) return;
      const score =
        t === u
          ? 4
          : t.includes(u) || u.includes(t)
            ? 3
            : t.length >= 12 && u.length >= 12 && t.slice(0, 14) === u.slice(0, 14)
              ? 2
              : 0;
      if (score > bestScore) {
        bestScore = score;
        bestJ = j;
      }
    });
    if (bestJ >= 0 && bestScore >= 2) {
      usedCoach.add(bestJ);
      out.set(i, coaching[bestJ]);
    }
  });
  return out;
}

function coachingTip(row: UserTurnCoaching) {
  const wrong = row.what_was_wrong?.trim();
  const better = row.better_approach?.trim();
  const legacyTip = row.coaching?.trim();
  const improved = better || (!wrong && legacyTip ? legacyTip : '');
  return { wrong, improved };
}

function CoachingSuggestionBlock({ row, compact }: { row: UserTurnCoaching; compact?: boolean }) {
  const { wrong, improved } = coachingTip(row);
  if (!wrong && !improved) return null;
  return (
    <div
      className={`rounded-xl border text-left ${compact ? 'mt-2 px-3 py-2' : 'mt-3 px-3 py-3'}`}
      style={{
        background: 'rgba(59,130,246,0.08)',
        borderColor: 'rgba(59,130,246,0.25)',
      }}
    >
      <div className="flex items-center gap-2 mb-1.5">
        <Sparkles className="w-3.5 h-3.5 shrink-0 text-sky-400" />
        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300/90">
          Veteran rep suggestion
        </span>
      </div>
      {wrong ? (
        <p className={`text-muted-foreground ${compact ? 'text-xs' : 'text-sm'} leading-relaxed mb-2`}>
          <span className="font-semibold text-foreground/90">Why tighten this: </span>
          {wrong}
        </p>
      ) : null}
      {improved ? (
        <p className={`text-foreground ${compact ? 'text-xs' : 'text-sm'} leading-relaxed`}>
          <span className="font-semibold text-emerald-400">Try saying: </span>
          <span className="italic">&ldquo;{improved}&rdquo;</span>
        </p>
      ) : null}
    </div>
  );
}

// ── Radar (spider) chart ──────────────────────────────────────────────────────

function RadarChart({ scores }: { scores: SessionScores }) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const R = 100;
  const keys = SCORE_META.filter(m => m.key !== 'overall');
  const n = keys.length;

  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, r: number) => ({
    x: cx + r * Math.cos(angle(i)),
    y: cy + r * Math.sin(angle(i)),
  });

  const scorePolygon = keys
    .map((m, i) => {
      const val = (scores[m.key] ?? 0) / 100;
      const p = pt(i, R * Math.max(val, 0.05));
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const rings = [20, 40, 60, 80, 100];

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {/* Background rings */}
      {rings.map(r => {
        const pts = keys.map((_, i) => {
          const p = pt(i, (R * r) / 100);
          return `${p.x},${p.y}`;
        }).join(' ');
        return (
          <polygon key={r} points={pts}
            fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        );
      })}

      {/* Axes */}
      {keys.map((_, i) => {
        const p = pt(i, R);
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y}
          stroke="rgba(255,255,255,0.1)" strokeWidth="1" />;
      })}

      {/* Score polygon */}
      <polygon points={scorePolygon}
        fill="rgba(229,57,53,0.18)"
        stroke="#E53935"
        strokeWidth="2"
        strokeLinejoin="round" />

      {/* Score dots */}
      {keys.map((m, i) => {
        const val = (scores[m.key] ?? 0) / 100;
        const p = pt(i, R * Math.max(val, 0.05));
        return <circle key={i} cx={p.x} cy={p.y} r={4}
          fill="#E53935" stroke="#fff" strokeWidth="1.5" />;
      })}

      {/* Labels */}
      {keys.map((m, i) => {
        const p = pt(i, R + 22);
        const isLeft  = p.x < cx - 5;
        const isRight = p.x > cx + 5;
        const anchor = isLeft ? 'end' : isRight ? 'start' : 'middle';
        return (
          <text key={i} x={p.x} y={p.y + 4}
            textAnchor={anchor}
            fontSize="10" fontWeight="600"
            fill="rgba(255,255,255,0.6)">
            {m.label}
          </text>
        );
      })}

      {/* Centre overall */}
      <text x={cx} y={cy - 8} textAnchor="middle" fontSize="22" fontWeight="800" fill="#F59E0B">
        {Math.round(scores.overall ?? 0)}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="9" fontWeight="600" fill="rgba(255,255,255,0.45)">
        OVERALL
      </text>
    </svg>
  );
}

// ── Score bar ─────────────────────────────────────────────────────────────────

function ScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
  const tier = scoreTier(value);
  return (
    <div className="flex items-center gap-4">
      <div className="w-36 text-xs font-semibold truncate" style={{ color: 'hsl(var(--foreground))' }}>{label}</div>
      <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: 'hsl(var(--muted))' }}>
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${value}%`, background: color }} />
      </div>
      <div className="w-10 text-right text-sm font-bold tabular-nums" style={{ color }}>{Math.round(value)}</div>
      <div className="w-28 text-xs font-medium" style={{ color: tier.color }}>{tier.label}</div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ResultsPage({ params }: { params: { sessionId?: string } }) {
  const router        = useRouter();
  const searchParams  = useSearchParams();
  const { getToken }  = useAuthStore();
  const { refresh: refreshGamification } = useGamificationStore();

  const sessionId = params?.sessionId || searchParams.get('sessionId');

  const [session,           setSession]           = useState<SessionData | null>(null);
  const [lead,              setLead]              = useState<LeadData | null>(null);
  const [persona,           setPersona]           = useState<PersonaData | null>(null);
  const [scoreData,         setScoreData]         = useState<ScoreData | null>(null);
  const [transcript,        setTranscript]        = useState<TranscriptMessage[]>([]);
  const [isLoading,         setIsLoading]         = useState(true);
  const [isGenerating,      setIsGenerating]      = useState(false);
  const [scoringError,      setScoringError]      = useState<string | null>(null);
  const [loadError,         setLoadError]         = useState<string | null>(null);
  const [showTranscript,    setShowTranscript]    = useState(true);
  const [showObjDetails,    setShowObjDetails]    = useState(false);
  const [microInsight,      setMicroInsight]      = useState<string | null>(null);
  const [microInsightLoading, setMicroInsightLoading] = useState(false);

  const scoreTriggeredRef = useRef(false);

  useInvalidateTrainingDashboardOnScores(sessionId, scoreData?.scores?.overall);

  // Submit daily-challenge score once
  useEffect(() => {
    const mode = searchParams.get('mode');
    if (mode !== 'daily-challenge' || !sessionId || !scoreData) return;
    const sk = `dc_submit_${sessionId}`;
    if (typeof window !== 'undefined') {
      const v = sessionStorage.getItem(sk);
      if (v === '1' || v === 'pending') return;
      sessionStorage.setItem(sk, 'pending');
    }
    const overall = Math.round(scoreData.scores?.overall ?? 0);
    if (overall <= 0) { sessionStorage.removeItem(`dc_submit_${sessionId}`); return; }
    (async () => {
      try {
        const token = await getToken();
        const r = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/daily-challenge/submit`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sessionId, score: overall }),
        });
        if (r.ok || r.status === 409) sessionStorage.setItem(`dc_submit_${sessionId}`, '1');
        else sessionStorage.removeItem(`dc_submit_${sessionId}`);
      } catch { sessionStorage.removeItem(`dc_submit_${sessionId}`); }
    })();
  }, [scoreData, sessionId, searchParams, getToken]);

  const triggerScoring = useCallback(async (opts?: { force?: boolean }) => {
    if (!sessionId) return;
    setIsGenerating(true);
    setScoringError(null);
    try {
      const q = opts?.force ? '?force=true' : '';
      const res = await api.post<ScoreData>(`/api/scoring/sessions/${sessionId}/score${q}`);
      if (res.error) {
        const err =
          typeof res.error === 'string' ? res.error : "Couldn't analyse this session.";
        const low = err.toLowerCase();
        setScoringError(
          low.includes('too short')
            ? 'Your call was too short to grade. Try a longer conversation next time.'
            : low.includes('transcript unavailable') || low.includes('session not found')
              ? "Analysis isn't ready yet — wait a few seconds and tap Retry."
              : err
        );
      } else if (res.data) {
        setScoreData(res.data);
        // Refresh gamification so streaks/XP reflect the completed training call immediately.
        if ((res.data.xp_awarded ?? 0) > 0) {
          try {
            await refreshGamification();
          } catch {
            // Non-fatal; results page should still render.
          }
        }
      }
    } catch {
      setScoringError("Analysis couldn't complete.");
    } finally {
      setIsGenerating(false);
    }
  }, [sessionId, refreshGamification]);

  // ── Fetch everything ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId) { setLoadError('No session ID'); setIsLoading(false); return; }

    const load = async () => {
      try {
        const token = await getToken();
        const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

        const [sessionRes, scoresRes] = await Promise.all([
          api.get<SessionData>(`/api/training/sessions/${sessionId}`),
          api.get<{ status: string; scores?: ScoreData }>(`/api/scoring/sessions/${sessionId}/scores`),
        ]);

        if (sessionRes.error || !sessionRes.data) throw new Error(sessionRes.error || 'Session not found');
        const s = sessionRes.data;
        setSession(s);

        // Lead & persona in parallel
        await Promise.all([
          s.lead_id
            ? api.get<LeadData>(`/api/intelligence/leads/${s.lead_id}`).then(r => { if (r.data) setLead(r.data); })
            : Promise.resolve(),
          s.persona_id
            ? api.get<PersonaData>(`/api/personas/${s.persona_id}`).then(r => { if (r.data) setPersona(r.data); })
            : Promise.resolve(),
        ]);

        // Scores
        if (scoresRes.data?.status === 'ready' && scoresRes.data.scores) {
          setScoreData(scoresRes.data.scores);
        } else if (!scoreTriggeredRef.current) {
          scoreTriggeredRef.current = true;
          await triggerScoring();
        }

        // Transcript (best-effort)
        try {
          const tRes = await fetch(`${apiBase}/api/training/sessions/${sessionId}/transcript`, {
            headers: { 'Authorization': `Bearer ${token}` },
          });
          if (tRes.ok) {
            const tData = await tRes.json();
            setTranscript(tData.transcript || []);
          }
        } catch { /* transcript optional */ }

      } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'Failed to load results');
      } finally {
        setIsLoading(false);
      }
    };

    void load();
  }, [sessionId, getToken, triggerScoring]);

  // Poll for persisted scores while the transcript flushes or scoring finishes in the background.
  useEffect(() => {
    if (!sessionId || isLoading || scoreData) return;
    if (session?.status !== 'completed') return;

    let cancelled = false;
    let n = 0;
    const max = 36;
    const id = setInterval(async () => {
      if (cancelled) return;
      n += 1;
      if (n > max) {
        clearInterval(id);
        return;
      }
      try {
        const scoresRes = await api.get<{ status: string; scores?: ScoreData }>(
          `/api/scoring/sessions/${sessionId}/scores`
        );
        if (scoresRes.data?.status === 'ready' && scoresRes.data.scores) {
          setScoreData(scoresRes.data.scores);
          setScoringError(null);
          clearInterval(id);
        }
      } catch {
        /* ignore */
      }
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [sessionId, session?.status, isLoading, scoreData]);

  useEffect(() => {
    if (!sessionId || !scoreData?.scores) return;
    let cancelled = false;
    setMicroInsightLoading(true);
    void postSessionMicroInsight(sessionId).then((res) => {
      if (cancelled) return;
      setMicroInsight(res.error ? null : res.data?.insight ?? null);
      setMicroInsightLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId, scoreData?.scores]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const isScenarioPractice = session?.metadata?.mode === 'scenario_practice';
  const scenarioTitle =
    typeof session?.metadata?.scenario_title === 'string'
      ? session.metadata.scenario_title
      : undefined;

  const customerName = isScenarioPractice
    ? persona?.name || 'Prospect'
    : lead
      ? `${lead.first_name} ${lead.last_name}`.trim() || lead.first_name
      : 'Customer';
  const companyName = isScenarioPractice
    ? scenarioTitle || 'Scenario practice'
    : lead?.company_name || 'Company';

  const handleDownloadTranscript = () => {
    if (!transcript.length) return;
    const txt = transcript
      .map(m => `[${fmt(m.timestamp)}] ${m.speaker === 'user' ? 'You' : 'AI Persona'}: ${m.text}`)
      .join('\n\n');
    const blob = new Blob([txt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript-${sessionId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const userTurnCoaching = useMemo((): UserTurnCoaching[] => {
    const raw = scoreData?.metrics?.user_turn_coaching;
    if (!Array.isArray(raw)) return [];
    return raw.filter((x): x is UserTurnCoaching => {
      if (typeof x !== 'object' || x === null) return false;
      const o = x as UserTurnCoaching;
      if (typeof o.user_said !== 'string') return false;
      const hasTip =
        typeof o.what_was_wrong === 'string' ||
        typeof o.better_approach === 'string' ||
        typeof o.coaching === 'string';
      return hasTip;
    });
  }, [scoreData]);

  const userTranscriptLines = useMemo(
    () => transcript.filter((m) => m.speaker === 'user'),
    [transcript],
  );

  const coachingIndex = useMemo(
    () => coachingByTranscriptIndex(transcript, userTurnCoaching),
    [transcript, userTurnCoaching],
  );

  // ── Loading ────────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <ProtectedRoute><AppShell>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
            <p className="mt-4 font-medium text-foreground">Loading results…</p>
          </div>
        </div>
      </AppShell></ProtectedRoute>
    );
  }

  if (loadError || !session) {
    return (
      <ProtectedRoute><AppShell>
        <div className="flex items-center justify-center h-screen">
          <div className="text-center max-w-md bg-card rounded-2xl p-8 border border-border">
            <h2 className="text-2xl font-bold text-foreground mb-4">Error Loading Results</h2>
            <p className="text-muted-foreground mb-6">{loadError || 'Session not found'}</p>
            <Button onClick={() => router.back()} className="bg-primary text-white">
              Go back
            </Button>
          </div>
        </div>
      </AppShell></ProtectedRoute>
    );
  }

  const scores = scoreData?.scores;
  const overall = Math.round(scores?.overall ?? 0);
  const tier = scoreTier(overall);

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    }>
    <ProtectedRoute><AppShell>
      <div className="w-full space-y-6">

        {/* ── Header ── */}
        <div className="flex items-start justify-between">
          <div>
            <BackButton />
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Practice Results</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Session with {customerName} at {companyName}
              {persona?.personality_type_16 && (
                <span className="ml-2 text-xs px-2 py-0.5 rounded-full font-semibold"
                  style={{ background: 'rgba(229,58,54,0.1)', color: '#E53A36', border: '1px solid rgba(229,58,54,0.2)' }}>
                  {persona.personality_type_16}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {scoreData && (
              <Button asChild className="font-bold">
                <Link href={`/sessions/${sessionId}/report`}>Full AI report</Link>
              </Button>
            )}
            {transcript.length > 0 && (
              <button
                onClick={handleDownloadTranscript}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-colors text-foreground hover:bg-muted"
                style={{ borderColor: 'hsl(var(--border))' }}
              >
                <Download className="w-4 h-4" /> Download Transcript
              </button>
            )}
            {scoreData && userTranscriptLines.length > 0 && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => { scoreTriggeredRef.current = false; void triggerScoring({ force: true }); }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-colors text-foreground hover:bg-muted disabled:opacity-50"
                style={{ borderColor: 'rgba(59,130,246,0.35)' }}
                title="Discards saved scores and runs OpenAI analysis again"
              >
                <Sparkles className="w-4 h-4 text-sky-400" />
                {userTurnCoaching.length === 0 ? 'Generate line-by-line coaching' : 'Re-run AI coaching'}
              </button>
            )}
          </div>
        </div>

        {/* ── Generating banner ── */}
        {isGenerating && (
          <div className="flex items-center gap-3 rounded-xl px-4 py-3 text-primary"
            style={{ background: 'rgba(229,57,53,0.08)', border: '1px solid rgba(229,57,53,0.2)' }}>
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <span className="font-medium">Analysing your performance with AI…</span>
          </div>
        )}

        {/* ── Scoring error ── */}
        {scoringError && !isGenerating && (
          <div className="flex items-center justify-between rounded-xl px-4 py-3"
            style={{ background: 'rgba(229,57,53,0.08)', border: '1px solid rgba(229,57,53,0.2)' }}>
            <span className="font-medium text-destructive">{scoringError}</span>
            <Button variant="outline" size="sm" onClick={() => { scoreTriggeredRef.current = false; void triggerScoring({ force: true }); }}
              className="gap-2 text-destructive border-destructive/30 hover:bg-destructive/10">
              <RotateCw className="w-4 h-4" /> Retry
            </Button>
          </div>
        )}

        {/* ══════════════════════════════════════════
            MAIN ANALYSIS ROW
        ══════════════════════════════════════════ */}
        {scores && (
          <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-5">

            {/* ── Radar chart ── */}
            <div className="bg-card rounded-2xl border border-border p-6 flex flex-col items-center justify-center"
              style={{ minWidth: 300 }}>
              <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">
                Performance Radar
              </h3>
              <RadarChart scores={scores} />
              <div className="mt-3 flex items-center gap-2">
                <span className="text-3xl font-black" style={{ color: tier.color }}>{overall}</span>
                <div>
                  <p className="text-xs font-semibold" style={{ color: tier.color }}>{tier.label}</p>
                  <p className="text-xs text-muted-foreground">out of 100</p>
                </div>
              </div>
              {scoreData?.xp_awarded !== undefined && scoreData.xp_awarded > 0 && (
                <div className="mt-3 px-4 py-2 rounded-xl text-sm font-bold"
                  style={{ background: 'rgba(245,158,11,0.1)', color: '#F59E0B', border: '1px solid rgba(245,158,11,0.2)' }}>
                  +{scoreData.xp_awarded} XP Earned
                </div>
              )}
            </div>

            {/* ── Score bars + objections ── */}
            <div className="bg-card rounded-2xl border border-border p-6 space-y-5">
              <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Score Breakdown
              </h3>
              <div className="space-y-3">
                {SCORE_META.map(m => (
                  <ScoreBar key={m.key} label={m.label} value={scores[m.key] ?? 0} color={m.color} />
                ))}
              </div>

              {/* Objections summary */}
              {scoreData?.objections && (
                <div className="pt-4 border-t border-border">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Objections Handled
                    </h4>
                    <span className="text-sm font-bold text-foreground">
                      {scoreData.objections.total_overcome}/{scoreData.objections.total_raised}
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden bg-muted">
                    <div className="h-full rounded-full bg-primary transition-all"
                      style={{
                        width: scoreData.objections.total_raised > 0
                          ? `${(scoreData.objections.total_overcome / scoreData.objections.total_raised) * 100}%`
                          : '0%'
                      }} />
                  </div>
                  {scoreData.objections.details?.length > 0 && (
                    <button
                      onClick={() => setShowObjDetails(p => !p)}
                      className="mt-3 text-xs font-semibold flex items-center gap-1 text-primary hover:underline"
                    >
                      {showObjDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      {showObjDetails ? 'Hide' : 'Show'} objection details
                    </button>
                  )}
                  {showObjDetails && scoreData.objections.details.map((d, i) => (
                    <div key={i} className="mt-3 rounded-xl p-4 border text-sm space-y-1"
                      style={{ background: 'hsl(var(--muted))', borderColor: 'hsl(var(--border))' }}>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{d.objection}</span>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${d.overcome ? 'text-emerald-800 bg-emerald-500/15 dark:text-green-400 dark:bg-green-400/10' : 'text-red-800 bg-red-500/15 dark:text-red-400 dark:bg-red-400/10'}`}>
                          {d.overcome ? '✓ Handled' : '✗ Missed'}
                        </span>
                      </div>
                      <p className="text-muted-foreground"><strong>Your response:</strong> {d.rep_response}</p>
                      {d.better_response && (
                        <p className="text-primary"><strong>Better approach:</strong> {d.better_response}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {scoreData && sessionId && (microInsightLoading || microInsight) && (
          <div className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5">
            <h3 className="text-xs font-bold uppercase tracking-widest text-primary mb-2 flex items-center gap-2">
              <Sparkles className="w-4 h-4" aria-hidden />
              Session takeaway
            </h3>
            {microInsightLoading ? (
              <p className="text-sm text-muted-foreground">Summarising this call…</p>
            ) : microInsight ? (
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{microInsight}</p>
            ) : null}
          </div>
        )}

        {/* ══════════════════════════════════════════
            AI ANALYSIS — Strengths / Improvements / Next Steps
        ══════════════════════════════════════════ */}
        {scoreData && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Strengths */}
            <div className="bg-card rounded-2xl border border-border p-5">
              <h3 className="text-xs font-bold uppercase tracking-widest mb-4 text-success">
                ✓ Strengths
              </h3>
              {scoreData.strengths.length === 0
                ? <p className="text-sm text-muted-foreground">No data yet.</p>
                : (
                  <ul className="space-y-2">
                    {scoreData.strengths.map((s, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                        <span className="text-success mt-0.5 font-bold flex-shrink-0">•</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                )
              }
            </div>

            {/* Areas to Improve */}
            <div className="bg-card rounded-2xl border border-border p-5">
              <h3 className="text-xs font-bold uppercase tracking-widest mb-4 text-warning">
                ↑ Areas to Improve
              </h3>
              {scoreData.improvements.length === 0
                ? <p className="text-sm text-muted-foreground">No data yet.</p>
                : (
                  <ul className="space-y-2">
                    {scoreData.improvements.map((s, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                        <span className="text-amber-700 dark:text-yellow-400 mt-0.5 font-bold flex-shrink-0">•</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                )
              }
            </div>

            {/* AI-Suggested Next Steps */}
            <div className="bg-card rounded-2xl border border-border p-5">
              <h3 className="text-xs font-bold uppercase tracking-widest mb-4 text-sky-700 dark:text-sky-400">
                → AI-Suggested Next Steps
              </h3>
              {scoreData.next_steps.length === 0
                ? <p className="text-sm text-muted-foreground">No data yet.</p>
                : (
                  <ul className="space-y-2">
                    {scoreData.next_steps.map((s, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                        <span className="mt-0.5 flex-shrink-0 w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center"
                          style={{ background: 'rgba(59,130,246,0.15)', color: '#3B82F6' }}>
                          {i + 1}
                        </span>
                        {s}
                      </li>
                    ))}
                  </ul>
                )
              }
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════
            PERSONA PROFILE (if available)
        ══════════════════════════════════════════ */}
        {persona && (persona.big5_traits || persona.tone || persona.background) && (
          <div className="bg-card rounded-2xl border border-border p-6">
            <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">
              Persona You Practiced With
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Big5 bars */}
              {persona.big5_traits && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                    OCEAN Profile
                  </p>
                  {Object.entries(persona.big5_traits).map(([k, v]) => {
                    const score100 = normalizeBig5To100(v as number);
                    const colors: Record<string, string> = {
                      openness: '#3B82F6', conscientiousness: '#6366F1',
                      extraversion: '#F59E0B', agreeableness: '#22C55E', neuroticism: '#E53935',
                    };
                    const col = colors[k] || '#E53935';
                    return (
                      <div key={k}>
                        <div className="flex justify-between mb-1">
                          <span className="text-xs font-semibold capitalize text-foreground">{k}</span>
                          <span className="text-xs font-bold tabular-nums" style={{ color: col }}>{score100}/100</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden bg-muted">
                          <div className="h-full rounded-full" style={{ width: `${score100}%`, background: col }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="space-y-3">
                {persona.disc_type && (
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">DISC Type</p>
                    <span className="font-bold text-foreground">{persona.disc_type}</span>
                  </div>
                )}
                {persona.tone && (
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Communication Style</p>
                    <p className="text-sm text-foreground">{persona.tone}</p>
                  </div>
                )}
                {persona.background && (
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Background</p>
                    <p className="text-sm text-foreground">{persona.background}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════
            YOUR LINES — quick review
        ══════════════════════════════════════════ */}
        {(userTranscriptLines.length > 0 || userTurnCoaching.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {userTranscriptLines.length > 0 && (
              <div className="bg-card rounded-2xl border border-border p-6">
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">
                  What you said
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Each line you spoke on the call. When coaching is available, you&apos;ll see how a veteran rep would tighten it — or use &ldquo;Generate line-by-line coaching&rdquo; above to run OpenAI analysis again.
                </p>
                <ul className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                  {transcript.map((m, i) => {
                    if (m.speaker !== 'user') return null;
                    const row = coachingIndex.get(i);
                    return (
                      <li
                        key={`user-line-${i}-${m.timestamp}`}
                        className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm"
                      >
                        <span className="text-[10px] font-bold uppercase text-muted-foreground">
                          {fmt(m.timestamp)}
                        </span>
                        <p className="mt-1 text-foreground leading-relaxed">{m.text}</p>
                        {row ? <CoachingSuggestionBlock row={row} compact /> : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {userTurnCoaching.length > 0 && (
              <div className="bg-card rounded-2xl border border-border p-6">
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">
                  Line-by-line coaching
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Alternatives phrased the way a 20-year veteran rep would handle the moment — tied to what you actually said on the call.
                </p>
                <ul className="space-y-4 max-h-[360px] overflow-y-auto pr-1">
                  {userTurnCoaching.map((row, i) => {
                    const wrong = row.what_was_wrong?.trim();
                    const better = row.better_approach?.trim();
                    const legacyTip = row.coaching?.trim();
                    const improved = better || (!wrong && legacyTip ? legacyTip : '');
                    return (
                      <li key={i} className="rounded-xl border border-border p-4 space-y-2">
                        <p className="text-xs font-semibold text-primary uppercase tracking-wide">
                          You said
                        </p>
                        <p className="text-sm italic text-foreground border-l-2 border-primary/50 pl-3">
                          &ldquo;{row.user_said}&rdquo;
                        </p>
                        {wrong ? (
                          <>
                            <p className="text-xs font-semibold text-destructive/90 uppercase tracking-wide">
                              What was wrong
                            </p>
                            <p className="text-sm text-foreground leading-relaxed">{wrong}</p>
                          </>
                        ) : null}
                        {improved ? (
                          <>
                            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wide">
                              {wrong ? 'Veteran rep would say' : 'Coaching tip'}
                            </p>
                            <p className="text-sm text-foreground leading-relaxed italic">&ldquo;{improved}&rdquo;</p>
                          </>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════
            CONVERSATION TRANSCRIPT
        ══════════════════════════════════════════ */}
        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          <button
            onClick={() => setShowTranscript(p => !p)}
            className="w-full flex items-center justify-between px-6 py-4 hover:bg-muted/40 transition-colors"
          >
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-bold text-foreground">Conversation Transcript</h3>
              {transcript.length > 0 && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}>
                  {transcript.length} messages
                </span>
              )}
            </div>
            {showTranscript
              ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
              : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>

          {showTranscript && (
            <div className="border-t border-border px-6 py-5 max-h-[520px] overflow-y-auto space-y-4">
              {transcript.length === 0 ? (
                <div className="text-center py-10">
                  <p className="text-muted-foreground text-sm">No transcript available for this session.</p>
                </div>
              ) : transcript.map((msg, i) => {
                const userCoach = msg.speaker === 'user' ? coachingIndex.get(i) : undefined;
                return (
                  <div key={i} className={`flex gap-3 ${msg.speaker === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.speaker === 'ai' && (
                      <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                        style={{ background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)' }}>
                        <Bot className="w-4 h-4 text-blue-400" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] min-w-0 ${
                        msg.speaker === 'user' ? 'flex flex-col items-end gap-0' : ''
                      }`}
                    >
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm w-full ${
                          msg.speaker === 'user'
                            ? 'bg-primary text-white rounded-tr-sm'
                            : 'bg-muted text-foreground rounded-tl-sm border border-border'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 mb-1">
                          <span className="text-[10px] font-bold uppercase opacity-70">
                            {msg.speaker === 'user' ? 'You' : persona?.name || 'AI Persona'}
                          </span>
                          <span className="text-[10px] opacity-50">{fmt(msg.timestamp)}</span>
                        </div>
                        <p className="leading-relaxed">{msg.text}</p>
                      </div>
                      {userCoach ? (
                        <div className="w-full max-w-[85%] mt-2">
                          <CoachingSuggestionBlock row={userCoach} compact />
                        </div>
                      ) : null}
                    </div>
                    {msg.speaker === 'user' && (
                      <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                        style={{ background: 'rgba(229,57,53,0.15)', border: '1px solid rgba(229,57,53,0.3)' }}>
                        <User className="w-4 h-4 text-red-700 dark:text-red-400" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Practice Again / Back ── */}
        <div className="flex gap-3 pb-4">
          <Button
            onClick={() => router.push('/training')}
            variant="outline"
            className="border-border text-foreground hover:bg-muted"
          >
            Back to Training
          </Button>
          <Button
            onClick={() => {
              const isAiPractice =
                session?.metadata?.flow === 'ai_practice' || lead?.source === 'ai_practice';
              if (session?.lead_id && !isAiPractice) {
                router.push(`/training/preparation?leadId=${session.lead_id}&mode=lead`);
              } else if (isScenarioPractice) {
                router.push('/training');
              } else {
                router.push('/training/preparation?mode=ai-practice');
              }
            }}
            className="bg-primary text-white font-bold hover:bg-primary-hover"
          >
            Practice Again
          </Button>
        </div>
      </div>
    </AppShell></ProtectedRoute>
    </Suspense>
  );
}
