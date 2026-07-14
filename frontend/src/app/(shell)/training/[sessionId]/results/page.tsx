'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { TrainingResultsRouteLoading } from '@/features/training/components/TrainingResultsRouteLoading';
import { PracticePersonaCard } from '@/features/training/components/PracticePersonaCard';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  RotateCw,
  ChevronDown,
  ChevronUp,
  User,
  Bot,
  Download,
  Sparkles,
  Brain,
  Target,
  TrendingUp,
  Compass,
  MessageCircle,
} from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { HATCH_ERROR_ALERT_BANNER_CLASS, REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { RepKpiCard } from '@/features/analytics/rep/RepKpiCard';
import { repAnalyticsUi } from '@/features/analytics/rep/repAnalyticsUi';
import { useAuthStore } from '@/store/authStore';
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
    prospect_name?: string;
    prospect_role?: string;
    module_title?: string;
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
  industry?: string;
  disc_type?: string;
  personality_type_16?: string;
  persona_cluster?: string;
  tone?: string;
  background?: string;
  big5_traits?: Record<string, number>;
  objection_patterns?: string[];
  gender?: string;
  age_range?: string;
  dominant_emotion?: string;
}

/** Per-utterance coaching from scoring engine (`metrics.user_turn_coaching`). */
interface UserTurnCoaching {
  user_said: string;
  what_was_wrong?: string;
  better_approach?: string;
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
  audio_url?: string | null;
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

function normText(s: string) {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Map transcript user line index → coaching row (from scored metrics). */
function coachingByTranscriptIndex(
  messages: TranscriptMessage[],
  coaching: UserTurnCoaching[],
): Map<number, UserTurnCoaching> {
  const out = new Map<number, UserTurnCoaching>();
  const usedCoach = new Set<number>();
  messages.forEach((msg, i) => {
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
  // Pair any leftover user turns with leftover coaching rows in order (handles minor STT drift).
  const unassignedUserIdx: number[] = [];
  messages.forEach((msg, i) => {
    if (msg.speaker === 'user' && !out.has(i)) unassignedUserIdx.push(i);
  });
  const unusedCoachIdx: number[] = [];
  coaching.forEach((_, j) => {
    if (!usedCoach.has(j)) unusedCoachIdx.push(j);
  });
  const n = Math.min(unassignedUserIdx.length, unusedCoachIdx.length);
  for (let k = 0; k < n; k++) {
    const ui = unassignedUserIdx[k]!;
    const cj = unusedCoachIdx[k]!;
    usedCoach.add(cj);
    out.set(ui, coaching[cj]);
  }
  return out;
}

function TranscriptAICoachBlock({ row }: { row: UserTurnCoaching }) {
  const wrong = row.what_was_wrong?.trim();
  const better = row.better_approach?.trim() || row.coaching?.trim();
  if (!wrong && !better) return null;
  return (
    <div className="mt-3 w-full max-w-[min(100%,520px)] rounded-xl bg-[color:var(--s2)]/80 p-4 text-left">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
        Hatch coaching
      </p>
      {wrong ? (
        <div className="mt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-300/90">What to improve</p>
          <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">{wrong}</p>
        </div>
      ) : null}
      {better ? (
        <div className={cn(wrong ? 'mt-3' : 'mt-2')}>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300/90">Say this instead</p>
          <p className="mt-1 text-[13px] font-medium leading-relaxed text-[color:var(--t1)]">&ldquo;{better}&rdquo;</p>
        </div>
      ) : null}
    </div>
  );
}

function computeSkillSpread(scores: SessionScores) {
  const dims = SCORE_META.filter((m) => m.key !== 'overall').map((m) => ({
    ...m,
    value: Math.round(scores[m.key] ?? 0),
  }));
  dims.sort((a, b) => b.value - a.value);
  return { strongest: dims[0]!, stretch: dims[dims.length - 1]!, dims };
}

/** Plain-language AI debrief from scored dimensions + narrative lists — no extra research required. */
function buildDebriefNarrative(
  overall: number,
  tier: { label: string; color: string },
  strongest: { label: string; value: number },
  stretch: { label: string; value: number },
  strengths: string[],
  improvements: string[],
  objections: ObjectionAnalysis | undefined,
  customerName: string,
  userTurns: number,
  aiTurns: number,
): string[] {
  const lines: string[] = [];
  lines.push(
    `This session scored ${overall}/100 overall (${tier.label}). Your strongest measured skill was **${strongest.label}** (${strongest.value}); the biggest stretch for next time is **${stretch.label}** (${stretch.value}).`,
  );
  if (objections && objections.total_raised > 0) {
    const pct =
      objections.total_raised > 0
        ? Math.round((objections.total_overcome / objections.total_raised) * 100)
        : 0;
    lines.push(
      `When ${customerName} pushed back, the model tracked ${objections.total_raised} objection moment${objections.total_raised === 1 ? '' : 's'} — you moved past ${objections.total_overcome} (${pct}% resolved in this analysis).`,
    );
  }
  if (userTurns + aiTurns > 0) {
    lines.push(
      `Conversation shape: about **${userTurns}** of your turns and **${aiTurns}** from Hatch — use the coaching notes below to see how tone, pacing, objections, and talk/listen balance showed up together.`,
    );
  }
  if (strengths.length) {
    lines.push(`What stood out positively: ${strengths.slice(0, 4).join(' · ')}`);
  }
  if (improvements.length) {
    lines.push(`Where to grow next: ${improvements.slice(0, 4).join(' · ')}`);
  }
  return lines;
}

function AISessionDebriefSection({
  scores,
  overall,
  tier,
  scoreData,
  customerName,
  userTurns,
  aiTurns,
  onPracticeWithBot,
}: {
  scores: SessionScores;
  overall: number;
  tier: { label: string; color: string };
  scoreData: ScoreData;
  customerName: string;
  userTurns: number;
  aiTurns: number;
  onPracticeWithBot?: () => void;
}) {
  const { strongest, stretch } = computeSkillSpread(scores);
  const overallIconShell =
    overall >= 80
      ? REP_KPI_ICON_SHELL.emerald
      : overall >= 65
        ? REP_KPI_ICON_SHELL.sky
        : overall >= 50
          ? REP_KPI_ICON_SHELL.amber
          : REP_KPI_ICON_SHELL.red;
  const paragraphs = buildDebriefNarrative(
    overall,
    tier,
    strongest,
    stretch,
    scoreData.strengths,
    scoreData.improvements,
    scoreData.objections,
    customerName,
    userTurns,
    aiTurns,
  );

  return (
    <section className="space-y-8">
      <div>
        <div className="flex items-center gap-2.5">
          <Brain className="h-5 w-5 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <h2 className="text-[17px] font-semibold text-[color:var(--t1)]">Debrief</h2>
        </div>
        {paragraphs.length > 0 ? (
          <ul className="mt-4 space-y-3 text-[14px] leading-relaxed text-[color:var(--t2)]">
            {paragraphs.slice(0, 3).map((p, i) => {
              const parts = p.split(/\*\*(.+?)\*\*/g);
              return (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                  <span>
                    {parts.map((part, j) =>
                      j % 2 === 1 ? (
                        <strong key={j} className="text-[color:var(--t1)]">
                          {part}
                        </strong>
                      ) : (
                        part
                      ),
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <dl className={repAnalyticsUi.kpiGrid}>
        <RepKpiCard
          label="Overall score"
          value={String(overall)}
          change={tier.label}
          changeClassName="text-[color:var(--t2)]"
          icon={Target}
          iconShell={overallIconShell}
        />
        <RepKpiCard
          label="Strongest skill"
          value={String(strongest.value)}
          change={strongest.label}
          icon={TrendingUp}
          iconShell={REP_KPI_ICON_SHELL.sky}
        />
        <RepKpiCard
          label="Stretch focus"
          value={String(stretch.value)}
          change={stretch.label}
          icon={Compass}
          iconShell={REP_KPI_ICON_SHELL.emerald}
        />
        <RepKpiCard
          label="Exchange"
          value={String(userTurns + aiTurns)}
          change={`${userTurns} you · ${aiTurns} them`}
          icon={MessageCircle}
          iconShell={REP_KPI_ICON_SHELL.neutral}
        />
      </dl>

      <div className="overflow-hidden rounded-2xl bg-[color:var(--s2)]/45">
        <div className="grid md:grid-cols-2">
          <div className="px-5 py-5 sm:px-6 sm:py-6 md:border-r md:border-white/[0.06]">
            <div className="flex items-center gap-3 border-b border-white/[0.06] pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-300">
                <Sparkles className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">Strengths</h3>
                <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">What worked in this call</p>
              </div>
            </div>
            {scoreData.strengths.length ? (
              <ul className="mt-4 divide-y divide-white/[0.06]">
                {scoreData.strengths.map((s, i) => (
                  <li key={i} className="flex gap-3 py-3.5 first:pt-0 last:pb-0">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
                    <span className="text-[14px] leading-relaxed text-[color:var(--t2)]">{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-[13px] leading-relaxed text-[color:var(--t3)]">
                No strengths listed yet. Run another practice and Hatch will surface what landed well.
              </p>
            )}
          </div>

          <div className="border-t border-white/[0.06] px-5 py-5 sm:px-6 sm:py-6 md:border-t-0">
            <div className="flex items-center gap-3 border-b border-white/[0.06] pb-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-300">
                <TrendingUp className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">Grow next</h3>
                <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">Where to improve next time</p>
              </div>
            </div>
            {scoreData.improvements.length ? (
              <ul className="mt-4 divide-y divide-white/[0.06]">
                {scoreData.improvements.map((s, i) => (
                  <li key={i} className="flex gap-3 py-3.5 first:pt-0 last:pb-0">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden />
                    <span className="text-[14px] leading-relaxed text-[color:var(--t2)]">{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-[13px] leading-relaxed text-[color:var(--t3)]">
                No growth areas listed yet.
              </p>
            )}
          </div>
        </div>

        {scoreData.next_steps.length > 0 && onPracticeWithBot ? (
          <div className="border-t border-white/[0.06] px-5 py-5 sm:px-6 sm:py-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3 border-b border-white/[0.06] pb-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)]/10 text-[color:var(--blue)]">
                    <Compass className="h-4 w-4" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">Next steps</h3>
                    <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">Try these on your next rep</p>
                  </div>
                </div>
                <ol className="mt-4 space-y-3">
                  {scoreData.next_steps.slice(0, 3).map((s, i) => (
                    <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-[color:var(--t2)]">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-semibold tabular-nums text-[color:var(--t1)]">
                        {i + 1}
                      </span>
                      <span className="pt-0.5">{s}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <Button
                type="button"
                onClick={onPracticeWithBot}
                className="shrink-0 rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
              >
                Practice again
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function parseSafeReturnTo(raw: string | null): string | null {
  if (raw == null || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  let d = s;
  try {
    d = decodeURIComponent(s);
  } catch {
    d = s;
  }
  d = d.trim();
  if (!d.startsWith('/') || d.startsWith('//')) return null;
  if (d.includes('://') || d.includes('\\')) return null;
  return d;
}

/** Fallback when return_to is missing but training URL carried module_id (Hatch module assessment). */
function hatchReturnPathFromModuleIdQuery(raw: string | null): string | null {
  if (raw == null || typeof raw !== 'string') return null;
  const id = raw.trim();
  if (!id || id.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(id)) return null;
  return `/hatch/learn/modules/${id}?assessment_done=true`;
}

/** Merge session_id into a safe in-app return path (path + query only). */
function appendSessionIdToReturnPath(pathWithQuery: string, sessionId: string): string {
  const qIndex = pathWithQuery.indexOf('?');
  const path = qIndex >= 0 ? pathWithQuery.slice(0, qIndex) : pathWithQuery;
  const qs = qIndex >= 0 ? pathWithQuery.slice(qIndex + 1) : '';
  const sp = new URLSearchParams(qs);
  sp.set('session_id', sessionId);
  return `${path}?${sp.toString()}`;
}

// ── Main component (parent must wrap in Suspense — useSearchParams) ───────────

function ResultsPageInner({ params }: { params: { sessionId?: string } }) {
  const router        = useRouter();
  const searchParams  = useSearchParams();
  const routeParams   = useParams();
  const { getToken }  = useAuthStore();
  const { refresh: refreshGamification } = useGamificationStore();

  /** Client pages must read dynamic segments from useParams — props.params is often empty here. */
  const routeSessionId = routeParams?.sessionId;
  const sessionIdFromRoute =
    typeof routeSessionId === 'string'
      ? routeSessionId
      : Array.isArray(routeSessionId)
        ? routeSessionId[0] ?? ''
        : '';
  const sessionId =
    sessionIdFromRoute ||
    params?.sessionId ||
    searchParams.get('sessionId') ||
    '';
  const safeReturnTo = useMemo(
    () => parseSafeReturnTo(searchParams.get('return_to')),
    [searchParams],
  );
  const urlMode = searchParams.get('mode');
  const urlHatchModuleAssessment = urlMode === 'hatch_module_assessment';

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

  const scoreTriggeredRef = useRef(false);

  /** Hatch module assessment: never show Training Hub results — send rep back into the module flow. */
  useLayoutEffect(() => {
    if (!urlHatchModuleAssessment || !sessionId) return;
    const base =
      parseSafeReturnTo(searchParams.get('return_to')) ??
      hatchReturnPathFromModuleIdQuery(searchParams.get('module_id'));
    if (!base) {
      router.replace('/training');
      return;
    }
    router.replace(appendSessionIdToReturnPath(base, sessionId));
  }, [urlHatchModuleAssessment, sessionId, searchParams, router]);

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
      const res = await api.post<ScoreData>(
        `/api/scoring/sessions/${sessionId}/score${q}`,
        undefined,
        { timeoutMs: 120_000 },
      );
      if (res.error) {
        const err =
          typeof res.error === 'string' ? res.error : "Couldn't analyse this session.";
        const low = err.toLowerCase();
        setScoringError(
          low.includes('too short')
            ? 'Your call was too short to grade. Try a longer conversation next time.'
            : low.includes('transcript unavailable') || low.includes('session not found')
              ? "Analysis isn't ready yet — wait a few seconds and tap Retry."
              : low.includes('timed out') || low.includes('cancelled')
                ? 'Analysis is taking longer than usual. Tap Retry — your transcript is saved.'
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

        void (async () => {
          try {
            const tRes = await fetch(`${apiBase}/api/training/sessions/${sessionId}/transcript`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (tRes.ok) {
              const tData = await tRes.json();
              setTranscript(tData.transcript || []);
            }
          } catch {
            /* transcript best-effort */
          }
        })();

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

      } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'Failed to load results');
      } finally {
        setIsLoading(false);
      }
    };

    void load();
  }, [sessionId, getToken, triggerScoring, searchParams]);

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

  // Poll transcript while analysis is still running (call just ended).
  useEffect(() => {
    if (!sessionId || transcript.length > 0) return;
    if (!isGenerating && scoreData) return;

    let cancelled = false;
    let n = 0;
    const max = 24;
    const id = setInterval(async () => {
      if (cancelled) return;
      n += 1;
      if (n > max) {
        clearInterval(id);
        return;
      }
      try {
        const token = await getToken();
        const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        const tRes = await fetch(`${apiBase}/api/training/sessions/${sessionId}/transcript`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (tRes.ok) {
          const tData = await tRes.json();
          const rows = tData.transcript || [];
          if (rows.length > 0) {
            setTranscript(rows);
            clearInterval(id);
          }
        }
      } catch {
        /* ignore */
      }
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [sessionId, transcript.length, isGenerating, scoreData, getToken]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const sessionMeta = session?.metadata as Record<string, unknown> | undefined;
  const isScenarioPractice = session?.metadata?.mode === 'scenario_practice';
  const isHatchModuleAssessment =
    urlMode === 'hatch_module_assessment' || sessionMeta?.mode === 'hatch_module_assessment';
  const scenarioTitle =
    typeof session?.metadata?.scenario_title === 'string'
      ? session.metadata.scenario_title
      : undefined;
  const hatchProspectName =
    typeof sessionMeta?.prospect_name === 'string' ? sessionMeta.prospect_name.trim() : '';

  const customerName = isScenarioPractice
    ? persona?.name || 'Prospect'
    : isHatchModuleAssessment && hatchProspectName
      ? hatchProspectName
      : lead
        ? `${lead.first_name} ${lead.last_name}`.trim() || lead.first_name
        : 'Customer';
  const companyName = isScenarioPractice
    ? scenarioTitle || 'Scenario practice'
    : isHatchModuleAssessment
      ? (typeof sessionMeta?.module_title === 'string' && sessionMeta.module_title.trim()) ||
        scenarioTitle ||
        'Module assessment'
      : lead?.company_name || 'Company';

  const userTurnCoaching = useMemo((): UserTurnCoaching[] => {
    const raw = scoreData?.metrics?.user_turn_coaching;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (x): x is UserTurnCoaching =>
          Boolean(x) &&
          typeof x === 'object' &&
          typeof (x as UserTurnCoaching).user_said === 'string' &&
          (x as UserTurnCoaching).user_said.trim().length > 0,
      )
      .map((x) => ({
        user_said: String((x as UserTurnCoaching).user_said).trim(),
        what_was_wrong:
          typeof (x as UserTurnCoaching).what_was_wrong === 'string'
            ? (x as UserTurnCoaching).what_was_wrong
            : undefined,
        better_approach:
          typeof (x as UserTurnCoaching).better_approach === 'string'
            ? (x as UserTurnCoaching).better_approach
            : undefined,
        coaching:
          typeof (x as UserTurnCoaching).coaching === 'string'
            ? (x as UserTurnCoaching).coaching
            : undefined,
      }));
  }, [scoreData?.metrics]);

  const coachingByIndex = useMemo(
    () => coachingByTranscriptIndex(transcript, userTurnCoaching),
    [transcript, userTurnCoaching],
  );

  const handleDownloadTranscript = () => {
    if (!transcript.length) return;
    const txt = transcript
      .map(m => `[${fmt(m.timestamp)}] ${m.speaker === 'user' ? 'You' : 'Hatch Persona'}: ${m.text}`)
      .join('\n\n');
    const blob = new Blob([txt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript-${sessionId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const userTurns = useMemo(
    () => transcript.filter((m) => m.speaker === 'user').length,
    [transcript],
  );
  const aiTurns = useMemo(
    () => transcript.filter((m) => m.speaker === 'ai').length,
    [transcript],
  );

  // ── Hatch module assessment: spinner only (redirect runs in useLayoutEffect) ─
  if (urlHatchModuleAssessment || isLoading) {
    return <TrainingResultsRouteLoading />;
  }

  if (loadError || !session) {
    return (
      <div className="sn-dashboard-readable flex min-h-[70vh] items-center justify-center bg-[color:var(--bg)] px-6 py-20 sm:px-10">
        <div className="max-w-md rounded-2xl bg-[color:var(--s2)]/70 p-8 text-center">
          <h2 className="mb-3 text-xl font-semibold text-[color:var(--t1)]">Couldn&apos;t load results</h2>
          <p className="mb-6 text-[14px] text-[color:var(--t2)]">{loadError || 'Session not found'}</p>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            {safeReturnTo ? (
              <Button
                onClick={() => router.push(safeReturnTo)}
                className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
              >
                Back to module
              </Button>
            ) : null}
            <Button
              onClick={() => router.push('/training')}
              className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
            >
              Back to Training
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const scores = scoreData?.scores;
  const overall = Math.round(scores?.overall ?? 0);
  const tier = scoreTier(overall);
  const personaMeta = [
    persona?.industry,
    persona?.disc_type ? `DISC ${persona.disc_type}` : null,
    persona?.personality_type_16,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="sn-dashboard-readable w-full bg-[color:var(--bg)] text-[color:var(--t1)] antialiased">
      <div className="mx-auto w-full max-w-[min(100%,92rem)] space-y-10 px-10 pb-20 pt-7">

        {/* ── Header ── */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => (safeReturnTo ? router.push(safeReturnTo) : router.push('/training'))}
              className="mb-3 flex items-center gap-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              {safeReturnTo ? 'Back to module' : 'Back to Training'}
            </button>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Hatch practice</p>
            <h1 className="text-[clamp(1.375rem,3vw,1.75rem)] font-bold leading-[1.05] tracking-[-0.03em] text-[color:var(--t1)]">
              Your practice analysis
            </h1>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {transcript.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={handleDownloadTranscript}
                className={cn(
                  'rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)]/70 font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]',
                  'dark:border-transparent dark:bg-[color:var(--s2)]/70 dark:hover:bg-[color:var(--s3)]',
                )}
              >
                <Download className="mr-2 h-4 w-4" />
                Download transcript
              </Button>
            )}
            {scoreData && userTurns > 0 && (
              <Button
                type="button"
                variant="outline"
                disabled={isGenerating}
                onClick={() => {
                  scoreTriggeredRef.current = false;
                  void triggerScoring({ force: true });
                }}
                className={cn(
                  'rounded-lg border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] font-semibold text-[color:var(--t1)]',
                  'hover:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s2))] disabled:opacity-50',
                  'dark:border-transparent dark:bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] dark:hover:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s2))]',
                )}
                title="Re-runs full Hatch scoring and debrief from your transcript"
              >
                <Sparkles className="mr-2 h-4 w-4 text-[color:var(--blue)]" />
                Re-run Hatch analysis
              </Button>
            )}
          </div>
        </div>

        <PracticePersonaCard
          variant="summary"
          name={customerName}
          subtitle={companyName !== 'Company' ? companyName : undefined}
          meta={personaMeta || undefined}
          scenarioTitle={scenarioTitle}
        />

        {/* ── Generating banner ── */}
        {isGenerating && (
          <div className="flex items-center gap-3 rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-4 py-3">
            <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
            <span className="text-[13px] font-medium text-[color:var(--t2)]">Analysing your performance with Hatch…</span>
          </div>
        )}

        {/* ── Scoring error ── */}
        {scoringError && !isGenerating && (
          <div
            className={cn(
              HATCH_ERROR_ALERT_BANNER_CLASS,
              'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
            )}
            role="alert"
          >
            <span className="font-medium">{scoringError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                scoreTriggeredRef.current = false;
                void triggerScoring({ force: true });
              }}
              className="shrink-0 gap-2 rounded-lg border-red-500/35 bg-transparent font-semibold text-red-800 hover:bg-red-500/10 dark:text-red-200"
            >
              <RotateCw className="h-4 w-4" /> Retry
            </Button>
          </div>
        )}

        {scoreData && scores && (
          <AISessionDebriefSection
            scores={scores}
            overall={overall}
            tier={tier}
            scoreData={scoreData}
            customerName={customerName}
            userTurns={userTurns}
            aiTurns={aiTurns}
            onPracticeWithBot={() => {
              if (isScenarioPractice) {
                router.push('/training#training-hub-practice');
              } else {
                router.push('/training/preparation?mode=ai-practice');
              }
            }}
          />
        )}

        {/* Conversation transcript */}
        <section className="overflow-hidden rounded-2xl bg-[color:var(--s2)]/45">
          <button
            type="button"
            onClick={() => setShowTranscript((p) => !p)}
            className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-white/[0.02] sm:px-6"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)]/10 text-[color:var(--blue)]">
                <MessageCircle className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">
                  Conversation transcript
                </h3>
                <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
                  Chat replay with turn-by-turn coaching
                </p>
              </div>
              {transcript.length > 0 ? (
                <span className="hidden rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)] sm:inline-flex">
                  {transcript.length} messages
                </span>
              ) : null}
            </div>
            {showTranscript ? (
              <ChevronUp className="h-4 w-4 text-[color:var(--t3)]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[color:var(--t3)]" />
            )}
          </button>

          {showTranscript ? (
            <div className="max-h-[620px] overflow-y-auto px-5 pb-5 sm:px-6">
              {transcript.length === 0 ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl bg-[color:var(--bg)]/35 px-6 py-10 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--t3)]">
                    <MessageCircle className="h-5 w-5" aria-hidden />
                  </div>
                  <p className="mt-4 text-[14px] font-medium text-[color:var(--t2)]">
                    No transcript available yet
                  </p>
                  <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-[color:var(--t3)]">
                    Once the conversation is saved, it will appear here as a chat with your lines, the buyer&apos;s replies, and coaching notes.
                  </p>
                </div>
              ) : (
                <div className="space-y-6 rounded-xl bg-[color:var(--bg)]/35 px-4 py-5 sm:px-5">
                  {scoreData && userTurnCoaching.length === 0 && userTurns > 0 && !isGenerating && (
                    <p className="rounded-xl bg-[color:var(--blue)]/8 px-4 py-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
                      Line-by-line coaching will appear under your messages once analysis finishes.
                    </p>
                  )}
                  {transcript.map((msg, i) => {
                    const coachRow = msg.speaker === 'user' ? coachingByIndex.get(i) : undefined;
                    const speakerName =
                      msg.speaker === 'user'
                        ? 'You'
                        : isHatchModuleAssessment && hatchProspectName
                          ? hatchProspectName
                          : persona?.name || 'Hatch Persona';
                    return (
                      <div key={i} className="w-full">
                        <div className={cn('flex gap-3', msg.speaker === 'user' ? 'justify-end' : 'justify-start')}>
                          {msg.speaker === 'ai' && (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/10 text-[color:var(--blue)]">
                              <Bot className="h-4 w-4" />
                            </div>
                          )}
                          <div className={cn('min-w-0 max-w-[85%]', msg.speaker === 'user' && 'text-right')}>
                            <div className={cn('mb-1.5 flex items-center gap-2', msg.speaker === 'user' ? 'justify-end' : 'justify-start')}>
                              <span className="text-[11px] font-semibold text-[color:var(--t2)]">{speakerName}</span>
                              <span className="text-[10px] text-[color:var(--t3)]">{fmt(msg.timestamp)}</span>
                            </div>
                            <div
                              className={cn(
                                'rounded-2xl px-4 py-3 text-left text-[14px] leading-relaxed shadow-[0_10px_24px_-20px_rgba(0,0,0,0.8)]',
                                msg.speaker === 'user'
                                  ? 'rounded-tr-md bg-[color:var(--blue)] text-white'
                                  : 'rounded-tl-md bg-[color:var(--s2)] text-[color:var(--t1)]',
                              )}
                            >
                              {msg.text}
                            </div>
                          </div>
                          {msg.speaker === 'user' && (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-300">
                              <User className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        {msg.speaker === 'user' && coachRow ? (
                          <div className="mt-2 flex justify-end pr-11">
                            <TranscriptAICoachBlock row={coachRow} />
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </section>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center gap-4 pt-4">
          {isHatchModuleAssessment && safeReturnTo ? (
            <>
              <Button
                type="button"
                onClick={() => router.push(safeReturnTo)}
                className="rounded-lg bg-[color:var(--blue)] font-bold text-white shadow-sm hover:bg-[color:var(--blue-h)]"
              >
                Continue module →
              </Button>
              <Button
                type="button"
                onClick={() => router.push('/training')}
                variant="ghost"
                className="font-medium text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              >
                Back to Training
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                onClick={() => router.push('/training')}
                variant="ghost"
                className="font-medium text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              >
                Back to Training
              </Button>
              {safeReturnTo && (
                <Button
                  type="button"
                  onClick={() => router.push(safeReturnTo)}
                  variant="ghost"
                  className="font-medium text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                >
                  Back to module
                </Button>
              )}
              <Button
                type="button"
                onClick={() => {
                  if (isScenarioPractice) {
                    router.push('/training#training-hub-practice');
                  } else {
                    router.push('/training/preparation?mode=ai-practice');
                  }
                }}
                className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
              >
                Practice with the bot
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResultsPage({ params }: { params: { sessionId?: string } }) {
  return (
    <Suspense fallback={null}>
      <ResultsPageInner params={params} />
    </Suspense>
  );
}
