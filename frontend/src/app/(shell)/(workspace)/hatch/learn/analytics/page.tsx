'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  ChevronRight,
  Loader2,
  Play,
  Users,
  ArrowRight,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ADMIN_DENSE_PANEL_SUB,
  ADMIN_SECTION_TITLE,
  PANEL_MOTION,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { RepAnalyticsChartBoard } from '@/features/analytics/rep/RepAnalyticsChartBoard';
import { RepAnalyticsKpiStrip } from '@/features/analytics/rep/RepAnalyticsKpiStrip';
import { plainSkillLabel, RADAR_SKILL_KEYS } from '@/features/analytics/rep/repAnalyticsCopy';
import { A_CARD_TITLE, A_META, IconWell } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { specificRecommendation } from '@/lib/wording/kpiMath';
import { wording } from '@/lib/wording/wording';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import { RepDeepAnalytics } from '@/features/analytics/rep/RepDeepAnalytics';
import { RepPracticeInsights } from '@/features/analytics/rep/RepPracticeInsights';
import { REP_ANALYTICS_DELTA_PILL_CLASS, REP_ANALYTICS_PRIMARY_BTN_CLASS } from '@/features/analytics/rep/repAnalyticsUi';
import { RepPerformanceDateRangeControl } from '@/features/analytics/rep/RepPerformanceDateRangeControl';
import { RepSkillSuperpowersPanel } from '@/features/analytics/rep/RepSkillSuperpowersPanel';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import {
  ALL_TIME_ANALYTICS_RANGE,
  analyticsPriorRangeBounds,
  analyticsRangeBounds,
  analyticsRangeComparisonLead,
  analyticsRangeMetricsCaption,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { authFetch } from '@/lib/api/authFetch';
import type { GamificationSummary } from '@/features/gamification/api';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { HATCH_WARN_ALERT_BANNER_CLASS } from '@/components/hatch/hatchUiTokens';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';

// ─── Constants ────────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;

// ─── Types ────────────────────────────────────────────────────────────────────

type PersonaCompatibilityItem = { name: string; score: number; label: string; disc?: string };
type FrictionObjectionItem = { text: string; severity: 'hot' | 'warm' | 'cold'; frequency: number };
type GoldenPatternItem = { title: string; body: string; badge: string };

type PracticeVolPoint = { label: string; count: number; startMs: number };
type ScoreTrendPoint = { idx: number; label: string; raw: number; roll: number; tipDate: string };

// ─── Data helpers ─────────────────────────────────────────────────────────────

function sessionScore(row: Record<string, unknown>): number | null {
  const v = row.overall_score ?? row.score;
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

function firstTimestamp(row: Record<string, unknown>): string {
  for (const key of ['completed_at', 'started_at', 'created_at'] as const) {
    const v = row[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function sessionTimeMs(row: Record<string, unknown>): number | null {
  const s = firstTimestamp(row);
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? null : t;
}

function isCompletedSimulation(row: Record<string, unknown>): boolean {
  const status = String(row.status ?? '').toLowerCase();
  if (status === 'abandoned') return false;
  const duration = typeof row.duration_seconds === 'number' ? row.duration_seconds : 0;
  const score = sessionScore(row);
  if (duration <= 0 && score == null) return false;
  if (status === 'completed') return true;
  return score != null;
}

function startOfLocalDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function sessionsInRange(
  sessions: Record<string, unknown>[],
  startMs: number,
  endMs: number,
) {
  return sessions.filter((r) => {
    const t = sessionTimeMs(r);
    // Undated rows still happened — don't drop them from KPIs the way History lists them.
    if (t == null) return true;
    return t >= startMs && t <= endMs;
  });
}

function buildPracticeVolume(
  sessions: Record<string, unknown>[],
  range: AnalyticsDateRange,
): PracticeVolPoint[] {
  const bounds = analyticsRangeBounds(range);
  let { startMs, endMs } = bounds;
  if (range.mode === 'all') {
    const times = sessions
      .map(sessionTimeMs)
      .filter((t): t is number => t != null);
    if (times.length) startMs = startOfLocalDay(Math.min(...times));
  }
  const days = Math.max(1, Math.round((endMs - startMs) / DAY_MS) + 1);
  const inRange = sessionsInRange(sessions, startMs, endMs);
  const useMonth = days > 120;
  const useWeek = !useMonth && days > 31;

  if (useMonth) {
    const out: PracticeVolPoint[] = [];
    const cursor = new Date(startMs);
    cursor.setDate(1);
    cursor.setHours(0, 0, 0, 0);
    while (cursor.getTime() <= endMs) {
      const w = cursor.getTime();
      const next = new Date(cursor);
      next.setMonth(next.getMonth() + 1);
      const end = Math.min(next.getTime(), endMs + 1);
      const count = inRange.filter((r) => {
        const t = sessionTimeMs(r);
        return t != null && t >= w && t < end;
      }).length;
      out.push({
        label: cursor.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
        count,
        startMs: w,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return out;
  }

  if (useWeek) {
    const out: PracticeVolPoint[] = [];
    let w = startOfLocalDay(startMs);
    while (w <= endMs) {
      const end = Math.min(w + 7 * DAY_MS, endMs + 1);
      const count = inRange.filter((r) => {
        const t = sessionTimeMs(r);
        return t != null && t >= w && t < end;
      }).length;
      const d = new Date(w);
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      out.push({ label, count, startMs: w });
      w += 7 * DAY_MS;
    }
    return out;
  }

  return Array.from({ length: days }, (_, i) => {
    const bs = startOfLocalDay(startMs + i * DAY_MS);
    const end = bs + DAY_MS;
    const count = inRange.filter((r) => {
      const t = sessionTimeMs(r);
      return t != null && t >= bs && t < end;
    }).length;
    const d = new Date(bs);
    return {
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      count,
      startMs: bs,
    };
  });
}

/** Chronological scored sessions + 5-session rolling average within range. */
function buildScoreTrendSeries(
  sessions: Record<string, unknown>[],
  range: AnalyticsDateRange,
): ScoreTrendPoint[] {
  const { startMs, endMs } = analyticsRangeBounds(range);
  const inRange = sessionsInRange(sessions, startMs, endMs);
  const scored = inRange
    .map((r) => ({ t: sessionTimeMs(r), score: sessionScore(r) }))
    .filter((r): r is { t: number; score: number } => r.t != null && r.score != null)
    .sort((a, b) => a.t - b.t);
  const window = 5;
  return scored.map((row, i) => {
    const from = Math.max(0, i - window + 1);
    const slice = scored.slice(from, i + 1).map((s) => s.score);
    const roll = Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
    const d = new Date(row.t);
    return {
      idx: i + 1,
      label: `#${i + 1}`,
      raw: row.score,
      roll,
      tipDate: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    };
  });
}



function buildPeriodScoreDelta(sessions: Record<string, unknown>[], range: AnalyticsDateRange) {
  const { startMs, endMs } = analyticsRangeBounds(range);
  const prior = analyticsPriorRangeBounds(range);
  const avgBetween = (from: number, to: number) => {
    const scored = sessionsInRange(sessions, from, to)
      .map(sessionScore)
      .filter((s): s is number => s !== null);
    if (!scored.length) return null;
    return Math.round(scored.reduce((a, b) => a + b, 0) / scored.length);
  };
  const thisAvg = avgBetween(startMs, endMs);
  const lastAvg = avgBetween(prior.startMs, prior.endMs);
  return {
    thisAvg,
    lastAvg,
    delta: thisAvg != null && lastAvg != null ? thisAvg - lastAvg : 0,
  };
}



function computeTotalMinutes(sessions: Record<string, unknown>[]): number {
  return sessions.reduce((sum, r) => {
    const dur = typeof r.duration_seconds === 'number' ? Math.round(r.duration_seconds / 60) : 11;
    return sum + dur;
  }, 0);
}

// ─── Persona Compatibility ────────────────────────────────────────────────────

function PersonaMatrix({ personas }: { personas: PersonaCompatibilityItem[] }) {
  const pillClass = (score: number) =>
    score >= 75
      ? 'text-emerald-700 border-emerald-500/25 bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-400/25 dark:bg-emerald-400/8'
      : score >= 65
      ? 'text-emerald-700 border-emerald-500/25 bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-400/25 dark:bg-emerald-400/8'
      : score >= 55
        ? 'text-amber-800 border-amber-500/25 bg-amber-500/10 dark:text-amber-400 dark:border-amber-400/25 dark:bg-amber-400/8'
        : 'text-amber-800 border-amber-500/30 bg-amber-500/10 dark:text-amber-300 dark:border-amber-400/25 dark:bg-amber-400/8';
  const barColor = (score: number) =>
    score < 65 ? 'var(--a)' : 'var(--blue)';
  return (
    <div className="space-y-3">
      {personas.map((p) => (
        <div key={p.disc ?? p.name} className="flex items-center gap-3">
          <span className="min-w-0 shrink-0 text-sn-xs leading-snug text-[color:var(--t2)] sm:w-[172px]">{p.name}</span>
          <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)] dark:bg-[color:var(--s3)]">
            <div className="absolute left-0 top-0 h-full rounded-full transition-all" style={{ width: `${p.score}%`, background: barColor(p.score), opacity: 0.85 }} />
          </div>
          <span className="w-8 shrink-0 text-right text-sn-xs font-bold text-[color:var(--t1)]">{p.score}</span>
          <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-sn-xs font-bold', pillClass(p.score))}>
            {p.label}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Friction Cloud ───────────────────────────────────────────────────────────

function FrictionCloud({ objections, variant = 'default' }: { objections: FrictionObjectionItem[]; variant?: 'default' | 'neutral' }) {
  const pillClass =
    variant === 'neutral'
      ? {
          hot: 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]',
          warm: 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
          cold: 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)]',
        }
      : {
          hot: 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300',
          warm: 'border-amber-400/35 bg-amber-400/8 text-amber-400',
          cold: 'border-[color:var(--line)] bg-transparent text-[color:var(--t2)]',
        };
  return (
    <div className="space-y-4">
      <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        Common objections
      </p>
      <div className="flex flex-wrap gap-2">
        {objections.map((o) => (
          <span
            key={o.text}
            className={cn(
              'rounded-md border px-3 py-1.5 text-sn-xs font-medium',
              pillClass[o.severity],
            )}
          >
            {o.text}
          </span>
        ))}
      </div>
      <p className="text-sn-xs leading-relaxed text-[color:var(--t2)]">
        Phrases that appeared more often when scores were lower — useful cues for your next practice focus.
      </p>
    </div>
  );
}

// ─── Golden Patterns ─────────────────────────────────────────────────────────

function GoldenPatterns({
  patterns,
  variant = 'default',
}: {
  patterns: GoldenPatternItem[];
  variant?: 'default' | 'neutral';
}) {
  if (variant === 'neutral') {
    return (
      <div className="space-y-4">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          Recurring patterns
        </p>
        <ul className="space-y-2">
          {patterns.map((p) => (
            <li
              key={p.title}
              className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-4 py-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sn-sm font-semibold leading-snug text-[color:var(--t1)]">{p.title}</p>
                {p.badge ? (
                  <span className="shrink-0 rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]">
                    {p.badge}
                  </span>
                ) : null}
              </div>
              {p.body ? (
                <p className="mt-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">{p.body}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {patterns.map((p) => (
        <div
          key={p.title}
          className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-4 py-3.5 dark:border-[color:var(--line)] dark:bg-[color:var(--s3)]/40"
        >
          <p className="text-sn-sm font-semibold text-amber-800 dark:text-amber-300">✦ {p.title}</p>
          <p className="mt-1.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">{p.body}</p>
          <span className="mt-2 inline-flex items-center gap-1 text-sn-xs font-bold uppercase tracking-wider text-amber-700/80 dark:text-amber-400/70">
            ⭐ {p.badge}
          </span>
        </div>
      ))}
    </div>
  );
}

type InsightAiWeakTheme = { label: string; severity: 'hot' | 'warm' | 'cold'; why: string };
type InsightAiStrengthTheme = { title: string; body: string; badge: string };

function AiWeakThemesList({ themes }: { themes: InsightAiWeakTheme[] }) {
  const sevLabel: Record<InsightAiWeakTheme['severity'], string> = {
    hot: 'Priority',
    warm: 'Focus',
    cold: 'Monitor',
  };
  const sevBadgeClass: Record<InsightAiWeakTheme['severity'], string> = {
    hot: 'text-amber-800 dark:text-amber-300/90',
    warm: 'text-[color:var(--t2)]',
    cold: 'text-[color:var(--t3)]',
  };
  return (
    <ul className="space-y-2">
      {themes.map((t, i) => (
        <li
          key={`${i}-${t.label.slice(0, 48)}`}
          className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-4 py-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-sn-sm font-semibold leading-snug text-[color:var(--t1)]">{t.label}</p>
            <span
              className={cn(
                REP_ANALYTICS_DELTA_PILL_CLASS,
                'py-0.5 text-sn-xs font-medium',
                sevBadgeClass[t.severity] ?? sevBadgeClass.warm,
              )}
            >
              {sevLabel[t.severity] ?? sevLabel.warm}
            </span>
          </div>
          {t.why ? (
            <p className="mt-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">{t.why}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function AiStrengthThemesList({ themes }: { themes: InsightAiStrengthTheme[] }) {
  return (
    <ul className="space-y-2">
      {themes.map((t, i) => (
        <li
          key={`${i}-${t.title.slice(0, 48)}`}
          className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-4 py-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-sn-sm font-semibold leading-snug text-[color:var(--t1)]">{t.title}</p>
            {t.badge ? (
              <span
                className={cn(
                  REP_ANALYTICS_DELTA_PILL_CLASS,
                  'py-0.5 text-sn-xs font-medium text-emerald-700 dark:text-emerald-300/90',
                )}
              >
                {t.badge}
              </span>
            ) : null}
          </div>
          {t.body ? (
            <p className="mt-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">{t.body}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function normalizeSeverity(v: unknown): 'hot' | 'warm' | 'cold' {
  const s = String(v ?? '').toLowerCase();
  if (s === 'hot' || s === 'warm' || s === 'cold') return s;
  return 'warm';
}

function normalizeInsightAiPayload(raw: InsightAiResponse): InsightAiResponse {
  const weak = raw.weak_themes;
  const strong = raw.strength_themes;
  const bullets = raw.bullets;
  return {
    ...raw,
    weak_themes: Array.isArray(weak)
      ? weak
          .map((w) => ({
            label: String((w as { label?: unknown }).label ?? '').trim(),
            severity: normalizeSeverity((w as { severity?: unknown }).severity),
            why: String((w as { why?: unknown }).why ?? '').trim(),
          }))
          .filter((w) => w.label)
      : [],
    strength_themes: Array.isArray(strong)
      ? strong
          .map((s) => ({
            title: String((s as { title?: unknown }).title ?? '').trim(),
            body: String((s as { body?: unknown }).body ?? '').trim(),
            badge: String((s as { badge?: unknown }).badge ?? '').trim() || 'Strength',
          }))
          .filter((s) => s.title)
      : [],
    bullets: Array.isArray(bullets) ? bullets.map((b) => String(b).trim()).filter(Boolean) : [],
  };
}

type InsightModalKey = 'styleFit' | 'weakSpots' | 'strengths';

// ─── Insight modal loading (don’t show stale aggregates until coach response) ─

function InsightCoachPanelLoading({ kind }: { kind: InsightModalKey }) {
  const copy =
    kind === 'weakSpots'
      ? {
          title: 'Reviewing your practice…',
          body: 'We’re connecting the dots between your scores and the objections that keep showing up, so you get a clear picture of what to work on.',
        }
      : kind === 'strengths'
        ? {
            title: 'Gathering your wins…',
            body: 'We’re reading your saved debriefs for the strengths you repeat — the things you already bring to the table on calls.',
          }
        : {
            title: 'Quick read…',
            body: 'Pulling your strongest and weakest buyer styles.',
          };
  const polishedModal = kind === 'weakSpots' || kind === 'strengths';
  const loadingBoxClass = polishedModal
    ? 'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-5'
    : 'rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)]/35 p-5';

  return (
    <div className={loadingBoxClass}>
      <div className="flex items-start gap-3">
        <Loader2
          className="mt-0.5 size-5 shrink-0 animate-spin text-[color:var(--t2)]"
          aria-hidden
        />
        <div className="min-w-0">
          <p className="text-sn-base font-semibold leading-snug text-[color:var(--t1)]">{copy.title}</p>
          <p className="mt-1.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">{copy.body}</p>
          <p className="mt-2 text-sn-xs text-[color:var(--t2)]/85">Usually just a few seconds.</p>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <Skeleton className="h-3 w-[72%] rounded bg-[color:var(--t2)]/10" />
        <Skeleton className="h-3 w-full rounded bg-[color:var(--t2)]/10" />
        <Skeleton className="h-3 w-[88%] rounded bg-[color:var(--t2)]/10" />
      </div>
    </div>
  );
}

function StyleFitCoachSnippet({ insight }: { insight: InsightAiResponse }) {
  const actions = (insight.bullets ?? [])
    .map((bullet) => specificRecommendation(bullet))
    .filter((bullet): bullet is string => Boolean(bullet))
    .slice(0, 2);
  if (!insight.headline && !insight.summary && actions.length === 0) return null;

  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3.5">
      {insight.headline ? (
        <p className="text-sn-base font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
          {insight.headline}
        </p>
      ) : null}
      {insight.summary ? (
        <p className="mt-1.5 text-sn-sm leading-snug text-[color:var(--t2)]">{insight.summary}</p>
      ) : null}
      {actions.length > 0 ? (
        <div className="mt-3 space-y-2">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
            How to improve
          </p>
          <ul className="space-y-1.5">
            {actions.map((action, i) => (
              <li key={`${i}-${action.slice(0, 24)}`} className="flex items-start gap-2 text-sn-sm leading-snug text-[color:var(--t1)]">
                <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// ─── Section chrome ───────────────────────────────────────────────────────────

type ReportTab = 'overview' | 'skills' | 'practice';

const REPORT_TABS = [
  { id: 'overview' as const, label: 'Overview' },
  { id: 'skills' as const, label: 'Skills' },
  { id: 'practice' as const, label: 'Practice' },
] as const;

function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h2 className={ADMIN_SECTION_TITLE}>{title}</h2>
      {subtitle ? <p className={cn('max-w-2xl', ADMIN_DENSE_PANEL_SUB)}>{subtitle}</p> : null}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyInsight({ message }: { message: string }) {
  return <p className="py-8 text-center text-sn-xs text-[color:var(--t2)]">{message}</p>;
}

type InsightAiResponse = {
  headline: string;
  summary: string;
  bullets: string[];
  weak_themes?: InsightAiWeakTheme[];
  strength_themes?: InsightAiStrengthTheme[];
  used_llm: boolean;
  error: string | null;
  cached?: boolean;
};

function insightModalToApiKind(m: InsightModalKey): 'style_fit' | 'weak_spots' | 'strengths' {
  if (m === 'styleFit') return 'style_fit';
  if (m === 'weakSpots') return 'weak_spots';
  return 'strengths';
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HatchLearnAnalyticsPage() {
  const { user, initialized, profile } = useAuthStore();
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(ALL_TIME_ANALYTICS_RANGE);
  const [insightModal, setInsightModal] = useState<InsightModalKey | null>(null);
  const [tab, setTab] = useState<ReportTab>('overview');
  const analyticsEnabled = Boolean(user?.id && initialized);

  const { data: g } = useQuery({
    queryKey: ['gamification-me', user?.id],
    queryFn: async ({ signal }) => {
      const r = await authFetch<GamificationSummary>('/api/gamification/me', { signal });
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
    retry: 1,
  });

  const { data: allSessions = [], isError: sessionsFailed } = useQuery({
    queryKey: ['analytics-training-sessions', user?.id],
    queryFn: async ({ signal }) => {
      const res = await authFetch<unknown>('/api/training/sessions?limit=200', {
        timeoutMs: 60_000,
      });
      if (signal.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      if (res.error || res.data == null) {
        const msg = String(res.error || '');
        if (/abort|cancel/i.test(msg)) {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        }
        throw new Error(res.error || 'Failed to load sessions');
      }
      return normalizeSessionsPayload(res.data);
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
    retry: 2,
  });

  const { data: skillRadarData, isLoading: skillRadarPending } = useQuery({
    queryKey: repAnalyticsQueryKey('skill-radar', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>(repAnalyticsUrl('/api/analytics/skill-radar', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: personaData } = useQuery({
    queryKey: repAnalyticsQueryKey('persona-compat', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ personas: PersonaCompatibilityItem[] }>(
        repAnalyticsUrl('/api/analytics/persona-compatibility', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: frictionData } = useQuery({
    queryKey: repAnalyticsQueryKey('friction-objections', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ objections: FrictionObjectionItem[] }>(
        repAnalyticsUrl('/api/analytics/friction-objections', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: goldenData } = useQuery({
    queryKey: repAnalyticsQueryKey('golden-patterns', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ patterns: GoldenPatternItem[] }>(
        repAnalyticsUrl('/api/analytics/golden-patterns', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const insightApiKind = insightModal ? insightModalToApiKind(insightModal) : null;
  const {
    data: insightAi,
    isLoading: insightAiPending,
    isError: insightAiError,
  } = useQuery({
    queryKey: ['analytics-insight-ai', user?.id, insightApiKind],
    queryFn: async ({ signal }) => {
      if (!insightApiKind) return null;
      const r = await authFetch<InsightAiResponse>('/api/analytics/insight-ai', {
        method: 'POST',
        body: JSON.stringify({ kind: insightApiKind }),
        timeoutMs: 90_000,
      });
      if (signal.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      if (r.error || !r.data) {
        const msg = String(r.error || '');
        if (/abort|cancel/i.test(msg)) {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        }
        throw new Error(r.error || 'Could not load AI readout');
      }
      return normalizeInsightAiPayload(r.data);
    },
    enabled: Boolean(user?.id && initialized && insightModal),
    staleTime: 20 * 60_000,
    retry: 1,
  });

  const { data: trainingTimeData } = useQuery({
    queryKey: repAnalyticsQueryKey('training-time', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ total_minutes: number }>(
        repAnalyticsUrl('/api/analytics/total-training-time', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const rangeBounds = useMemo(() => analyticsRangeBounds(dateRange), [dateRange]);
  const priorBounds = useMemo(() => analyticsPriorRangeBounds(dateRange), [dateRange]);
  const comparisonLead = analyticsRangeComparisonLead(dateRange);

  const periodSessions = useMemo(
    () => sessionsInRange(allSessions, rangeBounds.startMs, rangeBounds.endMs),
    [allSessions, rangeBounds],
  );
  const completedPeriodSessions = useMemo(
    () => periodSessions.filter(isCompletedSimulation),
    [periodSessions],
  );
  const priorPeriodSessions = useMemo(
    () => sessionsInRange(allSessions, priorBounds.startMs, priorBounds.endMs),
    [allSessions, priorBounds],
  );
  const completedPriorPeriodSessions = useMemo(
    () => priorPeriodSessions.filter(isCompletedSimulation),
    [priorPeriodSessions],
  );
  const practiceVolume = useMemo(
    () => buildPracticeVolume(allSessions, dateRange),
    [allSessions, dateRange],
  );
  const scoreTrend = useMemo(
    () => buildScoreTrendSeries(allSessions, dateRange),
    [allSessions, dateRange],
  );
  const periodScoreDelta = useMemo(
    () => buildPeriodScoreDelta(allSessions, dateRange),
    [allSessions, dateRange],
  );

  const periodAvgScore = useMemo(() => {
    const scored = periodSessions.map(sessionScore).filter((s): s is number => s !== null);
    if (!scored.length) return null;
    return Math.round(scored.reduce((a, b) => a + b, 0) / scored.length);
  }, [periodSessions]);

  const periodMinutes = trainingTimeData?.total_minutes ?? computeTotalMinutes(periodSessions);
  const priorMinutes = computeTotalMinutes(priorPeriodSessions);
  const totalHours = periodMinutes > 0
    ? periodMinutes >= 60 ? `${Math.floor(periodMinutes / 60)}h ${periodMinutes % 60}m` : `${periodMinutes}m`
    : 'None yet';

  const repName =
    typeof profile?.full_name === 'string' && profile.full_name.trim()
      ? profile.full_name.trim()
      : 'You';
  const daysSincePractice = useMemo(() => {
    const times = allSessions.map(sessionTimeMs).filter((t): t is number => t != null);
    if (!times.length) return null;
    return Math.max(0, Math.floor((Date.now() - Math.max(...times)) / DAY_MS));
  }, [allSessions]);
  const skillPoints = useMemo(() => {
    const current = skillRadarData?.current;
    if (!current) return [];
    return RADAR_SKILL_KEYS.map((key) => ({
      label: plainSkillLabel(key),
      score: Number((current as unknown as Record<string, number>)[key] ?? 0),
    })).filter((row) => row.score > 0);
  }, [skillRadarData]);

  const hasSkillData = (skillRadarData?.current?.calls_analyzed ?? 0) > 0;

  const isAllTime = dateRange.mode === 'all';
  const minD = periodMinutes - priorMinutes;
  const minutesChange = isAllTime
    ? 'Lifetime practice time'
    : minD === 0
      ? 'Same as prior period'
      : minD > 0
        ? `+${minD}m vs ${comparisonLead}`
        : `${minD}m vs ${comparisonLead}`;

  const isNewToAnalytics = !allSessions.some(isCompletedSimulation);

  return (
    <HatchLearnDashboardShell>
          <div className="sn-dashboard-readable w-full">

            <RepPageHeader
              roleLabel="Analytics"
              pageTitle="Performance Report"
              subtitle={
                dateRange.mode === 'all'
                  ? 'All saved practice. Open a card for the breakdown.'
                  : `${analyticsRangeMetricsCaption(dateRange)}. Compared with ${comparisonLead}.`
              }
              actions={<RepPerformanceDateRangeControl value={dateRange} onChange={setDateRange} />}
            />

            <div className="-mt-3 overflow-x-auto border-b border-[color:var(--line2)]">
              <PageSectionTabBar
                tabs={REPORT_TABS}
                active={tab}
                onChange={setTab}
                ariaLabel="Performance report section"
                className="min-w-max gap-6 sm:gap-7"
              />
            </div>

            <AnimatePresence mode="wait">
              <motion.div key={tab} className="mt-6 space-y-5 sm:space-y-6" {...PANEL_MOTION}>
                {sessionsFailed ? (
                  <div className={cn(HATCH_WARN_ALERT_BANNER_CLASS, 'rounded-lg px-4 py-3 text-sn-sm leading-snug')} role="alert">
                    Could not load practice sessions, so simulation counts may be incomplete. Refresh and try again.
                  </div>
                ) : null}

                {tab === 'overview' ? (
                  <>
                    <RepAnalyticsKpiStrip
                      repId={user?.id ?? 'self'}
                      repName={repName}
                      calls={completedPeriodSessions.length}
                      priorCalls={isAllTime ? null : completedPriorPeriodSessions.length}
                      avgScore={periodAvgScore}
                      priorAvgScore={isAllTime ? null : periodScoreDelta.lastAvg}
                      minutesLabel={totalHours}
                      minutesDeltaLabel={minutesChange}
                      minutesDelta={isAllTime ? null : minD}
                      rank={g?.rank ?? null}
                      isAllTime={isAllTime}
                      daysSincePractice={daysSincePractice}
                      skills={skillPoints}
                      volume={practiceVolume.map((point) => ({ label: point.label, value: point.count }))}
                      scores={scoreTrend.map((point) => ({ label: point.label, value: point.roll }))}
                    />

                    {isNewToAnalytics && (
                      <section
                        aria-label="Getting started"
                        className={cn(ENTERPRISE_SURFACE_STATIC, 'px-5 py-5 sm:px-6')}
                      >
                        <p className="text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Getting started</p>
                        <h2 className={cn('mt-1.5', A_CARD_TITLE)}>Practice to fill in this report</h2>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Link href="/training" className={REP_ANALYTICS_PRIMARY_BTN_CLASS}>
                            <Play className="size-3.5" aria-hidden />
                            {wording.rep.actions.startPractice}
                            <ChevronRight className="size-3.5" aria-hidden />
                          </Link>
                          <Link
                            href={REP_HOME_PROGRAMS_PATH}
                            className="inline-flex h-8 items-center rounded-lg px-3 text-sn-xs font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
                          >
                            {wording.rep.actions.assignedTraining}
                          </Link>
                        </div>
                      </section>
                    )}

                    <RepDeepAnalytics userId={user?.id} enabled={analyticsEnabled} dateRange={dateRange} view="coach" />

                    <section aria-label="Coaching insights">
                      <SectionHeading title="Coaching insights" subtitle="Open a topic for the full readout." />
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        {(
                          [
                            {
                              key: 'styleFit' as const,
                              title: 'Style fit',
                              body: 'How you score with each buyer style you have practiced.',
                              icon: Users,
                              shell: WORKSPACE_KPI_ICON_SHELL.blue,
                            },
                            {
                              key: 'weakSpots' as const,
                              title: 'Weak spots',
                              body: 'Objections that show up when your scores slip.',
                              icon: AlertTriangle,
                              shell: WORKSPACE_KPI_ICON_SHELL.amber,
                            },
                            {
                              key: 'strengths' as const,
                              title: 'Strengths',
                              body: 'Patterns your debriefs say you repeat on calls.',
                              icon: Award,
                              shell: WORKSPACE_KPI_ICON_SHELL.emerald,
                            },
                          ]
                        ).map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setInsightModal(item.key)}
                            className={cn(
                              ENTERPRISE_SURFACE_STATIC,
                              'group flex h-full flex-col gap-3 p-5 text-left transition-colors hover:border-[color:var(--line)]',
                            )}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <IconWell icon={item.icon} shell={item.shell} />
                              <ChevronRight className="mt-2 size-4 text-[color:var(--t3)] transition-colors group-hover:text-[color:var(--blue)]" aria-hidden />
                            </div>
                            <div className="min-w-0">
                              <p className={A_CARD_TITLE}>{item.title}</p>
                              <p className={cn('mt-1', A_META)}>{item.body}</p>
                            </div>
                            <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sn-sm font-semibold text-[color:var(--blue)]">
                              Open
                              <ArrowRight className="size-3.5" aria-hidden />
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>

                    <RepPracticeInsights
                      sessions={periodSessions}
                      personas={personaData?.personas}
                      objections={frictionData?.objections}
                    />
                  </>
                ) : tab === 'skills' ? (
                  <>
                    <section aria-label="Skill profile">
                      <SectionHeading
                        title="Your skill snapshot"
                        subtitle="Eight skills that shape how your calls go. Tap a bar on the left to see coaching on the right."
                      />
                      {skillRadarPending ? (
                        <RepSkillSuperpowersPanel data={null} loading />
                      ) : hasSkillData && skillRadarData?.current ? (
                        <RepSkillSuperpowersPanel data={skillRadarData} loading={false} />
                      ) : (
                        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
                          <EmptyInsight message="No skill data yet." />
                        </div>
                      )}
                    </section>

                    <RepDeepAnalytics userId={user?.id} enabled={analyticsEnabled} dateRange={dateRange} view="skills" />
                  </>
                ) : (
                  <>
                    <section aria-label="Practice trends">
                      <SectionHeading
                        title="Practice trends"
                        subtitle="Your pace, rhythm, and score spread for the selected range."
                      />
                      <RepAnalyticsChartBoard
                        volume={practiceVolume.map((point) => ({ label: point.label, value: point.count }))}
                        scores={scoreTrend.map((point) => ({ label: point.label, value: point.roll }))}
                        skills={skillPoints}
                        sessions={periodSessions.map((row) => ({
                          timeMs: sessionTimeMs(row),
                          score: sessionScore(row),
                        }))}
                      />
                    </section>

                    <RepDeepAnalytics userId={user?.id} enabled={analyticsEnabled} dateRange={dateRange} view="practice" />
                  </>
                )}
              </motion.div>
            </AnimatePresence>

            <Dialog open={insightModal != null} onOpenChange={(open) => { if (!open) setInsightModal(null); }}>
              <DialogContent
                placement="right"
                className={cn(
                  'max-h-[min(88vh,720px)] max-w-[min(calc(100%-2rem),640px)] gap-0 overflow-y-auto p-0 sm:max-w-[720px]',
                  'border bg-[color:var(--s1)] text-[color:var(--t1)] shadow-xl',
                  insightModal === 'weakSpots' || insightModal === 'strengths'
                    ? 'rounded-2xl border-[color:var(--line2)]'
                    : 'rounded-xl border-[color:var(--line)] shadow-lg',
                  'ring-0 ring-offset-0 outline-none focus:ring-0',
                )}
              >
                <DialogHeader
                  className={cn(
                    'border-b px-5 sm:px-6',
                    insightModal === 'weakSpots' || insightModal === 'strengths'
                      ? 'border-[color:var(--line2)] py-5'
                      : 'border-[color:var(--line)] py-4',
                  )}
                >
                  {insightModal === 'weakSpots' ? (
                    <div className="flex items-start gap-3.5 pr-8">
                      <div
                        className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]"
                        aria-hidden
                      >
                        <AlertTriangle className="size-5 text-amber-500/90" strokeWidth={2} />
                      </div>
                      <div className="min-w-0 space-y-1.5">
                        <DialogTitle className="text-left text-sn-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                          Growth areas
                        </DialogTitle>
                        <DialogDescription className="text-left text-sn-sm leading-relaxed text-[color:var(--t2)]">
                          Where your practice scores tend to slip, and which objections often show up alongside them —
                          so you know what to work on next.
                        </DialogDescription>
                      </div>
                    </div>
                  ) : insightModal === 'strengths' ? (
                    <div className="min-w-0 space-y-1.5 pr-8">
                      <DialogTitle className="text-left text-sn-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                        Your strengths
                      </DialogTitle>
                      <DialogDescription className="text-left text-sn-sm leading-relaxed text-[color:var(--t2)]">
                        What your debriefs say you do well, again and again — patterns you can lean on with confidence on
                        your next calls.
                      </DialogDescription>
                    </div>
                  ) : (
                    <>
                      <DialogTitle className="text-left text-sn-md font-semibold tracking-tight text-[color:var(--t1)]">
                        How you show up by buyer style
                      </DialogTitle>
                      <DialogDescription className="text-left text-sn-sm leading-snug text-[color:var(--t2)]">
                        Your DISC averages — plus a quick tip on where to add reps.
                      </DialogDescription>
                    </>
                  )}
                </DialogHeader>
                <div className="px-5 py-5 sm:px-6">
                  <div className="mb-5">
                    {insightAiPending && insightModal ? (
                      <InsightCoachPanelLoading kind={insightModal} />
                    ) : null}
                    {insightAiError && !insightAiPending ? (
                      <p className={cn(HATCH_WARN_ALERT_BANNER_CLASS, 'rounded-lg px-4 py-3 text-sn-xs leading-snug')}>
                        We couldn’t finish your personalized coaching just now. Try closing this panel and opening it again in a moment.
                      </p>
                    ) : null}
                    {insightAi && !insightAiPending &&
                      (() => {
                        if (insightModal === 'styleFit') {
                          const hasStyleReadout =
                            Boolean(insightAi.headline) ||
                            Boolean(insightAi.summary) ||
                            (insightAi.bullets?.length ?? 0) > 0;
                          if (!hasStyleReadout) return null;
                          return (
                            <div className="mb-4">
                              <StyleFitCoachSnippet insight={insightAi} />
                            </div>
                          );
                        }

                        const nWeak = insightAi.weak_themes?.length ?? 0;
                        const nStrong = insightAi.strength_themes?.length ?? 0;
                        const showSummary = Boolean(insightAi.summary);
                        const hasReadout =
                          Boolean(insightAi.headline) ||
                          showSummary ||
                          (insightAi.bullets?.length ?? 0) > 0 ||
                          nWeak > 0 ||
                          nStrong > 0 ||
                          Boolean(insightAi.error);
                        if (!hasReadout) return null;
                        const coachEyebrow =
                          insightModal === 'weakSpots'
                            ? 'Your growth areas'
                            : 'What you’re great at';
                        return (
                        <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                          <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                            {coachEyebrow}
                          </p>
                          {insightAi.headline ? (
                            <h3 className="mt-2 text-sn-base font-semibold leading-snug text-[color:var(--t1)]">
                              {insightAi.headline}
                            </h3>
                          ) : null}
                          {showSummary ? (
                            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{insightAi.summary}</p>
                          ) : null}
                          {insightAi.bullets && insightAi.bullets.length > 0 ? (
                            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sn-xs leading-snug text-[color:var(--t2)]">
                              {insightAi.bullets.map((b, i) => (
                                <li key={`${i}-${b.slice(0, 40)}`}>{b}</li>
                              ))}
                            </ul>
                          ) : null}
                          {insightModal === 'weakSpots' && nWeak > 0 ? (
                            <div className="mt-4 border-t border-[color:var(--line2)] pt-4">
                              <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                                Themes to focus on
                              </p>
                              <div className="mt-3">
                                <AiWeakThemesList themes={insightAi.weak_themes ?? []} />
                              </div>
                            </div>
                          ) : null}
                          {insightModal === 'strengths' && nStrong > 0 ? (
                            <div className="mt-4 border-t border-[color:var(--line2)] pt-4">
                              <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                                Standout patterns
                              </p>
                              <div className="mt-3">
                                <AiStrengthThemesList themes={insightAi.strength_themes ?? []} />
                              </div>
                            </div>
                          ) : null}
                          {insightAi.error === 'openai_not_configured' ? (
                            <p className="mt-3 text-sn-xs leading-snug text-amber-200/95">
                              Personalized coaching isn’t available in this workspace yet. You can still use the details below from your saved practice.
                            </p>
                          ) : null}
                          {insightAi.error === 'llm_failed' ? (
                            <p className="mt-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">
                              We couldn’t tailor this view just now. The practice details below are still yours to use — try opening this again in a little bit.
                            </p>
                          ) : null}
                        </div>
                        );
                      })()}
                  </div>

                  {insightModal === 'styleFit' && (
                    <>
                      {personaData?.personas?.length ? (
                        <>
                          <p className="mb-3 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                            Your scores by style
                          </p>
                          <PersonaMatrix personas={personaData.personas} />
                          {personaData.personas.length === 1 && (
                            <p className="mt-3 text-sn-xs leading-snug text-[color:var(--t2)]">
                              Practice with more DISC profiles to compare styles.
                            </p>
                          )}
                        </>
                      ) : (
                        <EmptyInsight message="No style fit data yet." />
                      )}
                    </>
                  )}
                  {insightModal === 'weakSpots' && (
                    <div className="space-y-5">
                      {frictionData?.objections?.length ? (
                        !(insightAi?.used_llm && (insightAi.weak_themes?.length ?? 0) > 0) ? (
                          <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4">
                            <FrictionCloud objections={frictionData.objections} variant="neutral" />
                          </div>
                        ) : null
                      ) : (
                        <EmptyInsight message="No weak spot data yet." />
                      )}
                    </div>
                  )}
                  {insightModal === 'strengths' && (
                    <div className="space-y-5">
                      {goldenData?.patterns?.length ? (
                        !(insightAi?.used_llm && (insightAi.strength_themes?.length ?? 0) > 0) ? (
                          <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4">
                            <GoldenPatterns patterns={goldenData.patterns} variant="neutral" />
                          </div>
                        ) : null
                      ) : (
                        <EmptyInsight message="No strengths data yet." />
                      )}
                    </div>
                  )}
                  <p
                    className={cn(
                      'mt-6 border-t pt-4 text-sn-xs leading-relaxed text-[color:var(--t2)]',
                      insightModal === 'weakSpots' || insightModal === 'strengths'
                        ? 'border-[color:var(--line2)]'
                        : 'border-[color:var(--line)]',
                    )}
                  >
                    {insightModal === 'styleFit'
                      ? 'Updates after more persona-tagged practice.'
                      : insightModal === 'weakSpots'
                        ? 'Based on your saved scored sessions. Open again after more practice to refresh these themes.'
                        : insightModal === 'strengths'
                          ? 'Based on your saved scored sessions. Open again after more practice to refresh these strengths.'
                          : 'Everything here is based on your own saved scored sessions. Open this card again after more practice to see how your themes shift.'}
                  </p>
                </div>
              </DialogContent>
            </Dialog>

          </div>{/* end sn-dashboard-readable */}
        </HatchLearnDashboardShell>
  );
}