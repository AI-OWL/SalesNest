'use client';

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  Suspense,
} from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { TrainingResultsRouteLoading } from '@/features/training/components/TrainingResultsRouteLoading';
import { PracticePersonaCard } from '@/features/training/components/PracticePersonaCard';
import { DeliveryCoachingNote } from '@/features/delivery-coaching/DeliveryCoachingNote';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCw,
  Download,
  Brain,
  Target,
  ThumbsUp,
  TrendingUp,
  Compass,
  Flag,
  MessageCircle,
} from 'lucide-react';
import { FlagOutdatedDialog } from '@/features/company-information/FlagOutdatedDialog';
import { practiceFieldForSituation } from '@/features/company-information/fieldFlagging';
import { api } from '@/lib/api/authFetch';
import {
  learnerSpokeEnough,
  normalizeTranscriptMessages,
} from '@/features/training/normalizeTranscript';
import {
  buildPracticeAgainHref,
  parsePracticeAgainMeta,
} from '@/features/training/practiceAgainHref';
import { cn } from '@/lib/utils';
import { humanizeDisplayList, humanizeDisplayText, PRACTICE_AGAIN_WITH_HATCH } from '@/lib/copy/humanize';
import { TrainingPostCallCoachingSections } from '@/components/training/TrainingPostCallCoachingSections';
import { parseUserTurnCoachingFromMetrics } from '@/features/training/coachingMetricDetail';
import { CallRecordingReplay } from '@/features/training/components/CallRecordingReplay';
import { CallScoreboard } from '@/features/practice-personas/CallScoreboard';
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { PostCallBanner } from '@/components/training/PostCallBanner';
import {
  TooShortSessionNotice,
  type SessionInsufficientReason,
} from '@/components/post-call/TooShortSessionNotice';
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
  duration_seconds?: number | null;
  duration?: number | null;
  metadata?: {
    flow?: string;
    mode?: string;
    scenario_title?: string;
    scenario_id?: string;
    situation_kind?: string;
    prospect_name?: string;
    prospect_role?: string;
    module_title?: string;
    evaluation_status?: string;
    overall_score_suppressed?: boolean;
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
  { key: 'tonality',          label: 'Tonality',            color: '#3B82F6' },
  { key: 'pacing',            label: 'Pacing',                color: '#0D9488' },
  { key: 'objection_handling',label: 'Objection handling',  color: '#E53935' },
  { key: 'talk_listen_ratio', label: 'Talk / listen balance', color: '#22C55E' },
  { key: 'overall',           label: 'Overall score',       color: '#F59E0B' },
];

