import { repSegmentColor } from '@/components/analytics/analyticsAccent';
import type { NumberBreakdown } from '@/components/analytics/numberBreakdown';
import { projectSeries } from '@/lib/analytics/forecastSeries';
import { firstName, getComparisonText } from '@/lib/wording/kpiMath';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import { wording } from '@/lib/wording/wording';

/** Call scores use the same 75 mark already drawn on the rep score chart. */
const CALL_SCORE_MARK = 75;

export type RepSkillPoint = { label: string; score: number };

export type RepSeriesPoint = { label: string; value: number };

export type RepAnalyticsPanelInput = {
  repId: string;
  repName: string;
  calls: number;
  priorCalls: number | null;
  avgScore: number | null;
  priorAvgScore: number | null;
  minutesLabel: string;
  minutesDeltaLabel: string;
  minutesDelta: number | null;
  rank: number | null;
  isAllTime: boolean;
  daysSincePractice: number | null;
  skills: RepSkillPoint[];
  volume: RepSeriesPoint[];
  scores: RepSeriesPoint[];
};

export type RepAnalyticsCardModel = {
  id: 'calls' | 'score' | 'time' | 'rank';
  label: string;
  value: string;
  change: string;
  tone: 'up' | 'down' | 'flat';
  accent: NumberBreakdown['accent'];
  panel: NumberBreakdown;
};

const copy = wording.rep;

export function buildRepAnalyticsCards(input: RepAnalyticsPanelInput): RepAnalyticsCardModel[] {
  const name = firstName(input.repName);
  const weakest = weakestSkill(input.skills);
  const activity = activityLine(name, input.daysSincePractice);
  const historyHref = '/hatch/learn/history';
  const self = (detail: string) => [
    { id: input.repId || 'self', name, detail, href: historyHref },
  ];

  const callComparison = input.isAllTime
    ? 'All saved practice'
    : getComparisonText({
        current: input.calls,
        previous: input.priorCalls,
        unit: '',
        audience: 'rep',
      }) || 'Same pace as the previous range';

  const scoreComparison =
    input.avgScore == null
      ? 'No scored calls in this range'
      : input.isAllTime
        ? 'Lifetime average'
        : getComparisonText({
            current: input.avgScore,
            previous: input.priorAvgScore,
            unit: '',
            audience: 'rep',
          }) || 'Flat vs the previous range';

  const scoreHeadline =
    input.avgScore == null ? 'No score yet' : `${Math.round(input.avgScore)}/100`;

  const bottleneck = weakest
    ? `${name}'s lowest skill is ${weakest.label} at ${Math.round(weakest.score)}/100`
    : null;

  const scoreImpact =
    input.avgScore == null
      ? activity
      : input.avgScore < CALL_SCORE_MARK
        ? `${name} is at ${Math.round(input.avgScore)}/100, under ${CALL_SCORE_MARK} on recent calls`
        : activity;

  return [
    {
      id: 'calls',
      label: copy.screens.analytics.calls,
      value: String(input.calls),
      change: callComparison,
      tone: toneFrom(input.calls, input.priorCalls, input.isAllTime),
      accent: 'sky',
      panel: {
        title: copy.screens.analytics.calls,
        accent: 'sky',
        headline: `${input.calls} calls`,
        comparison: callComparison,
        outlook: outlook(input.volume),
        outlookUnit: '',
        people: self(callComparison),
        actions: [{ label: copy.actions.startPractice, href: '/training' }],
        bottleneck,
        impact: activity,
        segments: skillSegments(input.skills),
      },
    },
    {
      id: 'score',
      label: copy.screens.analytics.score,
      value: input.avgScore == null ? 'No score' : String(Math.round(input.avgScore)),
      change: scoreComparison,
      tone: toneFrom(input.avgScore, input.priorAvgScore, input.isAllTime),
      accent: 'violet',
      panel: {
        title: copy.screens.analytics.score,
        accent: 'violet',
        headline: scoreHeadline,
        comparison: scoreComparison,
        outlook: outlook(input.scores, [0, 100]),
        outlookUnit: '',
        people: self(scoreComparison),
        actions: [{ label: copy.actions.startPractice, href: '/training' }],
        bottleneck,
        impact: scoreImpact,
        segments: skillSegments(input.skills),
      },
    },
    {
      id: 'time',
      label: copy.screens.analytics.time,
      value: input.minutesLabel,
      change: input.minutesDeltaLabel,
      tone: input.minutesDelta == null || input.minutesDelta === 0 ? 'flat' : input.minutesDelta > 0 ? 'up' : 'down',
      accent: 'emerald',
      panel: {
        title: copy.screens.analytics.time,
        accent: 'emerald',
        headline: input.minutesLabel,
        comparison: input.minutesDeltaLabel,
        outlook: outlook(input.volume),
        outlookUnit: '',
        people: self(input.minutesDeltaLabel),
        actions: [{ label: copy.actions.assignedTraining, href: REP_HOME_PROGRAMS_PATH }],
        bottleneck,
        impact: activity,
        segments: skillSegments(input.skills).slice(0, 4),
      },
    },
    {
      id: 'rank',
      label: copy.screens.analytics.rank,
      value: input.rank != null ? `#${input.rank}` : 'Unranked',
      change: input.rank != null ? `${name} is #${input.rank} on the leaderboard` : 'Run a scored call to get a rank',
      tone: 'flat',
      accent: 'amber',
      panel: {
        title: copy.screens.analytics.rank,
        accent: 'amber',
        headline: input.rank != null ? `#${input.rank}` : 'Unranked',
        comparison:
          input.rank != null
            ? `${name} is #${input.rank}. Rank is listed before anyone else.`
            : `${name} has no rank until a scored call lands`,
        outlook: [],
        outlookUnit: '',
        people: self(input.rank != null ? `Rank #${input.rank}` : 'Not ranked yet'),
        actions: [{ label: copy.actions.leaderboard, href: '/hatch/learn/leaderboard' }],
        bottleneck,
        impact: activity,
        segments: [],
      },
    },
  ];
}

