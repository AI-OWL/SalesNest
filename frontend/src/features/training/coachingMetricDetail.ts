import type { ScoreBreakdown } from '@/components/training/SessionReviewView';

export type CoachingMetricKey = 'tonality' | 'pacing' | 'objection_handling' | 'talk_listen_ratio';

export type UserTurnCoachingRow = {
  user_said: string;
  what_was_wrong?: string;
  better_approach?: string;
  coaching?: string;
};

export type ObjectionDetailRow = {
  objection: string;
  overcome: boolean;
  rep_response: string;
  better_response?: string | null;
};

export type CoachingMetricDetailInput = {
  metric: CoachingMetricKey;
  scores: ScoreBreakdown;
  strengths: string[];
  improvements: string[];
  metrics?: Record<string, unknown>;
  objections?: {
    total_raised: number;
    total_overcome: number;
    details: ObjectionDetailRow[];
  };
};

export type CoachingDetailSection = {
  title: string;
  subtitle?: string;
  items: string[];
  variant?: 'default' | 'strength' | 'growth' | 'quote';
};

export type CoachingMetricDetailContent = {
  label: string;
  score: number;
  summary: string;
  sections: CoachingDetailSection[];
};

const METRIC_LABELS: Record<CoachingMetricKey, string> = {
  tonality: 'Tonality',
  pacing: 'Pacing',
  objection_handling: 'Objections',
  talk_listen_ratio: 'Talk / listen',
};

const METRIC_ABOUT: Record<CoachingMetricKey, string> = {
  tonality:
    'Confidence, warmth, and energy in how you sound, building rapport without sounding scripted.',
  pacing:
    'How quickly you move the conversation, whether you leave room to listen, and if your energy matches the buyer.',
  objection_handling:
    'How you acknowledge pushback, stay empathetic, and move concerns forward instead of getting defensive.',
  talk_listen_ratio:
    'Balance between talking and discovering. Strong reps usually aim for roughly 40% you and 60% them.',
};

const FILTER_KEYWORDS: Record<CoachingMetricKey, string[]> = {
  tonality: ['tone', 'tonality', 'confiden', 'rapport', 'energy', 'voice', 'personable', 'opening', 'warm'],
  pacing: ['pace', 'pacing', 'pause', 'speed', 'monologue', 'rush', 'flow', 'wait'],
  objection_handling: [
    'objection',
    'pushback',
    'concern',
    'budget',
    'competitor',
    'hesita',
    'overcome',
    'price',
    'push back',
  ],
  talk_listen_ratio: ['listen', 'talk', 'discovery', 'question', 'dominat', 'balance', 'ratio', 'ask'],
};

export function coachingTextMatchesMetric(text: string, metric: CoachingMetricKey): boolean {
  const t = text.toLowerCase();
  return FILTER_KEYWORDS[metric].some((k) => t.includes(k));
}

function matchesMetric(text: string, metric: CoachingMetricKey): boolean {
  return coachingTextMatchesMetric(text, metric);
}