function scoreTier(s: number) {
  if (s >= 80) return { label: 'Crushing it',     color: '#22C55E' };
  if (s >= 65) return { label: 'Solid work',      color: '#3B82F6' };
  if (s >= 50) return { label: 'Getting there',   color: '#F59E0B' };
  return           { label: 'Keep practicing', color: '#E53935' };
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

function computeSkillSpread(
  scores: SessionScores,
  metrics?: Record<string, unknown>,
  objections?: ObjectionAnalysis,
) {
  const objApplicable =
    metrics?.objection_handling_applicable !== false &&
    scores.objection_handling !== null &&
    scores.objection_handling !== undefined &&
    ((objections?.total_raised ?? 0) > 0 || metrics?.objection_handling_applicable === true || scores.objection_handling > 0);

  const dims = SCORE_META.filter((m) => m.key !== 'overall').map((m) => {
    const isObj = m.key === 'objection_handling';
    const raw = scores[m.key];
    const applicable = !isObj || objApplicable;
    const num = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : null;
    return {
      ...m,
      applicable: applicable && num !== null,
      value: applicable && num !== null ? num : 0,
      displayValue: applicable && num !== null ? num : null,
    };
  });

  const active = dims.filter((d) => d.applicable);
  const sorted = [...(active.length > 0 ? active : dims)].sort((a, b) => b.value - a.value);
  return {
    strongest: sorted[0]!,
    stretch: sorted[sorted.length - 1]!,
    dims,
    objectionApplicable: objApplicable,
  };
}

/** Plain-language AI debrief from scored dimensions + narrative lists — no extra research required. */
function buildDebriefNarrative(
  overall: number,
  tier: { label: string; color: string },
  strongest: { label: string; value: number },
  stretch: { label: string; value: number },
  _strengths: string[],
  _improvements: string[],
  objections: ObjectionAnalysis | undefined,
  customerName: string,
  userTurns: number,
  aiTurns: number,
): string[] {
  const lines: string[] = [];
  // Strengths / improvements stay in the "What landed" / "Level up next" grids only —
  // embedding them here duplicated the same feedback on one screen.

  lines.push(
    `You scored **${overall}/100** (${tier.label}). Your best move today was **${strongest.label}** (${strongest.value}). Next time, give **${stretch.label}** (${stretch.value}) a little extra love.`,
  );
  if (objections && objections.total_raised > 0) {
    const pct =
      objections.total_raised > 0
        ? Math.round((objections.total_overcome / objections.total_raised) * 100)
        : 0;
    lines.push(
      `${customerName} pushed back ${objections.total_raised} time${objections.total_raised === 1 ? '' : 's'}. You handled ${objections.total_overcome} of them (${pct}% in this run). Not bad. Not perfect. Room to grow.`,
    );
  }
  if (userTurns + aiTurns > 0) {
    lines.push(
      `You spoke **${userTurns}** times. ${customerName} spoke **${aiTurns}** times. Open **What happened** below for coaching, then the full transcript.`,
    );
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
  practiceCtaLabel,
}: {
  scores: SessionScores;
  overall: number;
  tier: { label: string; color: string };
  scoreData: ScoreData;
  customerName: string;
  userTurns: number;
  aiTurns: number;
  onPracticeWithBot?: () => void;
  practiceCtaLabel?: string;
}) {
  const { strongest, stretch, dims, objectionApplicable } = computeSkillSpread(
    scores,
    scoreData.metrics,
    scoreData.objections,
  );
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
  const landedItems = humanizeDisplayList(scoreData.strengths);
  const levelUpItems = humanizeDisplayList(scoreData.improvements);
  const feedbackRowCount = Math.max(landedItems.length, levelUpItems.length, 1);
  const objectionsList = Array.isArray(scoreData.objections?.details)
    ? scoreData.objections.details
    : [];
  const totalRaised = scoreData.objections?.total_raised ?? objectionsList.length;
  const totalOvercome = scoreData.objections?.total_overcome ?? 0;

  return (
    <section className="space-y-8">
      <div>
        <div className="flex items-center gap-2.5">
          <Brain className="h-5 w-5 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <h2 className="text-sn-md font-semibold text-[color:var(--t1)]">Your debrief</h2>
        </div>
        {paragraphs.length > 0 ? (
          <ul className="mt-4 space-y-3 text-sn-base leading-relaxed text-[color:var(--t2)]">
            {paragraphs.slice(0, 3).map((p, i) => {
              const parts = p.split(/\*\*(.+?)\*\*/g);
              return (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                  <span>
                    {parts.map((part, j) =>
                      j % 2 === 1 ? (
                        <strong key={j} className="text-[color:var(--t1)]">
                          {humanizeDisplayText(part)}
                        </strong>
                      ) : (
                        humanizeDisplayText(part)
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

      {/* Skill breakdown visual graph + strict objection readout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                Skill breakdown
              </h3>
              <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                Weighted into your {overall}/100 overall score
              </p>
            </div>
            <span className="rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-sn-xs font-semibold tabular-nums text-[color:var(--t1)]">
              {overall}/100
            </span>
          </div>
          <div className="mt-5 space-y-4">
            {dims.map((d) => {
              const pct = d.applicable ? Math.max(0, Math.min(100, d.value)) : 0;
              return (
                <div key={d.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sn-xs">
                    <span className="font-medium text-[color:var(--t1)]">{d.label}</span>
                    {d.applicable ? (
                      <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                        {d.value}
                        <span className="text-[color:var(--t3)]">/100</span>
                      </span>
                    ) : (
                      <span className="rounded-full bg-[color:var(--s3)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--t3)]">
                        N/A · No objections raised
                      </span>
                    )}
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: d.applicable ? `${pct}%` : '0%',
                        backgroundColor: d.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                Objection handling
              </h3>
              <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                Strictly graded only on objections raised on this call
              </p>
            </div>
            {objectionApplicable && totalRaised > 0 ? (
              <span className="rounded-full bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] px-2.5 py-1 text-sn-xs font-semibold tabular-nums text-[color:var(--blue)]">
                {totalOvercome}/{totalRaised} overcome
              </span>
            ) : (
              <span className="rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--t3)]">
                Not scored
              </span>
            )}
          </div>

          {!objectionApplicable || totalRaised === 0 ? (
            <div className="mt-4 rounded-xl bg-[color:var(--s3)] px-4 py-4">
              <p className="text-sn-sm font-medium text-[color:var(--t1)]">
                No objections were raised on this call
              </p>
              <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t3)]">
                Objection handling was excluded from your overall score so you are only graded on
                skills you actually demonstrated. Pick Hard or Hardcore difficulty to practice tough pushback.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {objectionsList.slice(0, 4).map((obj, idx) => (
                <li
                  key={idx}
                  className="rounded-xl bg-[color:var(--s3)] px-3.5 py-3 text-sn-xs leading-relaxed"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[color:var(--t1)]">
                      &ldquo;{humanizeDisplayText(obj.objection)}&rdquo;
                    </p>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        obj.overcome
                          ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
                          : 'bg-[color:var(--rt)] text-[color:var(--r)]',
                      )}
                    >
                      {obj.overcome ? 'Overcome' : 'Missed'}
                    </span>
                  </div>
                  {obj.rep_response ? (
                    <p className="mt-1.5 text-[color:var(--t2)]">
                      <span className="font-medium text-[color:var(--t3)]">You said: </span>
                      {humanizeDisplayText(obj.rep_response)}
                    </p>
                  ) : null}
                  {obj.better_response ? (
                    <p className="mt-1 text-[color:var(--t1)]">
                      <span className="font-medium text-[color:var(--blue)]">Better response: </span>
                      {humanizeDisplayText(obj.better_response)}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {/* Mobile: stacked sections */}
        <div className="space-y-6 md:hidden">
          <div>
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-xl',
                  REP_KPI_ICON_SHELL.emerald,
                )}
              >
                <ThumbsUp className="size-[18px]" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                  What landed
                </h3>
                <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">Stuff you did well on this call</p>
              </div>
            </div>
            {landedItems.length ? (
              <ul className="mt-4 space-y-2.5">
                {landedItems.map((s, i) => (
                  <li
                    key={i}
                    className="flex gap-3 rounded-xl bg-emerald-500/[0.08] px-3.5 py-3 ring-1 ring-inset ring-emerald-500/20"
                  >
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                      <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                    </span>
                    <span className="text-sn-sm leading-relaxed text-[color:var(--t1)]">{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sn-sm leading-relaxed text-[color:var(--t3)]">
                Hatch is still thinking. Run another practice and we will call out what clicked.
              </p>
            )}
          </div>
          <div>
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-xl',
                  REP_KPI_ICON_SHELL.amber,
                )}
              >
                <TrendingUp className="size-[18px]" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                  Level up next
                </h3>
                <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">Easy wins for your next rep</p>
              </div>
            </div>
            {levelUpItems.length ? (
              <ul className="mt-4 space-y-2.5">
                {levelUpItems.map((s, i) => (
                  <li
                    key={i}
                    className="flex gap-3 rounded-xl bg-amber-500/[0.08] px-3.5 py-3 ring-1 ring-inset ring-amber-500/20"
                  >
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      <Target className="size-3.5" aria-hidden />
                    </span>
                    <span className="text-sn-sm leading-relaxed text-[color:var(--t1)]">{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sn-sm leading-relaxed text-[color:var(--t3)]">
                Nothing flagged yet. Nice problem to have.
              </p>
            )}
          </div>
        </div>

        {/* Desktop: paired rows so each left/right chip shares the same height */}
        <div className="hidden md:grid md:grid-cols-2 md:items-stretch md:gap-x-8 md:gap-y-2.5">
          <div className="col-start-1 row-start-1 mb-1.5 flex items-start gap-3">
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl',
                REP_KPI_ICON_SHELL.emerald,
              )}
            >
              <ThumbsUp className="size-[18px]" aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                What landed
              </h3>
              <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">Stuff you did well on this call</p>
            </div>
          </div>
          <div className="col-start-2 row-start-1 mb-1.5 flex items-start gap-3">
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl',
                REP_KPI_ICON_SHELL.amber,
              )}
            >
              <TrendingUp className="size-[18px]" aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                Level up next
              </h3>
              <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">Easy wins for your next rep</p>
            </div>
          </div>

          {Array.from({ length: feedbackRowCount }).map((_, i) => (
            <Fragment key={i}>
              <div
                className="col-start-1 flex h-full min-h-0"
                style={{ gridRow: i + 2 }}
              >
                {landedItems[i] ? (
                  <div className="flex h-full w-full gap-3 rounded-xl bg-emerald-500/[0.08] px-3.5 py-3 ring-1 ring-inset ring-emerald-500/20">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                      <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                    </span>
                    <span className="text-sn-sm leading-relaxed text-[color:var(--t1)]">
                      {landedItems[i]}
                    </span>
                  </div>
                ) : i === 0 && landedItems.length === 0 ? (
                  <p className="text-sn-sm leading-relaxed text-[color:var(--t3)]">
                    Hatch is still thinking. Run another practice and we will call out what clicked.
                  </p>
                ) : null}
              </div>
              <div
                className="col-start-2 flex h-full min-h-0"
                style={{ gridRow: i + 2 }}
              >
                {levelUpItems[i] ? (
                  <div className="flex h-full w-full gap-3 rounded-xl bg-amber-500/[0.08] px-3.5 py-3 ring-1 ring-inset ring-amber-500/20">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      <Target className="size-3.5" aria-hidden />
                    </span>
                    <span className="text-sn-sm leading-relaxed text-[color:var(--t1)]">
                      {levelUpItems[i]}
                    </span>
                  </div>
                ) : i === 0 && levelUpItems.length === 0 ? (
                  <p className="text-sn-sm leading-relaxed text-[color:var(--t3)]">
                    Nothing flagged yet. Nice problem to have.
                  </p>
                ) : null}
              </div>
            </Fragment>
          ))}
        </div>

        {scoreData.next_steps.length > 0 ? (
          <div className="relative overflow-hidden rounded-2xl px-1 py-1 sm:px-2">
            <div
              className="pointer-events-none absolute inset-0 rounded-2xl bg-[color:var(--blue)]/[0.06] dark:bg-[color:var(--blue)]/[0.08]"
              aria-hidden
            />
            <div
              className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[color:var(--blue)]/[0.10] blur-3xl dark:bg-[color:var(--blue)]/[0.14]"
              aria-hidden
            />
            <div
              className="pointer-events-none absolute -bottom-24 -left-12 size-48 rounded-full bg-[color:var(--blue)]/[0.07] blur-3xl dark:bg-[color:var(--blue)]/[0.10]"
              aria-hidden
            />
            <div className="relative flex flex-col gap-5 px-4 py-5 sm:px-5 sm:py-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-xl',
                      REP_KPI_ICON_SHELL.sky,
                    )}
                  >
                    <Compass className="size-[18px]" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                      Try this next
                    </h3>
                    <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                      Three small moves for your next call
                    </p>
                  </div>
                </div>
                <ol className="mt-5 space-y-2.5">
                  {humanizeDisplayList(scoreData.next_steps)
                    .slice(0, 3)
                    .map((s, i) => (
                      <li
                        key={i}
                        className="flex gap-3 rounded-xl bg-[color:var(--bg)]/55 px-3.5 py-3 backdrop-blur-sm dark:bg-[color:var(--bg)]/35"
                      >
                        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/15 text-sn-xs font-bold tabular-nums text-[color:var(--blue)]">
                          {i + 1}
                        </span>
                        <span className="text-sn-sm leading-relaxed text-[color:var(--t1)]">{s}</span>
                      </li>
                    ))}
                </ol>
              </div>
              {onPracticeWithBot ? (
                <div className="flex shrink-0 flex-col justify-end lg:min-w-[11.5rem] lg:self-stretch lg:pt-12">
                  <Button
                    type="button"
                    onClick={onPracticeWithBot}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white hover:bg-[color:var(--blue-h)] lg:mt-auto"
                  >
                    {practiceCtaLabel || PRACTICE_AGAIN_WITH_HATCH}
                    <ArrowRight className="size-4" aria-hidden />
                  </Button>
                </div>
              ) : null}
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

function backLabelForReturnTo(safeReturnTo: string | null): string | null {
  if (!safeReturnTo) return 'Back to Training';
  if (safeReturnTo.includes('/training/analyze')) return 'Back to call analysis';
  if (safeReturnTo.includes('/history')) return 'Back to history';
  if (safeReturnTo.startsWith('/open-house')) return 'Back to practice desk';
  if (safeReturnTo.includes('/hatch/learn/modules')) return 'Back to lesson';
  return 'Back';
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
  const [flagDialogOpen,    setFlagDialogOpen]    = useState(false);
  const [insufficientReason, setInsufficientReason] =
    useState<SessionInsufficientReason | null>(null);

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
    if (!sessionId) return false;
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
        const recoverable =
          low.includes('transcript unavailable') ||
          low.includes('session not found') ||
          low.includes('timed out') ||
          low.includes('cancelled') ||
          res.status === 404;
        if (
          low.includes('insufficient conversation') ||
          low.includes('too short') ||
          low.includes('no speech') ||
          low.includes('evaluation is unavailable') ||
          low.includes('analyse') ||
          low.includes('analyze')
        ) {
          setInsufficientReason(
            low.includes('unavailable') ? 'evaluation_unavailable' : 'incomplete',
          );
          setScoringError(null);
          return false;
        }
        setScoringError(
          recoverable
            ? "Analysis isn't ready yet. We'll keep checking. You can also tap Retry."
            : err
        );
        return false;
      }
      if (res.data) {
        setScoreData(res.data);
        setScoringError(null);
        if ((res.data.xp_awarded ?? 0) > 0) {
          try {
            await refreshGamification();
          } catch {
            // Non-fatal; results page should still render.
          }
        }
        return true;
      }
      return false;
    } catch {
      setScoringError("Analysis couldn't complete.");
      return false;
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
              const lines = normalizeTranscriptMessages(tData.transcript);
              if (lines.length) setTranscript(lines);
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

        await Promise.all([
          s.lead_id
            ? api.get<LeadData>(`/api/intelligence/leads/${s.lead_id}`).then(r => { if (r.data) setLead(r.data); })
            : Promise.resolve(),
          s.persona_id
            ? api.get<PersonaData>(`/api/personas/${s.persona_id}`).then(r => { if (r.data) setPersona(r.data); })
            : Promise.resolve(),
        ]);

        const status = String(s.status || '').toLowerCase();
        const evalStatus = String(s.metadata?.evaluation_status || '').toLowerCase();
        if (status === 'abandoned' || evalStatus === 'incomplete') {
          setInsufficientReason(evalStatus === 'incomplete' ? 'incomplete' : 'abandoned');
          setIsGenerating(false);
          return;
        }
        if (evalStatus === 'evaluation_unavailable') {
          setInsufficientReason('evaluation_unavailable');
          setIsGenerating(false);
          return;
        }

        const scoresStatus = String(scoresRes.data?.status || '').toLowerCase();
        if (scoresStatus === 'incomplete' || scoresStatus === 'evaluation_unavailable') {
          setInsufficientReason(
            scoresStatus === 'evaluation_unavailable' ? 'evaluation_unavailable' : 'incomplete',
          );
          setIsGenerating(false);
          return;
        }

        if (scoresRes.data?.status === 'ready' && scoresRes.data.scores) {
          const preview = scoresRes.data.scores.metrics?.source === 'report_card';
          // Never paint the debrief from a report-card preview — that short snapshot
          // then flips to the full LLM narrative and feels like copy "changing back."
          if (!preview) {
            setScoreData(scoresRes.data.scores);
          } else if (!scoreTriggeredRef.current) {
            scoreTriggeredRef.current = true;
            void triggerScoring();
          }
        } else if (!scoreTriggeredRef.current) {
          // Kick scoring once; resilient poll below retries if this races transcript flush.
          // Silent hang-ups are abandoned by the worker / overlay — poll stops on abandoned.
          scoreTriggeredRef.current = true;
          void triggerScoring();
        }

      } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'Failed to load results');
      } finally {
        setIsLoading(false);
      }
    };

    void load();
  }, [sessionId, getToken, triggerScoring, searchParams]);

  // Poll scores (and re-trigger scoring) until ready — hang-up often lands here first.
  // Stop immediately when the worker marks the call abandoned / silent.
  useEffect(() => {
    if (!sessionId || isLoading) return;
    if (insufficientReason) return;
    if (scoreData && scoreData.metrics?.source !== 'report_card') return;

    let cancelled = false;
    let n = 0;
    const max = 90; // ~3 minutes at 2s — hang-up often lands here before scoring finishes
    let tickInFlight = false;
    let postInFlight = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const tick = async () => {
      if (cancelled || tickInFlight) return;
      tickInFlight = true;
      n += 1;
      try {
        if (n === 1 || n % 5 === 0) {
          const sessionRes = await api.get<SessionData>(`/api/training/sessions/${sessionId}`);
          if (sessionRes.data) {
            setSession(sessionRes.data);
            const st = String(sessionRes.data.status || '').toLowerCase();
            const ev = String(sessionRes.data.metadata?.evaluation_status || '').toLowerCase();
            if (st === 'abandoned' || ev === 'incomplete' || ev === 'evaluation_unavailable') {
              setInsufficientReason(
                ev === 'evaluation_unavailable'
                  ? 'evaluation_unavailable'
                  : ev === 'incomplete'
                    ? 'incomplete'
                    : 'abandoned',
              );
              setIsGenerating(false);
              cancelled = true;
              if (intervalId) window.clearInterval(intervalId);
              return;
            }
          }
        }

        const scoresRes = await api.get<{ status: string; scores?: ScoreData }>(
          `/api/scoring/sessions/${sessionId}/scores`
        );
        const pollStatus = String(scoresRes.data?.status || '').toLowerCase();
        if (pollStatus === 'incomplete' || pollStatus === 'evaluation_unavailable') {
          setInsufficientReason(
            pollStatus === 'evaluation_unavailable' ? 'evaluation_unavailable' : 'incomplete',
          );
          setIsGenerating(false);
          cancelled = true;
          if (intervalId) window.clearInterval(intervalId);
          return;
        }
        if (scoresRes.data?.status === 'ready' && scoresRes.data.scores) {
          const preview = scoresRes.data.scores.metrics?.source === 'report_card';
          if (!preview) {
            setScoreData(scoresRes.data.scores);
            setScoringError(null);
            setIsGenerating(false);
            cancelled = true;
            if (intervalId) window.clearInterval(intervalId);
            return;
          }
          // Preview only — keep the loading banner; do not swap debrief copy yet.
        }

        // Re-POST on a backoff schedule so an early race with transcript flush recovers.
        const shouldRetryPost =
          !postInFlight && (n === 1 || n === 4 || n === 10 || n === 20 || n === 35 || n === 50);
        if (shouldRetryPost) {
          postInFlight = true;
          scoreTriggeredRef.current = true;
          try {
            await triggerScoring();
          } finally {
            postInFlight = false;
          }
        }
      } catch {
        /* ignore transient poll errors */
      } finally {
        tickInFlight = false;
        if (!cancelled && n >= max) {
          if (intervalId) window.clearInterval(intervalId);
          setIsGenerating(false);
          setScoringError((prev) =>
            prev ??
              'Analysis is taking longer than usual. Tap Retry. Your transcript is saved.',
          );
        }
      }
    };

    void tick();
    intervalId = setInterval(() => {
      if (n >= max) {
        if (intervalId) window.clearInterval(intervalId);
        return;
      }
      void tick();
    }, 1000);

    return () => {
      cancelled = true;
      if (intervalId) window.clearInterval(intervalId);
    };
    // scoreData is intentionally omitted: report-card previews should not reset the poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, isLoading, triggerScoring, insufficientReason]);

  // After transcript settles: silent calls must not keep a fake "analysis" loading state.
  useEffect(() => {
    if (!sessionId || isLoading || insufficientReason || scoreData) return;
    if (String(session?.status || '').toLowerCase() === 'abandoned') {
      setInsufficientReason('abandoned');
      return;
    }
    if (transcript.length === 0) return;
    if (!learnerSpokeEnough(transcript)) {
      setInsufficientReason('no_speech');
      setIsGenerating(false);
    }
  }, [sessionId, isLoading, insufficientReason, scoreData, session?.status, transcript]);

  // Poll transcript while analysis is still running (call just ended).
  useEffect(() => {
    if (!sessionId || transcript.length > 0) return;
    if (insufficientReason) return;
    if (!isGenerating && scoreData) return;

    let cancelled = false;
    let n = 0;
    const max = 40;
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
          const rows = normalizeTranscriptMessages(tData.transcript);
          if (rows.length > 0) {
            setTranscript(rows);
            clearInterval(id);
          }
        }
      } catch {
        /* ignore */
      }
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [sessionId, transcript.length, isGenerating, scoreData, getToken, insufficientReason]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const sessionMeta = session?.metadata as Record<string, unknown> | undefined;
  const isUploadedCall = sessionMeta?.mode === 'uploaded_call';
  const isScenarioPractice = sessionMeta?.mode === 'scenario_practice';
  const isPlayground = sessionMeta?.mode === 'playground';
  const practiceScenarioId =
    typeof sessionMeta?.scenario_id === 'string' ? sessionMeta.scenario_id : null;
  const practiceFlagField = practiceFieldForSituation(
    typeof sessionMeta?.situation_kind === 'string' ? sessionMeta.situation_kind : null,
  );
  const isHatchModuleAssessment =
    urlMode === 'hatch_module_assessment' || sessionMeta?.mode === 'hatch_module_assessment';
  const scenarioTitle =
    typeof sessionMeta?.scenario_title === 'string' && sessionMeta.scenario_title.trim()
      ? sessionMeta.scenario_title.trim()
      : undefined;
  const hatchProspectName =
    typeof sessionMeta?.prospect_name === 'string' ? sessionMeta.prospect_name.trim() : '';
  const personaName = persona?.name?.trim() || '';
  const leadDisplayName = lead
    ? `${lead.first_name} ${lead.last_name}`.trim() || lead.first_name || ''
    : '';
  const moduleTitle =
    typeof sessionMeta?.module_title === 'string' && sessionMeta.module_title.trim()
      ? sessionMeta.module_title.trim()
      : undefined;

  // Training Hub / playground / catalog: lead with the buyer/persona name; scenario sits under it.
  const isCatalogPractice = isPlayground || isScenarioPractice || (!lead && Boolean(scenarioTitle));

  const customerName = isCatalogPractice
    ? personaName || hatchProspectName || scenarioTitle || 'Hatch Practice Session'
    : isHatchModuleAssessment && hatchProspectName
      ? hatchProspectName
      : leadDisplayName || personaName || scenarioTitle || 'Customer';

  const companyName = isCatalogPractice
    ? scenarioTitle || 'Hatch Practice'
    : isHatchModuleAssessment
      ? moduleTitle || scenarioTitle || 'Module assessment'
      : lead?.company_name || 'Company';

  const practiceAgainHref = useMemo(
    () => buildPracticeAgainHref(parsePracticeAgainMeta(sessionMeta)),
    [sessionMeta],
  );

  const userTurnCoaching = useMemo(
    (): UserTurnCoaching[] => parseUserTurnCoachingFromMetrics(scoreData?.metrics),
    [scoreData?.metrics],
  );

  const coachingByIndex = useMemo(
    () => coachingByTranscriptIndex(transcript, userTurnCoaching),
    [transcript, userTurnCoaching],
  );

  const handleDownloadPdf = async () => {
    try {
      const token = await getToken();
      const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const response = await fetch(`${apiBase}/api/training/sessions/${sessionId}/analysis.pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        setScoringError('The PDF is not ready yet. Wait for the analysis to finish, then try again.');
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `call-analysis-${sessionId}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setScoringError('Could not download the PDF.');
    }
  };

  const handleDownloadTranscript = () => {
    if (!transcript.length) return;
    const txt = transcript
      .map(m => `[${fmt(m.timestamp)}] ${m.speaker === 'user' ? 'You' : customerName}: ${m.text}`)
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
          <p className="mb-6 text-sn-base text-[color:var(--t2)]">{loadError || 'Session not found'}</p>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            {safeReturnTo && backLabelForReturnTo(safeReturnTo) ? (
              <Button
                onClick={() => router.push(safeReturnTo)}
                className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
              >
                {backLabelForReturnTo(safeReturnTo)}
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

  if (insufficientReason && !scoreData) {
    const durationSec =
      Number(session.duration_seconds ?? session.duration ?? 0) || 0;
    const noticeName =
      (typeof session.metadata?.prospect_name === 'string' && session.metadata.prospect_name) ||
      (typeof session.metadata?.scenario_title === 'string' && session.metadata.scenario_title) ||
      persona?.name ||
      'the prospect';
    return (
      <TooShortSessionNotice
        durationSeconds={durationSec}
        personaName={noticeName}
        reason={insufficientReason}
        onBackToTraining={() => router.push(safeReturnTo || '/training')}
      />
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
            {backLabelForReturnTo(safeReturnTo) ? (
              <button
                type="button"
                onClick={() => router.push(safeReturnTo || '/training')}
                className="mb-3 flex items-center gap-2 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                {backLabelForReturnTo(safeReturnTo)}
              </button>
            ) : null}
            <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
              {isUploadedCall ? 'Call analysis' : 'Hatch practice'}
            </p>
            <h1 className="text-[clamp(1.375rem,3vw,1.75rem)] font-bold leading-[1.05] tracking-[-0.03em] text-[color:var(--t1)]">
              {isUploadedCall ? 'Call analysis' : 'Practice analysis'}
            </h1>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {scoreData ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleDownloadPdf()}
                className={cn(
                  'rounded-lg border-[color:var(--line2)] bg-[color:var(--s2)]/70 font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]',
                  'dark:border-transparent dark:bg-[color:var(--s2)]/70 dark:hover:bg-[color:var(--s3)]',
                )}
              >
                <Download className="mr-2 h-4 w-4" />
                Download PDF
              </Button>
            ) : null}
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
                Download replay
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
                title="Run Hatch scoring again from your saved replay"
              >
                Score it again
              </Button>
            )}
          </div>
        </div>

        {sessionId ? <DeliveryCoachingNote sessionId={sessionId} /> : null}

        <PracticePersonaCard
          variant="summary"
          name={customerName}
          portraitUrl={typeof sessionMeta?.portrait_url === 'string' ? sessionMeta.portrait_url : undefined}
          subtitle={companyName !== 'Company' && companyName !== customerName ? companyName : undefined}
          meta={personaMeta || undefined}
        />

        <CallScoreboard
          transcript={transcript}
          durationSeconds={session.duration_seconds ?? session.duration}
          scores={scoreData?.scores}
          strengths={scoreData?.strengths}
          improvements={scoreData?.improvements}
        />

        {isGenerating ? (
          <PostCallBanner
            variant="loading"
            title="Analysis in progress"
            description={
              isUploadedCall
                ? 'Hatch is reading the full transcript. Scores and coaching will appear in a moment.'
                : 'Hatch is reviewing your call. Scores and coaching will appear in a moment.'
            }
          />
        ) : null}

        {scoringError && !isGenerating ? (
          <PostCallBanner
            variant="error"
            title="Could not finish analysis"
            description={humanizeDisplayText(scoringError)}
          >
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                scoreTriggeredRef.current = false;
                void triggerScoring({ force: true });
              }}
              className="shrink-0 gap-2 rounded-lg border-[color:var(--line2)] bg-[color:var(--s1)] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s2)]"
            >
              <RotateCw className="h-4 w-4" /> Retry
            </Button>
          </PostCallBanner>
        ) : null}

        {sessionMeta?.call_end_reason === 'customer_hung_up_irritated' ? (
          <PostCallBanner
            variant="error"
            title={`${customerName} hung up on you`}
            description={
              typeof sessionMeta.call_end_message === 'string' && sessionMeta.call_end_message.trim()
                ? `Last words: "${sessionMeta.call_end_message.trim()}" — review What went wrong below to see what triggered the hang-up.`
                : 'The customer lost patience and ended the call early. Review What went wrong below to see how to keep control next time.'
            }
          />
        ) : sessionMeta?.call_end_reason === 'silence_timeout' ? (
          <PostCallBanner
            variant="error"
            title={`${customerName} ended the call due to silence`}
            description="There was over 8 seconds of dead air after the customer checked in. Keep the conversation moving with a concise question or transition."
          />
        ) : null}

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
              router.push(isUploadedCall ? '/training/analyze' : practiceAgainHref);
            }}
            practiceCtaLabel={isUploadedCall ? 'Analyze another call' : undefined}
          />
        )}

        {scoreData || transcript.length > 0 || userTurns > 0 ? (
          <TrainingPostCallCoachingSections
            coachingItems={userTurnCoaching}
            transcript={transcript}
            personaName={customerName}
            coachingByIndex={coachingByIndex}
            isLoadingCoaching={isGenerating && !scoreData}
            hasScoreData={Boolean(scoreData)}
            userTurnCount={userTurns}
            showCoachingHint={Boolean(scoreData && userTurnCoaching.length === 0 && userTurns > 0 && !isGenerating)}
          />
        ) : null}

        {!isUploadedCall ? (
          <CallRecordingReplay
            sessionId={sessionId}
            personaName={customerName}
            refreshKey={scoreData?.scores?.overall}
            hideWhenMissing
          />
        ) : null}

        {isPlayground && !isGenerating ? (
          <div className="flex flex-wrap items-center gap-2 text-sn-xs text-[color:var(--t3)]">
            <span>Did this buyer sound different from real calls?</span>
            <button
              type="button"
              onClick={() => setFlagDialogOpen(true)}
              className="inline-flex items-center gap-1 font-medium text-[color:var(--t2)] underline-offset-2 hover:text-[color:var(--t1)] hover:underline"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden />
              This doesn&apos;t match what I hear in the field
            </button>
            <FlagOutdatedDialog
              open={flagDialogOpen}
              onOpenChange={setFlagDialogOpen}
              origin="practice_feedback"
              defaultFieldKey={practiceFlagField}
              scenarioId={practiceScenarioId}
            />
          </div>
        ) : null}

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
              <Button
                type="button"
                onClick={() => router.push(isUploadedCall ? '/training/analyze' : practiceAgainHref)}
                className="rounded-lg bg-[color:var(--blue)] font-semibold text-white hover:bg-[color:var(--blue-h)]"
              >
                {isUploadedCall ? 'Analyze another call' : PRACTICE_AGAIN_WITH_HATCH}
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
