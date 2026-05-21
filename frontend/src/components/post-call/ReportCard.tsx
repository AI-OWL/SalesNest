'use client';

import { useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api/authFetch';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ReportMetric {
  label: string;
  score: number;
  grade?: string;
  insight?: string;
}

interface ReportHighlight {
  label: string;
  type: string;
  quote: string;
  coaching_note: string;
}

interface TranscriptCorrectionApi {
  user_said: string;
  what_was_wrong: string;
  better_approach: string;
}

interface SkillRadarPointApi {
  key: string;
  label: string;
  score: number;
  insight?: string;
}

interface VocalSpeechApi {
  category_key: string;
  label: string;
  score: number;
  insight: string;
}

interface GrowthInsightsApi {
  skill_radar?: SkillRadarPointApi[];
  vocal_speech?: VocalSpeechApi[];
  focus_areas?: string[];
  growth_narrative?: string;
}

interface FrustrationSummaryApi {
  peak_frustration_level: string;
  final_frustration_score?: number;
  total_triggers: number;
  total_recoveries: number;
  call_threatened: boolean;
  call_lost: boolean;
  successfully_de_escalated: boolean;
}

interface ReportApi {
  scenario_title: string;
  persona_name: string;
  overall_score: number;
  overall_grade: string;
  headline: string;
  summary_paragraph: string;
  duration_seconds: number;
  total_turns: number;
  talk_listen_ratio: number;
  questions_asked: number;
  filler_word_count: number;
  average_response_time_seconds: number;
  score_delta?: number | null;
  metrics?: ReportMetric[];
  highlights?: ReportHighlight[];
  transcript_corrections?: TranscriptCorrectionApi[];
  growth_insights?: GrowthInsightsApi;
  persona_trust_arc?: number[];
  priority_coaching_points?: string[];
  recommended_next_scenario_id?: string | null;
  recommended_next_scenario_title?: string | null;
  frustration_summary?: FrustrationSummaryApi | null;
  /** True until the persisted LLM report row exists (first response may be a fast snapshot). */
  full_report_pending?: boolean;
  report_source?: 'snapshot' | 'persisted';
}

interface ReportCardProps {
  sessionId: string;
  /** Use inside AppShell: full content width (matches max-w-6xl pages). Post-call overlay stays narrow. */
  wideLayout?: boolean;
  onRestart?: () => void;
  onNextScenario?: (scenarioId: string) => void;
  onGoHome?: () => void;
}

const REPORT_FETCH_TIMEOUT_MS = 45_000;
/**
 * Poll GET /report-card. Prefer 200 + snapshot; tolerate 503 / transient errors until cap.
 */
