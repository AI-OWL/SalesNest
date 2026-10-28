import type { NumberBreakdown } from '@/components/analytics/numberBreakdown';
import { projectSeries } from '@/lib/analytics/forecastSeries';
import { scoreBands } from '@/features/analytics/rep/repKpiPanels';

export type PracticeHistoryKpiName = 'Total sessions' | 'Average score' | 'Personal best';

type HistorySession = {
  id: string;
  title: string;
  dateLabel: string;
  dateMs: number | null;
  score: number | null;
  feedbackHref: string;
};

const DAY_MS = 86_400_000;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function sessionRow(s: HistorySession, detail: string) {
  return { id: s.id, name: s.title || 'Practice session', detail, href: s.feedbackHref };
}

function scoreOutlook(sessions: HistorySession[]) {
  const recent = sessions
    .filter((s) => s.score != null && s.dateMs != null)
    .sort((a, b) => (a.dateMs ?? 0) - (b.dateMs ?? 0))
    .slice(-8);
  if (recent.length < 2) return [];
  return projectSeries(
    recent.map((s) => s.score ?? 0),
    { horizon: 3, labels: recent.map((s) => s.dateLabel), clamp: [0, 100] },
  );
}

export function buildPracticeHistoryKpiPanels(
  sessions: HistorySession[],
): Record<PracticeHistoryKpiName, NumberBreakdown> {
  const now = Date.now();
  const scored = sessions.filter((s) => s.score != null);
  const scores = scored.map((s) => s.score ?? 0);
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const best = scored.length ? [...scored].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0] : null;
  const lowest = scored.length ? [...scored].sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0] : null;
  const byNewest = [...sessions].sort((a, b) => (b.dateMs ?? 0) - (a.dateMs ?? 0));

  const last7 = sessions.filter((s) => s.dateMs != null && now - s.dateMs <= 7 * DAY_MS).length;
  const last30 = sessions.filter((s) => s.dateMs != null && now - s.dateMs <= 30 * DAY_MS).length;
  const lastPractice = byNewest[0]?.dateMs;
  const daysSince = lastPractice != null ? Math.floor((now - lastPractice) / DAY_MS) : null;
  const activityLine =
    daysSince == null
      ? null
      : daysSince === 0
        ? 'You practiced today.'
        : daysSince === 1
          ? 'You last practiced yesterday.'
          : `You last practiced ${daysSince} days ago.`;

  const bands = scoreBands(scores);
  const bandSegments = bands.map((band) => ({
    label: band.label,
    value: band.count,
    max: Math.max(scored.length, 1),
    detail: String(band.count),
  }));
  const outlook = scoreOutlook(sessions);
  const practiceAction = { label: 'Start practice', href: '/training' };

  return {
    'Total sessions': {
      title: 'Total sessions',
      accent: 'sky',
      headline: plural(sessions.length, 'session'),
      comparison: `${last7} in the last 7 days · ${last30} in the last 30 days`,
      outlook: [],
      outlookUnit: '',
      people: byNewest.slice(0, 6).map((s) =>
        sessionRow(s, s.score != null ? `${s.score}/100 · ${s.dateLabel}` : s.dateLabel),
      ),
      actions: [practiceAction],
      bottleneck:
        sessions.length - scored.length > 0
          ? `${plural(sessions.length - scored.length, 'session')} not scored yet`
          : null,
      impact: activityLine,
      segments: [
        { label: 'Last 7 days', value: last7, max: Math.max(sessions.length, 1), detail: String(last7) },
        { label: 'Last 30 days', value: last30, max: Math.max(sessions.length, 1), detail: String(last30) },
        { label: 'Scored', value: scored.length, max: Math.max(sessions.length, 1), detail: String(scored.length) },
      ],
    },
    'Average score': {
      title: 'Average score',
      accent: 'violet',
      headline: avg == null ? 'No score yet' : `${avg}/100`,
      comparison: scored.length
        ? `Across ${plural(scored.length, 'scored session')}`
        : 'Finish a scored practice run to see your average',
      outlook,
      outlookUnit: '',
      people: byNewest
        .filter((s) => s.score != null)
        .slice(0, 6)
        .map((s) => sessionRow(s, `${s.score}/100 · ${s.dateLabel}`)),
      actions: [practiceAction, { label: 'Open analytics', href: '/hatch/learn/analytics' }],
      bottleneck:
        lowest && avg != null && (lowest.score ?? 0) < 70
          ? `Lowest run: ${lowest.title || 'a session'} at ${lowest.score}/100`
          : null,
      impact:
        avg == null
          ? null
          : avg >= 80
            ? 'Strong average. Keep the streak going to hold it.'
            : avg >= 60
              ? 'Solid average. Replay your lowest scenario to lift it.'
              : 'Room to climb. Replay a scenario and review the coaching notes first.',
      segments: scored.length ? bandSegments : [],
    },
    'Personal best': {
      title: 'Personal best',
      accent: 'amber',
      headline: best ? `${best.score}/100` : 'No score yet',
      comparison: best ? `${best.title || 'Practice session'} · ${best.dateLabel}` : 'Set a scored run',
      outlook,
      outlookUnit: '',
      people: [...scored]
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .slice(0, 5)
        .map((s) => sessionRow(s, `${s.score}/100 · ${s.dateLabel}`)),
      actions: best
        ? [{ label: 'Review best run', href: best.feedbackHref }, practiceAction]
        : [practiceAction],
      bottleneck: null,
      impact:
        best && avg != null
          ? best.score === avg
            ? 'Your best matches your average.'
            : `Your best is ${(best.score ?? 0) - avg} points above your average.`
          : null,
      segments: scored.length ? bandSegments : [],
    },
  };
}