function clamp(n: unknown): number | null {
  if (typeof n !== 'number' || Number.isNaN(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function scoreVerdict(score: number): string {
  if (score >= 85) return 'Strong. This dimension helped the call land well.';
  if (score >= 70) return 'Solid. A few tweaks would make this a standout strength.';
  if (score >= 55) return 'Mixed. Some good moments, but inconsistency showed up here.';
  return 'Needs work. This dimension likely held the call back.';
}

function methodologyNote(metric: CoachingMetricKey, hasAudio: boolean): string {
  if (metric === 'tonality') {
    return hasAudio
      ? 'Final score blends ~70% vocal confidence from your recording with ~30% transcript based tone signals.'
      : 'Scored from how you came across in the transcript (confidence, rapport, energy).';
  }
  if (metric === 'pacing') {
    return hasAudio
      ? 'Final score blends ~70% speaking pace from audio with ~30% transcript pacing signals.'
      : 'Scored from conversation flow in the transcript: speed, pauses, and engagement.';
  }
  if (metric === 'objection_handling') {
    return 'Scored entirely from how you handled buyer pushback in the transcript.';
  }
  return 'Scored from turn taking and discovery in the transcript (ideal balance ~40% talk and ~60% listen).';
}

/** Per-line coaching rows from training session scoring (`metrics.user_turn_coaching`). */
export function parseUserTurnCoachingFromMetrics(
  metrics: Record<string, unknown> | undefined,
): UserTurnCoachingRow[] {
  const raw = metrics?.user_turn_coaching;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is Record<string, unknown> => typeof x === 'object' && x != null)
    .map((item) => ({
      user_said: String(item.user_said ?? '').trim(),
      what_was_wrong: String(item.what_was_wrong ?? item.issue ?? '').trim() || undefined,
      better_approach: String(item.better_approach ?? item.coaching ?? '').trim() || undefined,
      coaching:
        typeof item.coaching === 'string' && String(item.coaching).trim() ? String(item.coaching).trim() : undefined,
    }))
    .filter((r) => r.user_said.length > 0);
}

function userTurnCoaching(metrics: Record<string, unknown> | undefined): UserTurnCoachingRow[] {
  return parseUserTurnCoachingFromMetrics(metrics);
}

export function buildCoachingMetricDetail(input: CoachingMetricDetailInput): CoachingMetricDetailContent {
  const { metric, scores, strengths, improvements, metrics, objections } = input;
  const score = scores[metric];
  const label = METRIC_LABELS[metric];
  const audioScores = metrics?.audio_scores as Record<string, number> | undefined;
  const hasAudio =
    audioScores &&
    ['vocal_confidence', 'speaking_pace', 'filler_words', 'pause_quality', 'energy_enthusiasm'].some(
      (k) => typeof audioScores[k] === 'number',
    );

  const sections: CoachingDetailSection[] = [];

  sections.push({
    title: 'How we scored this',
    items: [methodologyNote(metric, Boolean(hasAudio))],
  });

  const signalLines: string[] = [];
  if (metric === 'tonality' && hasAudio) {
    const vc = clamp(audioScores!.vocal_confidence);
    const energy = clamp(audioScores!.energy_enthusiasm);
    if (vc != null) signalLines.push(`Vocal confidence (audio): ${vc}/100`);
    if (energy != null) signalLines.push(`Energy & enthusiasm (audio): ${energy}/100`);
    const fillers = clamp(audioScores!.filler_words);
    if (fillers != null) signalLines.push(`Verbal clarity / fillers (audio): ${fillers}/100`);
  }
  if (metric === 'pacing' && hasAudio) {
    const pace = clamp(audioScores!.speaking_pace);
    const pauses = clamp(audioScores!.pause_quality);
    if (pace != null) signalLines.push(`Speaking pace (audio): ${pace}/100`);
    if (pauses != null) signalLines.push(`Pause quality (audio): ${pauses}/100`);
  }
  if (metric === 'talk_listen_ratio' && metrics) {
    const userWords = metrics.user_word_count;
    const aiWords = metrics.ai_word_count;
    const total = metrics.total_words;
    if (
      typeof userWords === 'number' &&
      typeof aiWords === 'number' &&
      typeof total === 'number' &&
      total > 0
    ) {
      const talkPct = Math.round((userWords / total) * 100);
      const listenPct = 100 - talkPct;
      signalLines.push(`You spoke ${userWords} words · buyer ${aiWords} words (${talkPct}% / ${listenPct}%).`);
      signalLines.push('Target stretch: ~40% you and ~60% them on discovery heavy calls.');
    }
    if (typeof metrics.turn_count === 'number') {
      signalLines.push(`${metrics.turn_count} total turns in the conversation.`);
    }
  }
  if (metric === 'objection_handling' && objections) {
    signalLines.push(
      `${objections.total_overcome} of ${objections.total_raised} objections marked as handled well.`,
    );
  }
  if (signalLines.length) {
    sections.push({ title: 'Signals from this call', items: signalLines });
  }

  const relatedStrengths = strengths.filter((s) => matchesMetric(s, metric));
  if (relatedStrengths.length) {
    sections.push({
      title: 'What helped this score',
      subtitle: 'From your coaching summary',
      items: relatedStrengths,
      variant: 'strength',
    });
  }

  const relatedGrowth = improvements.filter((s) => matchesMetric(s, metric));
  if (relatedGrowth.length) {
    sections.push({
      title: 'What pulled it down',
      subtitle: 'Focus areas tied to this dimension',
      items: relatedGrowth,
      variant: 'growth',
    });
  }

  if (metric === 'objection_handling' && objections?.details?.length) {
    const lines = objections.details.flatMap((d) => {
      const status = d.overcome ? 'Handled' : 'Missed';
      const bits = [`${status}: “${d.objection}”`, `You said: “${d.rep_response}”`];
      if (d.better_response) bits.push(`Try next time: “${d.better_response}”`);
      return bits;
    });
    sections.push({
      title: 'Objection by objection',
      subtitle: 'Full thread from this session',
      items: lines,
      variant: 'quote',
    });
  }

  const coachingRows = userTurnCoaching(metrics).filter((row) => {
    const blob = [row.user_said, row.what_was_wrong, row.better_approach].filter(Boolean).join(' ');
    return matchesMetric(blob, metric);
  });
  if (coachingRows.length) {
    sections.push({
      title: 'Moments that shaped this score',
      subtitle: 'Line level coaching from your transcript',
      items: coachingRows.map((row) => {
        const wrong = row.what_was_wrong ? `Issue: ${row.what_was_wrong}` : '';
        const better = row.better_approach ? `Better: ${row.better_approach}` : '';
        return [`You: “${row.user_said}”`, wrong, better].filter(Boolean).join('\n');
      }),
      variant: 'quote',
    });
  }

  if (
    !relatedStrengths.length &&
    !relatedGrowth.length &&
    !coachingRows.length &&
    metric !== 'objection_handling'
  ) {
    const fallback = improvements.length ? improvements.slice(0, 2) : strengths.slice(0, 2);
    if (fallback.length) {
      sections.push({
        title: 'Session takeaways',
        subtitle: 'General feedback that may apply here',
        items: fallback,
      });
    }
  }

  return {
    label,
    score,
    summary: `${scoreVerdict(score)} ${METRIC_ABOUT[metric]}`,
    sections,
  };
}