const POLL_MAX = 120;
const POLL_MS = 1500;
/** Stop early only on repeated hard 5xx (not 503 — keep polling until POLL_MAX). */
const MAX_CONSECUTIVE_5XX = 12;

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function ReportCard({
  sessionId,
  wideLayout = false,
  onRestart,
  onNextScenario,
  onGoHome,
}: ReportCardProps) {
  const [report, setReport] = useState<ReportApi | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [shouldPollFullReport, setShouldPollFullReport] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [regenerateMessage, setRegenerateMessage] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      let consecutive5xx = 0;
      for (let i = 0; i < POLL_MAX; i++) {
        const res = await api.get<ReportApi>(
          `/api/training/sessions/${sessionId}/report-card`,
          { timeoutMs: REPORT_FETCH_TIMEOUT_MS }
        );
        if (res.data && !res.error) {
          setReport(res.data);
          const pending =
            res.data.full_report_pending === true &&
            res.data.report_source !== 'persisted';
          setShouldPollFullReport(pending);
          return;
        }
        if (res.status === 401 || res.status === 404) {
          setError(true);
          return;
        }
        const hardServerError = res.status === 500 || res.status === 502 || res.status === 504;
        if (hardServerError) {
          consecutive5xx += 1;
          if (consecutive5xx >= MAX_CONSECUTIVE_5XX) {
            setError(true);
            return;
          }
        } else {
          consecutive5xx = 0;
        }
        await delay(POLL_MS);
      }
      setError(true);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  useEffect(() => {
    if (!shouldPollFullReport || !sessionId) return;
    let cancelled = false;
    const maxPolls = 36;
    const delayMs = 6000;

    const run = async () => {
      for (let n = 0; n < maxPolls && !cancelled; n++) {
        await new Promise((r) => setTimeout(r, delayMs));
        if (cancelled) return;
        try {
          const res = await api.get<ReportApi>(
            `/api/training/sessions/${sessionId}/report-card`,
            { timeoutMs: 35_000 }
          );
          if (cancelled) return;
          if (res.data && !res.error) {
            setReport(res.data);
            const done =
              res.data.report_source === 'persisted' || res.data.full_report_pending === false;
            if (done) {
              setShouldPollFullReport(false);
              return;
            }
          }
          /* 503 or other errors: wait for next interval and retry (legacy API used 503 while generating). */
        } catch {
          /* continue */
        }
      }
      if (!cancelled) setShouldPollFullReport(false);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [shouldPollFullReport, sessionId]);

  const handleRegenerateFullReport = useCallback(async () => {
    setRegenerating(true);
    setRegenerateMessage(null);
    const res = await api.post<{ ok?: boolean; message?: string }>(
      `/api/training/sessions/${sessionId}/report-card/regenerate`,
      {},
    );
    setRegenerating(false);
    if (res.error) {
      setRegenerateMessage(res.error);
      return;
    }
    setRegenerateMessage(res.data?.message ?? 'Regeneration scheduled. This page will update shortly.');
    setShouldPollFullReport(true);
  }, [sessionId]);

  if (loading) {
    return (
      <div className={cn('report-card report-card--loading', wideLayout && 'report-card--wide')}>
        <div className="report-loading">
          <div className="report-loading__spinner" />
          <p className="report-loading__label">Loading your report…</p>
          <p className="report-loading__hint mt-2 max-w-xs text-center text-xs text-muted-foreground">
            Pulling your session summary and scores.
          </p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div
        className={cn(
          'report-card flex items-center justify-center p-6',
          wideLayout ? 'min-h-[50vh]' : 'min-h-screen',
          wideLayout && 'report-card--wide',
        )}
      >
        <div className="max-w-sm text-center text-sm text-muted-foreground">
          <p className="mb-3">Could not load your report yet. If scoring is still running, try again.</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              className="text-primary underline"
              onClick={() => {
                void loadReport();
              }}
            >
              Try again
            </button>
            <button type="button" className="text-primary underline" onClick={() => onGoHome?.()}>
              Go back
            </button>
          </div>
        </div>
      </div>
    );
  }

  const gradeColor = getGradeColor(report.overall_grade);
  const gi = report.growth_insights;
  const showGrowthInsights =
    !!gi &&
    (!!(gi.growth_narrative && gi.growth_narrative.trim()) ||
      (gi.focus_areas?.length ?? 0) > 0 ||
      (gi.skill_radar?.length ?? 0) > 0 ||
      (gi.vocal_speech?.length ?? 0) > 0);

  return (
    <div className={cn('report-card', wideLayout && 'report-card--wide')}>
      {report.full_report_pending && report.report_source === 'snapshot' && (
        <div className={cn('mx-auto px-4 pt-4', wideLayout ? 'max-w-none' : 'max-w-2xl')}>
          <p className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-center text-sm text-foreground">
            Quick summary — your full Hatch report will appear automatically when ready (usually under a minute).
          </p>
        </div>
      )}
      <div className="report-card__inner">
        <div className="report-hero border-b border-border pb-6 mb-6">
          <div className="report-hero__meta mb-4 flex flex-wrap items-center gap-2">
            <span className="report-hero__scenario text-xs font-medium text-muted-foreground">
              {report.scenario_title}
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="report-hero__persona text-xs text-muted-foreground">
              with {report.persona_name}
            </span>
          </div>

          <div className="report-hero__score-row mb-1 flex items-baseline gap-3">
            <div className="report-hero__score text-7xl font-medium tabular-nums text-foreground">
              {report.overall_score}
            </div>
            <div className="report-hero__grade text-4xl font-medium" style={{ color: gradeColor }}>
              {report.overall_grade}
            </div>
          </div>

          {report.score_delta != null && (
            <div
              className={`report-hero__delta mb-3 text-sm font-medium ${
                report.score_delta >= 0 ? 'text-emerald-500' : 'text-red-500'
              }`}
            >
              {report.score_delta >= 0 ? '+' : ''}
              {report.score_delta} from last session
            </div>
          )}

          <p className="report-hero__headline mb-2 text-base font-medium italic text-foreground">
            &ldquo;{report.headline}&rdquo;
          </p>
          <p className="report-hero__summary mb-5 text-sm leading-relaxed text-muted-foreground">
            {report.summary_paragraph}
          </p>

          <div className="mb-5 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              disabled={regenerating}
              onClick={() => void handleRegenerateFullReport()}
            >
              {regenerating ? 'Scheduling…' : 'Regenerate full Hatch coaching'}
            </Button>
            {regenerateMessage ? (
              <p className="text-center text-xs text-muted-foreground sm:text-left">{regenerateMessage}</p>
            ) : (
              <p className="text-center text-xs text-muted-foreground sm:text-left">
                Re-run if this report looks thin or was saved before a backend fix.
              </p>
            )}
          </div>

          <div className="report-stats grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="report-stat rounded-lg bg-muted/50 p-2.5 text-center">
              <span className="report-stat__value block text-lg font-medium tabular-nums">
                {formatDuration(report.duration_seconds)}
              </span>
              <span className="report-stat__label text-[10px] uppercase tracking-wide text-muted-foreground">
                Duration
              </span>
            </div>
            <div className="report-stat rounded-lg bg-muted/50 p-2.5 text-center">
              <span className="report-stat__value block text-lg font-medium tabular-nums">
                {report.total_turns}
              </span>
              <span className="report-stat__label text-[10px] uppercase tracking-wide text-muted-foreground">
                Your turns
              </span>
            </div>
            <div className="report-stat rounded-lg bg-muted/50 p-2.5 text-center">
              <span className="report-stat__value block text-lg font-medium tabular-nums">
                {Math.round((report.talk_listen_ratio ?? 0) * 100)}%
              </span>
              <span className="report-stat__label text-[10px] uppercase tracking-wide text-muted-foreground">
                You talked
              </span>
            </div>
            <div className="report-stat rounded-lg bg-muted/50 p-2.5 text-center">
              <span className="report-stat__value block text-lg font-medium tabular-nums">
                {report.questions_asked}
              </span>
              <span className="report-stat__label text-[10px] uppercase tracking-wide text-muted-foreground">
                Questions
              </span>
            </div>
          </div>
        </div>

        {showGrowthInsights && gi && (
          <>
            {gi.growth_narrative?.trim() && (
              <section className="report-section mb-8">
                <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Your growth plan
                </h3>
                <div className="rounded-xl border border-border bg-muted/20 p-4 text-sm leading-relaxed text-foreground">
                  {gi.growth_narrative.trim()}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Speaking and accent notes are inferred from your transcript (speech-to-text), not raw audio.
                </p>
              </section>
            )}

            {gi.focus_areas && gi.focus_areas.length > 0 && (
              <section className="report-section mb-8">
                <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Focus next (priority order)
                </h3>
                <ol className="m-0 list-decimal space-y-2 pl-5 text-sm text-foreground">
                  {gi.focus_areas.map((item, i) => (
                    <li key={i} className="leading-snug">
                      {item}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {gi.skill_radar && gi.skill_radar.length > 0 && (
              <section className="report-section mb-8">
                <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Performance radar
                </h3>
                <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-muted/10 p-4 sm:flex-row sm:items-start sm:justify-center sm:gap-8">
                  <ReportSkillRadar points={gi.skill_radar} />
                  <ul className="max-w-md flex-1 space-y-2 text-xs text-muted-foreground">
                    {gi.skill_radar.map((p) => (
                      <li key={p.key}>
                        <span className="font-semibold text-foreground">{p.label}</span>{' '}
                        <span className="tabular-nums text-primary">({Math.round(p.score)})</span>
                        {p.insight ? <span> — {p.insight}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

            {gi.vocal_speech && gi.vocal_speech.length > 0 && (
              <section className="report-section mb-8">
                <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  How you sound (from your words)
                </h3>
                <p className="mb-3 text-xs text-muted-foreground">
                  Delivery, pace, clarity, and filler habits estimated from the transcript text.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {gi.vocal_speech.map((v) => (
                    <div
                      key={v.category_key}
                      className="rounded-xl border border-border bg-muted/20 p-3.5"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground">{v.label}</span>
                        <span
                          className="text-sm font-semibold tabular-nums"
                          style={{ color: getScoreColor(v.score) }}
                        >
                          {Math.round(v.score)}
                        </span>
                      </div>
                      <div className="mb-2 h-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, v.score)}%`,
                            background: getScoreColor(v.score),
                          }}
                        />
                      </div>
                      <p className="m-0 text-xs leading-snug text-muted-foreground">{v.insight}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {report.highlights && report.highlights.length > 0 && (
          <section className="report-section mb-8">
            <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Key moments
            </h3>
            <div className="highlights-list flex flex-col gap-2.5">
              {report.highlights.map((h, i) => (
                <div
                  key={i}
                  className={`highlight-card highlight-card--${h.type} rounded-xl border-l-[3px] p-3.5`}
                >
                  <div className="highlight-card__header mb-1.5 flex items-center gap-2">
                    <span className={`highlight-badge highlight-badge--${h.type}`}>
                      {h.type === 'win' ? 'Win' : h.type === 'miss' ? 'Miss' : 'Tip'}
                    </span>
                    <span className="highlight-card__label text-sm font-medium">{h.label}</span>
                  </div>
                  <blockquote className="highlight-card__quote mb-1.5 text-sm italic text-muted-foreground">
                    &ldquo;{h.quote}&rdquo;
                  </blockquote>
                  <p className="highlight-card__note m-0 text-xs leading-snug text-muted-foreground">
                    {h.coaching_note}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {report.transcript_corrections && report.transcript_corrections.length > 0 && (
          <section className="report-section mb-8">
            <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Transcript — what to fix
            </h3>
            <p className="mb-4 text-sm text-muted-foreground">
              Hatch review of lines you actually said: what was off and how to say it better.
            </p>
            <div className="flex flex-col gap-2.5">
              {report.transcript_corrections.map((c, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-border border-l-[3px] border-l-amber-500/80 bg-muted/30 p-3.5"
                >
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                    You said
                  </p>
                  <blockquote className="mb-3 text-sm italic text-foreground">
                    &ldquo;{c.user_said}&rdquo;
                  </blockquote>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-destructive/90">
                    What was wrong
                  </p>
                  <p className="mb-3 text-xs leading-snug text-muted-foreground">{c.what_was_wrong}</p>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    Say this instead
                  </p>
                  <p className="m-0 text-sm leading-snug text-foreground">{c.better_approach}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {report.frustration_summary && (
          <section className="report-section mb-8">
            <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Frustration management
            </h3>
            <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="flex flex-col gap-0.5 rounded-[10px] bg-muted/50 p-3 text-center">
                <span
                  className="text-base font-medium text-foreground"
                  style={{ color: getFrustLevelColor(report.frustration_summary.peak_frustration_level) }}
                >
                  {formatFrustLevel(report.frustration_summary.peak_frustration_level)}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Peak frustration
                </span>
              </div>
              <div className="flex flex-col gap-0.5 rounded-[10px] bg-muted/50 p-3 text-center">
                <span className="text-base font-medium tabular-nums text-foreground">
                  {report.frustration_summary.total_triggers}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Triggers caused
                </span>
              </div>
              <div className="flex flex-col gap-0.5 rounded-[10px] bg-muted/50 p-3 text-center">
                <span className="text-base font-medium tabular-nums text-emerald-600">
                  {report.frustration_summary.total_recoveries}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Recoveries made
                </span>
              </div>
              <div className="flex flex-col gap-0.5 rounded-[10px] bg-muted/50 p-3 text-center">
                <span
                  className="text-base font-medium"
                  style={{
                    color: report.frustration_summary.call_lost ? '#EF4444' : '#22C55E',
                  }}
                >
                  {report.frustration_summary.call_lost ? 'Lost' : 'Saved'}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Call outcome
                </span>
              </div>
            </div>
            {report.frustration_summary.successfully_de_escalated && (
              <div className="mb-2 rounded-[10px] border border-emerald-500/25 bg-emerald-500/10 p-3 text-sm leading-snug text-emerald-700 dark:text-emerald-400">
                You de-escalated the prospect successfully — this is a high-value skill.
              </div>
            )}
            {report.frustration_summary.call_lost && (
              <div className="mb-2 rounded-[10px] border border-red-500/25 bg-red-500/10 p-3 text-sm leading-snug text-red-700 dark:text-red-400">
                The prospect ended the call. Review the trigger events above to understand what escalated
                the situation.
              </div>
            )}
            {report.frustration_summary.call_threatened && !report.frustration_summary.call_lost && (
              <div className="rounded-[10px] border border-amber-500/25 bg-amber-500/10 p-3 text-sm leading-snug text-amber-800 dark:text-amber-400">
                You almost lost this call — the prospect threatened to disengage but you brought them back.
              </div>
            )}
          </section>
        )}

        <section className="report-section mb-8">
          <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Skill breakdown
          </h3>
          <div className="metrics-list flex flex-col gap-4">
            {(report.metrics ?? []).map((m) => (
              <div key={m.label} className="metric-row">
                <div className="metric-row__header mb-1.5 flex justify-between gap-2">
                  <span className="metric-row__label text-sm">{m.label}</span>
                  <div className="metric-row__right flex items-center gap-1.5">
                    <span className="metric-row__score text-sm font-medium tabular-nums">{m.score}</span>
                    {m.grade && (
                      <span
                        className="metric-row__grade min-w-[2rem] text-right text-xs font-medium"
                        style={{ color: getGradeColor(m.grade) }}
                      >
                        {m.grade}
                      </span>
                    )}
                  </div>
                </div>
                <div className="metric-bar mb-1 h-1.5 overflow-hidden rounded-md bg-muted">
                  <div
                    className="metric-bar__fill h-full rounded-md transition-all duration-700"
                    style={{
                      width: `${Math.min(100, m.score)}%`,
                      background: getScoreColor(m.score),
                    }}
                  />
                </div>
                {m.insight && (
                  <p className="metric-row__insight m-0 text-xs text-muted-foreground">{m.insight}</p>
                )}
              </div>
            ))}
          </div>
        </section>

        {report.persona_trust_arc && report.persona_trust_arc.length > 2 && (
          <section className="report-section mb-8">
            <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Persona trust over time
            </h3>
            <div className="trust-arc flex h-16 items-end gap-1 py-2">
              {report.persona_trust_arc.map((val, i) => (
                <div key={i} className="trust-arc__bar-wrap flex flex-1 items-end">
                  <div
                    className="trust-arc__bar w-full min-h-[4px] rounded-t-sm bg-primary/70 opacity-80"
                    style={{ height: `${Math.round(val * 100)}%` }}
                    title={`${Math.round(val * 100)}%`}
                  />
                </div>
              ))}
            </div>
            <div className="trust-arc__labels flex justify-between text-[11px] text-muted-foreground">
              <span>Start</span>
              <span>End</span>
            </div>
          </section>
        )}

        <section className="report-section mb-8">
          <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Communication patterns
          </h3>
          <div className="comm-stats grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <CommStat
              label="Filler words"
              value={report.filler_word_count}
              unit="uses"
              good={report.filler_word_count < 5}
              note={
                report.filler_word_count >= 5
                  ? 'Try pausing instead of filling silence'
                  : 'Clean, confident delivery'
              }
            />
            <CommStat
              label="Avg response time"
              value={report.average_response_time_seconds}
              unit="sec"
              good={report.average_response_time_seconds < 4}
              note={
                report.average_response_time_seconds >= 5
                  ? 'Slightly long pauses — aim for under 4s'
                  : 'Good response pace'
              }
            />
            <CommStat
              label="Talk ratio"
              value={Math.round((report.talk_listen_ratio ?? 0) * 100)}
              unit="%"
              good={(report.talk_listen_ratio ?? 0) < 0.6}
              note={
                (report.talk_listen_ratio ?? 0) > 0.65
                  ? 'Try to listen more — ask open questions'
                  : 'Good balance'
              }
            />
          </div>
        </section>

        {report.priority_coaching_points && report.priority_coaching_points.length > 0 && (
          <section className="report-section mb-8">
            <h3 className="report-section__title mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Focus for next time
            </h3>
            <ol className="coaching-list m-0 flex list-decimal flex-col gap-2.5 pl-5">
              {report.priority_coaching_points.map((point, i) => (
                <li key={i} className="coaching-list__item text-sm text-muted-foreground">
                  {point}
                </li>
              ))}
            </ol>
          </section>
        )}

        <div className="report-cta flex flex-col gap-2.5 border-t border-border pt-6">
          {onRestart && (
            <Button className="w-full" size="lg" onClick={onRestart}>
              Retry this scenario
            </Button>
          )}
          {report.recommended_next_scenario_id && onNextScenario && (
            <Button
              variant="secondary"
              className="w-full"
              size="lg"
              onClick={() => onNextScenario(report.recommended_next_scenario_id!)}
            >
              Try: {report.recommended_next_scenario_title ?? 'Next scenario'}
            </Button>
          )}
          {onGoHome && (
            <Button variant="ghost" className="w-full" onClick={onGoHome}>
              Back to Training Hub
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function ReportSkillRadar({ points }: { points: SkillRadarPointApi[] }) {
  if (!points.length) return null;
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const R = 92;
  const n = points.length;
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, r: number) => ({
    x: cx + r * Math.cos(angle(i)),
    y: cy + r * Math.sin(angle(i)),
  });
  const scorePolygon = points
    .map((p, i) => {
      const val = Math.max((p.score ?? 0) / 100, 0.04);
      const pti = pt(i, R * val);
      return `${pti.x},${pti.y}`;
    })
    .join(' ');
  const rings = [20, 40, 60, 80, 100];
  const avg = Math.round(points.reduce((s, p) => s + (p.score ?? 0), 0) / points.length);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      {rings.map((r) => {
        const pts = points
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
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />
        );
      })}
      {points.map((_, i) => {
        const p = pt(i, R);
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />;
      })}
      <polygon
        points={scorePolygon}
        fill="rgba(45,212,191,0.15)"
        stroke="#2dd4bf"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {points.map((_, i) => {
        const val = Math.max((points[i].score ?? 0) / 100, 0.04);
        const p = pt(i, R * val);
        return <circle key={i} cx={p.x} cy={p.y} r={4} fill="#2dd4bf" stroke="#fff" strokeWidth="1.5" />;
      })}
      {points.map((m, i) => {
        const p = pt(i, R + 20);
        const isLeft = p.x < cx - 5;
        const isRight = p.x > cx + 5;
        const anchor = isLeft ? 'end' : isRight ? 'start' : 'middle';
        return (
          <text
            key={i}
            x={p.x}
            y={p.y + 4}
            textAnchor={anchor}
            fontSize="9"
            fontWeight="600"
            fill="rgba(255,255,255,0.55)"
          >
            {m.label.length > 14 ? `${m.label.slice(0, 12)}…` : m.label}
          </text>
        );
      })}
      <text x={cx} y={cy - 6} textAnchor="middle" fontSize="20" fontWeight="800" fill="#F59E0B">
        {avg}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="8" fontWeight="600" fill="rgba(255,255,255,0.4)">
        AVG
      </text>
    </svg>
  );
}

function CommStat({
  label,
  value,
  unit,
  good,
  note,
}: {
  label: string;
  value: number;
  unit: string;
  good: boolean;
  note: string;
}) {
  return (
    <div
      className={`comm-stat flex flex-col gap-0.5 rounded-xl bg-muted/50 p-3.5 ${
        good ? 'border-t-2 border-emerald-500' : 'border-t-2 border-amber-500'
      }`}
    >
      <div className="comm-stat__value-row flex items-baseline gap-1">
        <span className="comm-stat__value text-2xl font-medium tabular-nums">{value}</span>
        <span className="comm-stat__unit text-[11px] text-muted-foreground">{unit}</span>
      </div>
      <span className="comm-stat__label text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <p className="comm-stat__note m-0 mt-1 text-[11px] leading-snug text-muted-foreground">{note}</p>
    </div>
  );
}

function getGradeColor(grade: string): string {
  if (!grade) return '#94a3b8';
  if (grade.startsWith('A')) return '#22c55e';
  if (grade.startsWith('B')) return '#3b82f6';
  if (grade.startsWith('C')) return '#f59e0b';
  if (grade.startsWith('D')) return '#f97316';
  return '#ef4444';
}

function getScoreColor(score: number): string {
  if (score >= 80) return '#22c55e';
  if (score >= 65) return '#3b82f6';
  if (score >= 50) return '#f59e0b';
  return '#ef4444';
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function formatFrustLevel(level: string): string {
  if (!level) return '—';
  return level
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

function getFrustLevelColor(level: string): string {
  const u = (level || '').toUpperCase();
  if (u.includes('CALM')) return '#22C55E';
  if (u.includes('MILD')) return '#84CC16';
  if (u.includes('IRRITATED')) return '#F59E0B';
  if (u.includes('FRUSTRATED') && !u.includes('MILD')) return '#F97316';
  if (u.includes('HOSTILE')) return '#EF4444';
  if (u.includes('DISENGAGED')) return '#991B1B';
  return '#94a3b8';
}
