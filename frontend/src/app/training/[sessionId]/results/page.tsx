'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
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
  Heart,
  Crosshair,
  ShieldAlert,
  Mic2,
  BarChart3,
} from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { normalizeBig5To100 } from '@/lib/big5Display';
import { useGamificationStore } from '@/store/gamificationStore';
import { useInvalidateTrainingDashboardOnScores } from '@/features/training/useInvalidateTrainingDashboardOnScores';
import type { SessionScores, ObjectionAnalysis } from '@/types';
import { ObjectionClipPlayer } from './ObjectionClipPlayer';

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

/** One spoke on the multi-axis performance web (session + voice + outcomes). */
interface RadarAxis {
  key: string;
  label: string;
  abbr: string;
  value: number;
  color: string;
}

function clampScore(n: unknown, fallback: number): number {
  if (typeof n !== 'number' || Number.isNaN(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Build 9 spokes: 4 session dimensions, 4 vocal layers (from audio AI when present), objection close rate.
 */
function buildRadarAxes(scores: SessionScores, scoreData: ScoreData | null): RadarAxis[] {
  const m = scoreData?.metrics as Record<string, unknown> | undefined;
  const audio = m?.audio_scores as Record<string, number> | undefined;
  const hasAudio =
    audio &&
    ['vocal_confidence', 'energy_enthusiasm', 'filler_words', 'pause_quality'].some(
      (k) => typeof audio[k] === 'number',
    );

  const vf = hasAudio ? clampScore(audio!.vocal_confidence, scores.tonality) : scores.tonality;
  const energy = hasAudio ? clampScore(audio!.energy_enthusiasm, scores.pacing) : scores.pacing;
  const clarity = hasAudio
    ? clampScore(audio!.filler_words, scores.tonality)
    : Math.round((scores.tonality + scores.pacing) / 2);
  const pause = hasAudio ? clampScore(audio!.pause_quality, scores.pacing) : scores.pacing;

  const objections = scoreData?.objections;
  let closePct = scores.objection_handling;
  if (objections && objections.total_raised > 0) {
    closePct = Math.round((objections.total_overcome / objections.total_raised) * 100);
  }

  return [
    {
      key: 'tonality',
      label: 'Tonality & presence',
      abbr: 'Tone',
      value: clampScore(scores.tonality, 0),
      color: '#3B82F6',
    },
    {
      key: 'pacing',
      label: 'Pacing & flow',
      abbr: 'Pace',
      value: clampScore(scores.pacing, 0),
      color: '#0D9488',
    },
    {
      key: 'objection_handling',
      label: 'Objection handling',
      abbr: 'Object.',
      value: clampScore(scores.objection_handling, 0),
      color: '#E53935',
    },
    {
      key: 'talk_listen_ratio',
      label: 'Listen balance',
      abbr: 'Listen',
      value: clampScore(scores.talk_listen_ratio, 0),
      color: '#22C55E',
    },
    { key: 'vocal_confidence', label: 'Vocal confidence', abbr: 'Voice', value: vf, color: '#A855F7' },
    { key: 'energy', label: 'Energy & enthusiasm', abbr: 'Energy', value: energy, color: '#EC4899' },
    {
      key: 'filler_words',
      label: 'Verbal clarity (fillers)',
      abbr: 'Clarity',
      value: clarity,
      color: '#14B8A6',
    },
    { key: 'pause_quality', label: 'Pause quality', abbr: 'Pauses', value: pause, color: '#F97316' },
    {
      key: 'objection_close',
      label: 'Objections closed (rate)',
      abbr: 'Closed',
      value: clampScore(closePct, 0),
      color: '#FB923C',
    },
  ];
}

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

/** Heuristic “playbook” from persona fields — no extra API; frames how to win this buyer. */
function deriveBuyerPlaybook(p: PersonaData): {
  rapport: string[];
  targets: string[];
  watchouts: string[];
} {
  const d = (p.disc_type || '').toUpperCase().slice(0, 1);
  const rapport: string[] = [];
  const targets: string[] = [];
  const watchouts: string[] = [];

  if (d === 'D') {
    rapport.push('Lead with outcomes and time saved; keep momentum high.');
    targets.push('Earn trust by showing you respect their time and control.');
    watchouts.push('Avoid long stories before you’ve stated why the call matters.');
  } else if (d === 'I') {
    rapport.push('Warmth and energy land well — use their name and celebrate small wins.');
    targets.push('Paint a vivid picture of life after the outcome they want.');
    watchouts.push('Don’t bury enthusiasm in jargon — keep language human.');
  } else if (d === 'S') {
    rapport.push('Steady pacing and reassurance; confirm understanding often.');
    targets.push('Reduce perceived risk — step-by-step plans and clear next actions.');
    watchouts.push('Avoid sudden pivots or pressure; give them space to commit.');
  } else if (d === 'C') {
    rapport.push('Precision and proof points — cite specifics, timelines, and criteria.');
    targets.push('Show you’ve done the homework; accuracy beats charisma.');
    watchouts.push('Avoid vague claims; unclear data erodes credibility fast.');
  } else {
    rapport.push('Mirror their communication style and confirm intent before pitching.');
  }

  if (p.tone) {
    rapport.push(`Style cue: ${p.tone}`);
  }
  if (p.persona_cluster) {
    targets.push(`Cluster focus: ${p.persona_cluster} — align examples with that archetype.`);
  }
  if (p.objection_patterns?.length) {
    p.objection_patterns.slice(0, 5).forEach((o) => watchouts.push(`Watch for: ${o}`));
  }
  if (p.dominant_emotion) {
    rapport.push(`Dominant emotional tone in sim: ${p.dominant_emotion} — acknowledge it early.`);
  }

  return { rapport, targets, watchouts };
}

function TranscriptAICoachBlock({ row }: { row: UserTurnCoaching }) {
  const wrong = row.what_was_wrong?.trim();
  const better = row.better_approach?.trim() || row.coaching?.trim();
  if (!wrong && !better) return null;
  return (
    <div
      className="mt-2 w-full max-w-[min(100%,520px)] rounded-xl border p-3 text-left shadow-md sm:p-3.5"
      style={{
        background: 'var(--s1)',
        borderColor: 'color-mix(in oklab, var(--blue) 32%, transparent)',
      }}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="rounded-md px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white"
          style={{ background: 'var(--blue)' }}>
          Hatch coaching
        </span>
        <span className="text-[10px] text-[color:var(--t2)]">Sharper line · stronger pull-in</span>
      </div>
      {wrong ? (
        <div className="mb-2 rounded-lg border px-2.5 py-2"
          style={{ borderColor: 'hsl(var(--warning)/0.3)', background: 'hsl(var(--warning)/0.1)' }}>
          <p className="text-[9px] font-bold uppercase tracking-wide text-amber-200/90">Why this falls short</p>
          <p className="mt-1 text-xs leading-relaxed text-[color:var(--t2)]">{wrong}</p>
        </div>
      ) : null}
      {better ? (
        <div className="rounded-lg border px-2.5 py-2"
          style={{ borderColor: 'hsl(var(--success)/0.34)', background: 'hsl(var(--success)/0.1)' }}>
          <p className="text-[9px] font-bold uppercase tracking-wide text-emerald-300">What to say instead</p>
          <p className="mt-1 text-xs font-medium leading-relaxed text-[color:var(--t1)]">&ldquo;{better}&rdquo;</p>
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
      `Conversation shape: about **${userTurns}** of your turns and **${aiTurns}** from Hatch — use this page (and the radar) to see how tone, pacing, objections, and talk/listen balance showed up together.`,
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
  practiceLabel,
  userTurns,
  aiTurns,
}: {
  scores: SessionScores;
  overall: number;
  tier: { label: string; color: string };
  scoreData: ScoreData;
  customerName: string;
  practiceLabel: string;
  userTurns: number;
  aiTurns: number;
}) {
  const { strongest, stretch } = computeSkillSpread(scores);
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
  const memoryThree = [
    scoreData.strengths[0],
    scoreData.improvements[0],
    scoreData.next_steps[0],
  ].filter((x): x is string => Boolean(x && x.trim()));

  return (
    <section
      className="overflow-hidden rounded-2xl border shadow-lg border-[color:var(--line2)]"
      style={{
        background: 'var(--s1)',
      }}
    >
      <div className="border-b px-5 py-4 sm:px-8 sm:py-5 border-[color:var(--line2)] bg-[color:var(--s2)]">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[color:var(--blue)]/12 ring-1 ring-[color:var(--bb)]">
            <Brain className="h-6 w-6 text-[color:var(--blue)]" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[color:var(--blue)]">Hatch session debrief</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-2xl">
              Everything you need to know from this call
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[color:var(--t2)]">
              No digging required — we combine your scores, strengths, gaps, and practice context into one story so you
              can leave with clarity on <span className="text-[color:var(--t1)]">who you were in this conversation</span> and what
              to do next.
            </p>
          </div>
        </div>
      </div>
      <div className="space-y-6 p-4 sm:p-8 sm:pt-6">
        <div className="rounded-xl border p-4 sm:p-5 border-[color:var(--line2)] bg-[color:var(--s2)]">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--t2)]">The headline</h3>
          <ul className="mt-3 space-y-3 text-sm leading-relaxed text-[color:var(--t2)]">
            {paragraphs.map((p, i) => {
              const parts = p.split(/\*\*(.+?)\*\*/g);
              return (
                <li key={i} className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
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
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { icon: Target, label: 'Overall', value: String(overall), sub: tier.label, color: tier.color },
            { icon: TrendingUp, label: 'Strongest', value: String(strongest.value), sub: strongest.label, color: strongest.color },
            { icon: Compass, label: 'Stretch focus', value: String(stretch.value), sub: stretch.label, color: stretch.color },
            {
              icon: MessageCircle,
              label: 'Exchange',
              value: `${userTurns + aiTurns}`,
              sub: `${userTurns} you · ${aiTurns} them`,
              color: '#94a3b8',
            },
          ].map((c) => (
            <div
              key={c.label}
              className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]/80 p-4 shadow-sm"
            >
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">
                <c.icon className="h-3.5 w-3.5" style={{ color: c.color }} aria-hidden />
                {c.label}
              </div>
              <p
                className="mt-2 text-2xl font-black tabular-nums text-[color:var(--t1)]"
                style={{ color: c.label === 'Overall' ? c.color : undefined }}
              >
                {c.value}
              </p>
              <p className="mt-0.5 text-xs leading-snug text-[color:var(--t2)]">{c.sub}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-300/90">
              <Sparkles className="h-4 w-4" aria-hidden />
              How you showed up (strengths)
            </h3>
            <p className="mt-2 text-sm text-[color:var(--t2)]">
              Signals the model picked up as authentically strong — lean into these in real calls.
            </p>
            {scoreData.strengths.length ? (
              <ul className="mt-3 space-y-2 text-sm text-[color:var(--t1)]">
                {scoreData.strengths.map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-emerald-400">✓</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-[color:var(--t2)]">No strengths listed yet — try re-running analysis.</p>
            )}
          </div>
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-200/90">
              <Target className="h-4 w-4" aria-hidden />
              Patterns to evolve
            </h3>
            <p className="mt-2 text-sm text-[color:var(--t2)]">
              Not judgment — targeted levers so your next practice rep is sharper.
            </p>
            {scoreData.improvements.length ? (
              <ul className="mt-3 space-y-2 text-sm text-[color:var(--t1)]">
                {scoreData.improvements.map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-amber-300">→</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-[color:var(--t2)]">No improvement notes yet.</p>
            )}
          </div>
        </div>

        {scoreData.next_steps.length > 0 && (
          <div className="rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/6 p-4 sm:p-5">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--blue)]">Before your next practice</h3>
            <p className="mt-2 text-sm text-[color:var(--t2)]">Concrete moves so improvement compounds — not generic advice.</p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[color:var(--t1)]">
              {scoreData.next_steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        )}

        <div className="rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/6 p-4 sm:p-5">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--blue)]">Your practice context</h3>
          <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">
            You practiced with <strong className="text-[color:var(--t1)]">{customerName}</strong> in{' '}
            <strong className="text-[color:var(--t1)]">{practiceLabel}</strong>. Use the scores above as a mirror for{' '}
            <em>this scenario</em> — habits may shift when the buyer or industry changes.
          </p>
        </div>

        {memoryThree.length > 0 && (
          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 sm:p-5">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--blue)]">
              If you remember only three things
            </h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[color:var(--t1)]">
              {memoryThree.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}

// ── Performance web (detailed spider chart) ───────────────────────────────────

const BENCH = 72;

function PerformanceWebChart({
  axes,
  overall,
}: {
  axes: RadarAxis[];
  overall: number;
}) {
  /** Extra canvas margin so axis abbreviations are not clipped (scales with container). */
  const margin = 40;
  const inner = 380;
  const size = inner + 2 * margin;
  const cx = size / 2;
  const cy = size / 2;
  const R = 118;
  const pad = 54;
  const n = Math.max(axes.length, 3);

  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, r: number) => ({
    x: cx + r * Math.cos(angle(i)),
    y: cy + r * Math.sin(angle(i)),
  });

  const rings = [20, 40, 60, 80, 100];

  const benchPolygon = axes
    .map((_, i) => {
      const p = pt(i, (R * BENCH) / 100);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const scorePolygon = axes
    .map((a, i) => {
      const val = (a.value ?? 0) / 100;
      const p = pt(i, R * Math.max(val, 0.04));
      return `${p.x},${p.y}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto h-auto w-full max-w-[min(100%,400px)] drop-shadow-sm"
      role="img"
      aria-label="Multi-axis performance web"
    >
      <defs>
        <radialGradient id="perfWebFill" cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="rgba(79,142,247,0.42)" />
          <stop offset="55%" stopColor="rgba(79,142,247,0.14)" />
          <stop offset="100%" stopColor="rgba(79,142,247,0.04)" />
        </radialGradient>
        <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Web rings */}
      {rings.map((r) => {
        const pts = axes
          .map((_, i) => {
            const p = pt(i, (R * r) / 100);
            return `${p.x},${p.y}`;
          })
          .join(' ');
        return (
          <polygon
            key={r}
            points={pts}
            fill="none"
            stroke="rgba(255,255,255,0.07)"
            strokeWidth="1"
          />
        );
      })}

      {/* Stretch-goal band (72) */}
      <polygon
        points={benchPolygon}
        fill="none"
        stroke="rgba(250,250,250,0.14)"
        strokeWidth="1.2"
        strokeDasharray="5 4"
      />

      {/* Spokes */}
      {axes.map((_, i) => {
        const p = pt(i, R);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={p.x}
            y2={p.y}
            stroke="rgba(255,255,255,0.09)"
            strokeWidth="1"
          />
        );
      })}

      {/* Score area */}
      <polygon
        points={scorePolygon}
        fill="url(#perfWebFill)"
        stroke="var(--blue)"
        strokeWidth="2.25"
        strokeLinejoin="round"
        filter="url(#softGlow)"
      />

      {/* Vertices */}
      {axes.map((a, i) => {
        const val = (a.value ?? 0) / 100;
        const p = pt(i, R * Math.max(val, 0.04));
        return (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={5}
            fill={a.color}
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.5"
          />
        );
      })}

      {/* Axis labels (short — full names in legend) */}
      {axes.map((a, i) => {
        const p = pt(i, R + pad);
        const isLeft = p.x < cx - 10;
        const isRight = p.x > cx + 10;
        const anchor = isLeft ? 'end' : isRight ? 'start' : 'middle';
        return (
          <text
            key={i}
            x={p.x}
            y={p.y + 4}
            textAnchor={anchor}
            dominantBaseline="middle"
            fontSize="10"
            fontWeight="700"
            fill="var(--t2)"
          >
            {a.abbr}
          </text>
        );
      })}

      {/* Centre overall */}
      <text x={cx} y={cy - 10} textAnchor="middle" fontSize="26" fontWeight="800" fill="#F59E0B">
        {Math.round(overall)}
      </text>
      <text x={cx} y={cy + 12} textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--t2)">
        OVERALL
      </text>
    </svg>
  );
}

function PerformanceAxisLegend({ axes }: { axes: RadarAxis[] }) {
  return (
    <div className="mt-4 grid w-full max-w-md grid-cols-2 gap-x-4 gap-y-2 text-left sm:grid-cols-3">
      {axes.map((a) => (
        <div key={a.key} className="flex min-w-0 items-center gap-2">
          <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: a.color }} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-semibold text-[color:var(--t2)]" title={a.label}>
              {a.label}
            </p>
            <p className="text-[11px] font-bold tabular-nums text-[color:var(--t1)]">{a.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function PerformanceStatsStrip({
  axes,
  objectionRaised,
  objectionOvercome,
  wpm,
  fillerCount,
  hasVoiceAi,
}: {
  axes: RadarAxis[];
  objectionRaised: number;
  objectionOvercome: number;
  wpm?: number;
  fillerCount?: number;
  hasVoiceAi: boolean;
}) {
  const sorted = [...axes].sort((a, b) => b.value - a.value);
  const best = sorted[0];
  const stretch = sorted[sorted.length - 1];
  const closePct =
    objectionRaised > 0 ? Math.round((objectionOvercome / objectionRaised) * 100) : null;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div
        className="rounded-xl border border-emerald-500/20 px-3 py-3"
        style={{ background: 'rgba(16,185,129,0.06)' }}
      >
        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/90">Top signal</p>
        <p className="mt-1 truncate text-sm font-semibold text-[color:var(--t1)]" title={best?.label}>
          {best?.label ?? '—'}
        </p>
        <p className="text-2xl font-black tabular-nums" style={{ color: best?.color }}>
          {best?.value ?? '—'}
        </p>
      </div>
      <div
        className="rounded-xl border border-amber-500/20 px-3 py-3"
        style={{ background: 'rgba(245,158,11,0.06)' }}
      >
        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200/90">Biggest stretch</p>
        <p className="mt-1 truncate text-sm font-semibold text-[color:var(--t1)]" title={stretch?.label}>
          {stretch?.label ?? '—'}
        </p>
        <p className="text-2xl font-black tabular-nums text-amber-400">{stretch?.value ?? '—'}</p>
      </div>
      <div
        className="rounded-xl border border-sky-500/20 px-3 py-3"
        style={{ background: 'rgba(14,165,233,0.06)' }}
      >
        <p className="text-[10px] font-bold uppercase tracking-wider text-sky-200/90">Objection outcomes</p>
        <p className="mt-1 text-sm text-[color:var(--t2)]">
          {objectionRaised > 0 ? (
            <>
              <span className="font-bold text-[color:var(--t1)]">{objectionOvercome}</span> of{' '}
              <span className="font-bold text-[color:var(--t1)]">{objectionRaised}</span> moved past
            </>
          ) : (
            'No objections tagged in this transcript'
          )}
        </p>
        {closePct !== null ? (
          <p className="mt-1 text-2xl font-black tabular-nums text-sky-300">{closePct}%</p>
        ) : (
          <p className="mt-1 text-xs text-[color:var(--t2)]">—</p>
        )}
      </div>
      <div
        className="rounded-xl border border-violet-500/20 px-3 py-3"
        style={{ background: 'rgba(139,92,246,0.07)' }}
      >
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-200/90">
          <Mic2 className="h-3 w-3" />
          Voice Hatch layer
        </p>
        {hasVoiceAi ? (
          <>
            <p className="mt-1 text-sm text-[color:var(--t2)]">
              {typeof wpm === 'number' && wpm > 0 ? (
                <>
                  ~<span className="font-bold text-[color:var(--t1)]">{wpm}</span> WPM
                </>
              ) : (
                'Pace & tone modeled from your recording'
              )}
            </p>
            <p className="mt-0.5 text-xs text-[color:var(--t2)]">
              {typeof fillerCount === 'number' ? (
                <>
                  <span className="font-semibold text-[color:var(--t2)]">{fillerCount}</span> filler words flagged
                </>
              ) : (
                'Filler estimate from audio model'
              )}
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm leading-snug text-[color:var(--t2)]">
            No separate audio breakdown — vocal spokes mirror your session scores. Record with mic next time for a fuller
            web.
          </p>
        )}
      </div>
    </div>
  );
}

function MiniDimensionHeatmap({ axes }: { axes: RadarAxis[] }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[color:var(--t2)]">
        <BarChart3 className="h-3.5 w-3.5 text-[color:var(--blue)]" />
        Relative heat (all dimensions)
      </div>
      <div className="flex flex-wrap gap-1.5">
        {axes.map((a) => {
          const heat = Math.max(0, Math.min(1, a.value / 100));
          return (
            <div
              key={a.key}
              className="h-9 min-w-[44px] flex-1 rounded-lg border border-[color:var(--line2)] sm:min-w-[52px]"
              style={{
                backgroundColor: a.color,
                opacity: 0.22 + heat * 0.78,
                boxShadow: 'inset 0 -2px 0 rgba(0,0,0,0.35)',
              }}
              title={`${a.label}: ${a.value}`}
            />
          );
        })}
      </div>
    </div>
  );
}

// ── Score bar ─────────────────────────────────────────────────────────────────

function ScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
  const tier = scoreTier(value);
  return (
    <div className="flex items-center gap-4">
      <div className="w-36 truncate text-xs font-semibold text-[color:var(--t2)]">{label}</div>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--line2)]">
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${value}%`, background: color }} />
      </div>
      <div className="w-10 text-right text-sm font-bold tabular-nums" style={{ color }}>{Math.round(value)}</div>
      <div className="w-28 text-xs font-medium" style={{ color: tier.color }}>{tier.label}</div>
    </div>
  );
}

/** Internal navigation only — avoids open redirects via return_to. */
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
  const [showObjDetails,    setShowObjDetails]    = useState(false);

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

  const buyerPlaybook = useMemo(() => (persona ? deriveBuyerPlaybook(persona) : null), [persona]);

  const radarAxes = useMemo(() => {
    const s = scoreData?.scores;
    if (!s) return [] as RadarAxis[];
    return buildRadarAxes(s, scoreData);
  }, [scoreData]);

  const audioMetricsBlock = scoreData?.metrics?.audio as
    | { estimated_wpm?: number; filler_word_count?: number; notable_fillers?: string[] }
    | undefined;
  const audioScoresForUi = scoreData?.metrics?.audio_scores as Record<string, number> | undefined;
  const hasVoiceAi = typeof audioScoresForUi?.vocal_confidence === 'number';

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
  if (urlHatchModuleAssessment) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[color:var(--bg)]">
        <div
          className="h-12 w-12 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]"
          aria-hidden
        />
      </div>
    );
  }

  // ── Loading ────────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <ProtectedRoute><AppShell>
        <div className="flex h-screen items-center justify-center bg-[color:var(--bg)]">
          <div className="text-center">
            <div className="inline-block h-12 w-12 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
            <p className="mt-4 font-medium text-[color:var(--t2)]">Loading results…</p>
          </div>
        </div>
      </AppShell></ProtectedRoute>
    );
  }

  if (loadError || !session) {
    return (
      <ProtectedRoute><AppShell>
        <div className="flex h-screen items-center justify-center bg-[color:var(--bg)] px-4">
          <div className="max-w-md rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-8 text-center shadow-lg">
            <h2 className="mb-4 text-2xl font-bold tracking-tight text-[color:var(--t1)]">Error loading results</h2>
            <p className="mb-6 text-[color:var(--t2)]">{loadError || 'Session not found'}</p>
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              {safeReturnTo && (
                <Button
                  onClick={() => router.push(safeReturnTo)}
                  className="rounded-lg bg-[color:var(--blue)] font-bold text-white hover:bg-[color:var(--blue-h)]"
                >
                  Back to module
                </Button>
              )}
              <Button
                onClick={() => router.push('/training')}
                className="rounded-lg bg-[color:var(--blue)] font-bold text-white hover:bg-[color:var(--blue-h)]"
              >
                Back to Training
              </Button>
            </div>
          </div>
        </div>
      </AppShell></ProtectedRoute>
    );
  }

  const scores = scoreData?.scores;
  const overall = Math.round(scores?.overall ?? 0);
  const tier = scoreTier(overall);

  return (
    <ProtectedRoute><AppShell>
      <div className="sn-dashboard-readable mx-auto w-full max-w-[1400px] space-y-6 bg-[color:var(--bg)] px-6 pb-10 pt-6 text-[color:var(--t1)] lg:px-10">

        {/* ── Header ── */}
        <div className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-6 sm:flex-row sm:items-start sm:justify-between">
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
            <p className="mt-2 max-w-[56ch] text-[13px] leading-snug text-[color:var(--t2)]">
              Session with <span className="font-semibold text-[color:var(--t1)]">{customerName}</span> at {companyName}
              {persona?.personality_type_16 && (
                <span
                  className="ml-2 inline-flex items-center rounded-full border border-[color:var(--bb)] bg-[color:var(--blue)]/10 px-2 py-0.5 text-[11px] font-semibold text-[color:var(--blue)]"
                >
                  {persona.personality_type_16}
                </span>
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {transcript.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={handleDownloadTranscript}
                className={cn(
                  'rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)] font-semibold text-[color:var(--t1)]',
                  'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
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
                  'rounded-lg border-[color:var(--bb)] bg-[color:var(--blue)]/8 font-semibold text-[color:var(--t1)]',
                  'hover:bg-[color:var(--blue)]/14 disabled:opacity-50',
                )}
                title="Re-runs full Hatch scoring and debrief from your transcript"
              >
                <Sparkles className="mr-2 h-4 w-4 text-[color:var(--blue)]" />
                Re-run Hatch analysis
              </Button>
            )}
          </div>
        </div>

        {/* ── Generating banner ── */}
        {isGenerating && (
          <div className="flex items-center gap-3 rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/8 px-4 py-3 text-[color:var(--t1)]">
            <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
            <span className="text-[13px] font-medium text-[color:var(--t2)]">Analysing your performance with Hatch…</span>
          </div>
        )}

        {/* ── Scoring error ── */}
        {scoringError && !isGenerating && (
          <div className="flex flex-col gap-3 rounded-xl border border-red-500/25 bg-red-500/8 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[13px] font-medium text-red-200">{scoringError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                scoreTriggeredRef.current = false;
                void triggerScoring({ force: true });
              }}
              className="shrink-0 gap-2 rounded-lg border-red-500/35 bg-transparent font-semibold text-red-200 hover:bg-red-500/10"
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
            practiceLabel={companyName}
            userTurns={userTurns}
            aiTurns={aiTurns}
          />
        )}

        {/* ══════════════════════════════════════════
            MAIN ANALYSIS ROW — performance web + breakdown
        ══════════════════════════════════════════ */}
        {scores && (
        <div
          className="overflow-hidden rounded-2xl border border-[color:var(--line2)] shadow-lg"
          style={{ background: 'var(--s1)' }}
        >
            <div className="grid grid-cols-1 gap-0 lg:grid-cols-[minmax(280px,420px)_1fr]">
              {/* ── Performance web ── */}
              <div className="flex flex-col items-center border-b p-6 lg:border-b-0 lg:border-r lg:py-8 border-[color:var(--line2)] bg-[color:var(--s2)]">
                <div className="mb-3 w-full max-w-md text-center">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                    Multi-axis performance web
                  </p>
                  <p className="mt-1.5 text-[13px] font-semibold leading-snug text-[color:var(--t1)]">
                    Session, voice, and objection spokes
                  </p>
                  <p className="mx-auto mt-1 max-w-[min(100%,22rem)] text-[12px] leading-relaxed text-[color:var(--t2)]">
                    Nine spokes: session skills, voice Hatch when recorded, and live objection outcomes. Dashed ring ≈{' '}
                    {BENCH} stretch goal.
                  </p>
                </div>
                <div className="w-full overflow-x-auto overflow-y-visible px-1 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <PerformanceWebChart axes={radarAxes} overall={overall} />
                </div>
                <PerformanceAxisLegend axes={radarAxes} />
                <div className="mt-5 flex items-center gap-3">
                  <span className="text-3xl font-black" style={{ color: tier.color }}>
                    {overall}
                  </span>
                  <div>
                    <p className="text-xs font-semibold" style={{ color: tier.color }}>
                      {tier.label}
                    </p>
                    <p className="text-xs text-[color:var(--t2)]">Composite session score / 100</p>
                  </div>
                </div>
                {scoreData?.xp_awarded !== undefined && scoreData.xp_awarded > 0 && (
                  <div
                    className="mt-4 rounded-xl px-4 py-2 text-sm font-bold"
                    style={{
                      background: 'rgba(245,158,11,0.12)',
                      color: '#F59E0B',
                      border: '1px solid rgba(245,158,11,0.25)',
                    }}
                  >
                    +{scoreData.xp_awarded} XP Earned
                  </div>
                )}
              </div>

              {/* ── Insights + score bars + objections ── */}
              <div className="space-y-5 p-6 lg:py-8">
                <PerformanceStatsStrip
                  axes={radarAxes}
                  objectionRaised={scoreData?.objections?.total_raised ?? 0}
                  objectionOvercome={scoreData?.objections?.total_overcome ?? 0}
                  wpm={audioMetricsBlock?.estimated_wpm}
                  fillerCount={audioMetricsBlock?.filler_word_count}
                  hasVoiceAi={hasVoiceAi}
                />

                <MiniDimensionHeatmap axes={radarAxes} />

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--t2)]">
                    Score breakdown (feeds your composite)
                  </h3>
                  <p className="mb-3 text-[11px] text-[color:var(--t2)]">
                    These five dimensions are weighted into your headline result; the web above adds vocal detail when audio
                    is available.
                  </p>
                  <div className="space-y-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                    {SCORE_META.map((m) => (
                      <ScoreBar key={m.key} label={m.label} value={scores[m.key] ?? 0} color={m.color} />
                    ))}
                  </div>
                </div>

              {/* Objections summary */}
              {scoreData?.objections && (
                <div className="border-t border-[color:var(--line2)] pt-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-[color:var(--t2)]">
                      Objections handled
                    </h4>
                    <span className="text-sm font-bold text-[color:var(--t1)]">
                      {scoreData.objections.total_overcome}/{scoreData.objections.total_raised}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--line2)]">
                    <div className="h-full rounded-full bg-[color:var(--blue)] transition-all"
                      style={{
                        width: scoreData.objections.total_raised > 0
                          ? `${(scoreData.objections.total_overcome / scoreData.objections.total_raised) * 100}%`
                          : '0%'
                      }} />
                  </div>
                  {scoreData.objections.details?.length > 0 && (
                    <button
                      onClick={() => setShowObjDetails(p => !p)}
                      className="mt-3 flex items-center gap-1 text-xs font-semibold text-[color:var(--blue)] hover:underline"
                    >
                      {showObjDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      {showObjDetails ? 'Hide' : 'Show'} objection details
                    </button>
                  )}
                  {showObjDetails && scoreData.objections.details.map((d, i) => {
                    const clipStart = d.clip_start_ms
                    const clipEnd = d.clip_end_ms
                    const hasClip =
                      typeof clipStart === 'number' &&
                      typeof clipEnd === 'number' &&
                      !Number.isNaN(clipStart) &&
                      !Number.isNaN(clipEnd)
                    return (
                    <div
                      key={i}
                      className="mt-3 space-y-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[color:var(--t1)]">{d.objection}</span>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${d.overcome ? 'text-emerald-800 bg-emerald-500/15 dark:text-green-400 dark:bg-green-400/10' : 'text-red-800 bg-red-500/15 dark:text-red-400 dark:bg-red-400/10'}`}>
                          {d.overcome ? '✓ Handled' : '✗ Missed'}
                        </span>
                      </div>
                      {hasClip && (
                        <ObjectionClipPlayer
                          transcript={transcript}
                          clipStartMs={clipStart!}
                          clipEndMs={clipEnd!}
                        />
                      )}
                      {!hasClip && (
                        <p className="text-[11px] text-[color:var(--t2)]">
                          📋 No audio clip markers for this objection — see transcript below when timestamps are unavailable.
                        </p>
                      )}
                      <p className="text-[color:var(--t2)]">
                        <strong className="text-[color:var(--t1)]">Your response:</strong> {d.rep_response}
                      </p>
                      {d.better_response && (
                        <p className="text-[color:var(--blue)]">
                          <strong>Better approach:</strong> {d.better_response}
                        </p>
                      )}
                    </div>
                    )
                  })}
                </div>
              )}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════
            PERSONA PROFILE (if available)
        ══════════════════════════════════════════ */}
        {persona && (
          <div
            className="rounded-2xl border p-6 shadow-sm border-[color:var(--line2)] bg-[color:var(--s1)]"
          >
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--t2)]">
                  Buyer you practiced with
                </h3>
                <p className="mt-1 text-lg font-bold text-[color:var(--t1)]">{persona.name}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {persona.industry ? (
                    <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-0.5 text-[11px] font-semibold text-[color:var(--t1)]">
                      {persona.industry}
                    </span>
                  ) : null}
                  {persona.persona_cluster ? (
                    <span className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{ borderColor: 'color-mix(in oklab, var(--blue) 30%, transparent)', background: 'color-mix(in oklab, var(--blue) 10%, var(--s1))', color: 'var(--blue)' }}>
                      {persona.persona_cluster}
                    </span>
                  ) : null}
                  {persona.personality_type_16 ? (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                      style={{
                        background: 'color-mix(in oklab, var(--blue) 10%, var(--s1))',
                        color: 'var(--blue)',
                        border: '1px solid color-mix(in oklab, var(--blue) 30%, transparent)',
                      }}
                    >
                      {persona.personality_type_16}
                    </span>
                  ) : null}
                  {persona.age_range || persona.gender ? (
                    <span className="rounded-full border border-[color:var(--line2)] px-2.5 py-0.5 text-[11px] text-[color:var(--t2)]">
                      {[persona.gender, persona.age_range].filter(Boolean).join(' · ')}
                    </span>
                  ) : null}
                </div>
              </div>
              {persona.disc_type ? (
                <div
                  className="rounded-xl border px-4 py-3 text-center border-[color:var(--line2)] bg-[color:var(--s2)]"
                  style={{ minWidth: 88 }}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--t2)]">DISC</p>
                  <p className="text-3xl font-black tabular-nums text-[color:var(--t1)]">{persona.disc_type}</p>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* OCEAN */}
              <div className="space-y-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-[color:var(--t2)]">OCEAN profile</p>
                {persona.big5_traits && Object.keys(persona.big5_traits).length > 0 ? (
                  Object.entries(persona.big5_traits).map(([k, v]) => {
                    const score100 = normalizeBig5To100(v as number);
                    const colors: Record<string, string> = {
                      openness: '#3B82F6',
                      conscientiousness: '#8B5CF6',
                      extraversion: '#F59E0B',
                      agreeableness: '#22C55E',
                      neuroticism: '#E53935',
                    };
                    const col = colors[k] || '#E53935';
                    return (
                      <div key={k}>
                        <div className="mb-1 flex justify-between">
                          <span className="text-xs font-semibold capitalize text-[color:var(--t2)]">{k}</span>
                          <span className="text-xs font-bold tabular-nums" style={{ color: col }}>
                            {score100}/100
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--line2)]">
                          <div className="h-full rounded-full" style={{ width: `${score100}%`, background: col }} />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-sm leading-relaxed text-[color:var(--t2)]">
                    Big Five (OCEAN) scores are shown when this persona was generated with trait data. You can still use
                    DISC, tone, and scenario background below to calibrate your approach.
                  </p>
                )}
              </div>

              {/* Core profile */}
              <div className="space-y-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-[color:var(--t2)]">How they show up</p>
                {persona.tone ? (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">Communication style</p>
                    <p className="mt-1 text-sm leading-relaxed text-[color:var(--t1)]">{persona.tone}</p>
                  </div>
                ) : null}
                {persona.background ? (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">Background</p>
                    <p className="mt-1 text-sm leading-relaxed text-[color:var(--t2)]">{persona.background}</p>
                  </div>
                ) : null}
                {persona.objection_patterns && persona.objection_patterns.length > 0 ? (
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                      Likely pushback
                    </p>
                    <ul className="list-inside list-disc space-y-1 text-sm text-[color:var(--t2)]">
                      {persona.objection_patterns.slice(0, 8).map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              {/* Derived playbook */}
              {buyerPlaybook ? (
                <div className="space-y-4 rounded-xl border p-4"
                  style={{ borderColor: 'color-mix(in oklab, var(--blue) 25%, transparent)', background: 'color-mix(in oklab, var(--blue) 6%, var(--s2))' }}>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[color:var(--blue)]">
                    Engagement playbook
                  </p>
                  <p className="text-[11px] leading-relaxed text-[color:var(--t2)]">
                    Coach-style cues derived from this buyer&apos;s profile (DISC, tone, objections) — use them to steer
                    rapport and momentum on the next run.
                  </p>
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">
                      <Heart className="h-3.5 w-3.5 text-[color:var(--blue)]" />
                      Build rapport
                    </p>
                    <ul className="space-y-1.5 text-sm text-[color:var(--t1)]">
                      {buyerPlaybook.rapport.map((line, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="text-violet-400">→</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">
                      <Crosshair className="h-3.5 w-3.5 text-[color:var(--blue)]" />
                      Practice targets
                    </p>
                    <ul className="space-y-1.5 text-sm text-[color:var(--t1)]">
                      {buyerPlaybook.targets.map((line, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="text-sky-400">→</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {buyerPlaybook.watchouts.length > 0 ? (
                    <div>
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">Watch-outs</p>
                      <ul className="space-y-1 text-sm text-[color:var(--t2)]">
                        {buyerPlaybook.watchouts.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════
            CONVERSATION TRANSCRIPT
        ══════════════════════════════════════════ */}
        <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] overflow-hidden">
          <button
            onClick={() => setShowTranscript(p => !p)}
            className="flex w-full items-center justify-between px-6 py-4 transition-colors hover:bg-[color:var(--s2)]/60"
          >
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-bold text-[color:var(--t1)]">Conversation transcript</h3>
              {transcript.length > 0 && (
                <span className="rounded-full bg-[color:var(--s2)] px-2 py-0.5 text-xs font-semibold text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]">
                  {transcript.length} messages
                </span>
              )}
            </div>
            {showTranscript
              ? <ChevronUp className="h-4 w-4 text-[color:var(--t2)]" />
              : <ChevronDown className="h-4 w-4 text-[color:var(--t2)]" />}
          </button>

          {showTranscript && (
            <div
              className="max-h-[560px] space-y-4 overflow-y-auto border-t px-6 py-5 border-[color:var(--line2)] bg-[color:var(--s2)]"
            >
              {transcript.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-[color:var(--t2)]">No transcript available for this session.</p>
                </div>
              ) : (
                <>
                  {scoreData && userTurnCoaching.length === 0 && userTurns > 0 && !isGenerating && (
                    <div
                      className="rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/8 px-4 py-3 text-sm text-[color:var(--t2)]"
                    >
                      <span className="font-semibold text-[color:var(--blue)]">Line-by-line Hatch coaching</span> will appear here
                      after analysis finishes. If you don&apos;t see cards under your lines, tap{' '}
                      <span className="font-semibold text-[color:var(--t1)]">Re-run Hatch analysis</span>.
                    </div>
                  )}
                  {transcript.map((msg, i) => {
                    const coachRow = msg.speaker === 'user' ? coachingByIndex.get(i) : undefined;
                    return (
                      <div key={i} className="w-full">
                        <div className={`flex gap-3 ${msg.speaker === 'user' ? 'justify-end' : 'justify-start'}`}>
                          {msg.speaker === 'ai' && (
                            <div
                              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full"
                              style={{
                                background: 'rgba(59,130,246,0.15)',
                                border: '1px solid rgba(59,130,246,0.3)',
                              }}
                            >
                              <Bot className="h-4 w-4 text-blue-400" />
                            </div>
                          )}
                          <div
                            className={`min-w-0 max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                              msg.speaker === 'user'
                                ? 'rounded-tr-sm bg-[color:var(--blue)] text-white'
                                : 'rounded-tl-sm border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]'
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-4">
                              <span className="text-[10px] font-bold uppercase opacity-70">
                                {msg.speaker === 'user'
                                  ? 'You'
                                  : isHatchModuleAssessment && hatchProspectName
                                    ? hatchProspectName
                                    : persona?.name || 'Hatch Persona'}
                              </span>
                              <span className="text-[10px] opacity-50">{fmt(msg.timestamp)}</span>
                            </div>
                            <p className="leading-relaxed">{msg.text}</p>
                          </div>
                          {msg.speaker === 'user' && (
                            <div
                              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full"
                              style={{
                                background: 'rgba(45,212,191,0.15)',
                                border: '1px solid rgba(45,212,191,0.3)',
                              }}
                            >
                              <User className="h-4 w-4 text-red-700 dark:text-red-400" />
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
                </>
              )}
            </div>
          )}
        </div>

        {/* ── Practice Again / Back / Continue module ── */}
        <div className="flex flex-wrap gap-3 border-t border-[color:var(--line2)] pt-6">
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
                variant="outline"
                className={cn(
                  'rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)] font-semibold text-[color:var(--t1)]',
                  'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                )}
              >
                Back to Training
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                onClick={() => router.push('/training')}
                variant="outline"
                className={cn(
                  'rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)] font-semibold text-[color:var(--t1)]',
                  'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                )}
              >
                Back to Training
              </Button>
              {safeReturnTo && (
                <Button
                  type="button"
                  onClick={() => router.push(safeReturnTo)}
                  variant="outline"
                  className={cn(
                    'rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)] font-semibold text-[color:var(--t1)]',
                    'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  Back to module
                </Button>
              )}
              <Button
                type="button"
                onClick={() => {
                  if (isScenarioPractice) {
                    router.push('/training');
                  } else {
                    router.push('/training/preparation?mode=ai-practice');
                  }
                }}
                className="rounded-lg bg-[color:var(--blue)] font-bold text-white shadow-sm hover:bg-[color:var(--blue-h)]"
              >
                Practice again
              </Button>
            </>
          )}
        </div>
      </div>
    </AppShell></ProtectedRoute>
  );
}

export default function ResultsPage({ params }: { params: { sessionId?: string } }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[color:var(--bg)]">
          <div className="h-12 w-12 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
        </div>
      }
    >
      <ResultsPageInner params={params} />
    </Suspense>
  );
}