export function weekdaySegments(
  rows: { timeMs: number | null; score: number | null }[],
): { label: string; count: number; avg: number | null }[] {
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const buckets = labels.map((label) => ({ label, count: 0, sum: 0, scored: 0 }));
  for (const row of rows) {
    if (row.timeMs == null) continue;
    const day = new Date(row.timeMs).getDay();
    const bucket = buckets[day];
    if (!bucket) continue;
    bucket.count += 1;
    if (row.score != null) {
      bucket.sum += row.score;
      bucket.scored += 1;
    }
  }
  return [1, 2, 3, 4, 5, 6, 0].map((index) => {
    const bucket = buckets[index];
    return {
      label: bucket.label,
      count: bucket.count,
      avg: bucket.scored ? Math.round(bucket.sum / bucket.scored) : null,
    };
  });
}

export function scoreBands(scores: number[]): { label: string; count: number }[] {
  const bands = [
    { label: 'Under 50', count: 0 },
    { label: '50–69', count: 0 },
    { label: '70–84', count: 0 },
    { label: '85–100', count: 0 },
  ];
  for (const score of scores) {
    if (!Number.isFinite(score)) continue;
    if (score < 50) bands[0].count += 1;
    else if (score < 70) bands[1].count += 1;
    else if (score < 85) bands[2].count += 1;
    else bands[3].count += 1;
  }
  return bands;
}

function weakestSkill(skills: RepSkillPoint[]): RepSkillPoint | null {
  const scored = skills.filter((skill) => Number.isFinite(skill.score));
  if (scored.length === 0) return null;
  return [...scored].sort((a, b) => a.score - b.score || a.label.localeCompare(b.label))[0] ?? null;
}

function skillSegments(skills: RepSkillPoint[]): NumberBreakdown['segments'] {
  return [...skills]
    .sort((a, b) => a.score - b.score)
    .slice(0, 6)
    .map((skill, index) => ({
      label: skill.label,
      value: Math.round(skill.score),
      max: 100,
      detail: `${Math.round(skill.score)}/100`,
      color: repSegmentColor(index),
    }));
}

function outlook(series: RepSeriesPoint[], clamp?: [number, number]) {
  const recent = series.slice(-8);
  return projectSeries(
    recent.map((point) => point.value),
    {
      horizon: 3,
      labels: recent.map((point) => point.label),
      clamp,
    },
  );
}

function activityLine(name: string, days: number | null): string | null {
  if (days == null) return null;
  if (days === 0) return `${name} practiced today`;
  if (days === 1) return `${name} last practiced yesterday`;
  return `${name} last practiced ${days} days ago`;
}

function toneFrom(current: number | null, previous: number | null, isAllTime: boolean): 'up' | 'down' | 'flat' {
  if (isAllTime || current == null || previous == null || current === previous) return 'flat';
  return current > previous ? 'up' : 'down';
}
