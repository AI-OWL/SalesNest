/** Course Analytics derived copy and chart helpers. No invented scores. */

export const READY_MARK = 70;
export const GAP_WEEKS = 4;

export type TimeDay = {
  date: string;
  reading: number;
  quiz: number;
  voice: number;
  practice: number;
};

export type PracticeCallPoint = {
  at: string;
  score: number;
  session_id: string;
  module_id: string | null;
};

export type ModuleFinished = { module_id: string; title: string; at: string };

export type PacePoint = { at: string; count: number };

export function coachSentence(facts: {
  readingShare: number | null;
  weakVoice: { title: string; score: number } | null;
  daysActive: number;
  daysInRange: number;
}): string {
  const bits: string[] = [];
  if (facts.readingShare != null) {
    bits.push(
      facts.readingShare >= 50
        ? `${facts.readingShare}% of tracked time was reading.`
        : `${100 - facts.readingShare}% of tracked time was practice, quizzes, or voice checks.`,
    );
  }
  if (facts.weakVoice) {
    bits.push(
      `${facts.weakVoice.title} is at ${facts.weakVoice.score}, below ${READY_MARK}.`,
    );
  }
  if (facts.daysInRange > 0 && facts.daysActive >= 0) {
    bits.push(`${facts.daysActive} of ${facts.daysInRange} days had learning activity.`);
  }
  return bits.join(' ') || 'Keep going — more tracked activity will fill this coach line.';
}

export function vsMedianCopy(you: number | null | undefined, median: number | null | undefined): string | null {
  if (you == null || median == null) return null;
  if (you === median) return 'At the team median';
  if (you > median) return 'Ahead of the median';
  return 'Behind the median';
}

export function slowerAheadLabel(youSeconds: number, avgSeconds: number | null): string | null {
  if (avgSeconds == null || avgSeconds <= 0) return null;
  const deltaMin = Math.round((youSeconds - avgSeconds) / 60);
  if (deltaMin === 0) return 'On pace with the average learner';
  if (deltaMin > 0) return `${deltaMin} min slower than the average learner`;
  return `${Math.abs(deltaMin)} min ahead of the average learner`;
}

export type CallGap = { startMs: number; endMs: number; weeks: number };

export function practiceGaps(
  calls: PracticeCallPoint[],
  finished: ModuleFinished[],
  nowMs = Date.now(),
): CallGap[] {
  const times = calls
    .map((c) => Date.parse(c.at))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  if (times.length === 0) return [];
  const gaps: CallGap[] = [];
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  for (let i = 1; i < times.length; i += 1) {
    const span = times[i] - times[i - 1];
    if (span >= GAP_WEEKS * weekMs) {
      gaps.push({
        startMs: times[i - 1],
        endMs: times[i],
        weeks: Math.round(span / weekMs),
      });
    }
  }
  const tail = nowMs - times[times.length - 1];
  if (tail >= GAP_WEEKS * weekMs) {
    gaps.push({
      startMs: times[times.length - 1],
      endMs: nowMs,
      weeks: Math.round(tail / weekMs),
    });
  }
  void finished;
  return gaps;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h <= 0) return `${m}m`;
  return `${h}h ${m}m`;
}

export function dayLabel(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function modulesShortAtTarget(args: {
  modulesDone: number;
  totalModules: number;
  done: PacePoint[];
  targetDate?: string | null;
  asOf?: Date;
}): { short: number; neededByNow: number; projectedDone: number } | null {
  const total = args.totalModules;
  if (!total) return null;
  const asOf = args.asOf ?? new Date();
  let projectedDone = args.modulesDone;
  if (args.done.length >= 2) {
    const first = Date.parse(args.done[0].at);
    const last = Date.parse(args.done[args.done.length - 1].at);
    const days = Math.max(1, (last - first) / (24 * 60 * 60 * 1000));
    const rate = (args.done[args.done.length - 1].count - args.done[0].count) / days;
    const horizonDays = args.targetDate
      ? Math.max(0, (Date.parse(`${args.targetDate}T23:59:59Z`) - asOf.getTime()) / (24 * 60 * 60 * 1000))
      : 21;
    projectedDone = Math.min(total, Math.round(args.modulesDone + rate * horizonDays));
  }
  if (!args.targetDate) return { short: 0, neededByNow: 0, projectedDone };

  const target = Date.parse(`${args.targetDate}T23:59:59Z`);
  if (!Number.isFinite(target)) return { short: 0, neededByNow: 0, projectedDone };
  const startMs = args.done.length ? Date.parse(args.done[0].at) : asOf.getTime();
  const span = Math.max(1, target - startMs);
  const elapsed = Math.min(span, Math.max(0, asOf.getTime() - startMs));
  const neededByNow = Math.min(total, Math.round((elapsed / span) * total));
  const short = Math.max(0, neededByNow - args.modulesDone);
  return { short, neededByNow, projectedDone };
}

export function latestCallCaption(calls: PracticeCallPoint[]): string | null {
  if (!calls.length) return null;
  const last = [...calls].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).at(-1);
  if (!last) return null;
  return `Latest practice call scored ${last.score}.`;
}

export function displayScore(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return String(Math.round(value));
}

export function chartHasPoints(count: number): boolean {
  return count >= 0;
}
