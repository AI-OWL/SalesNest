import { skillMeta } from '@/features/analytics/rep/repAnalyticsCopy';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import {
  coachingTextMatchesMetric,
  type CoachingMetricKey,
} from '@/features/training/coachingMetricDetail';
import type { CallProfileData, VoiceSessionMetric } from './RepVoiceAnalytics';

export type VoiceDeliveryCoachingExample = {
  label: string;
  text: string;
  /** speechSynthesis rate (0.1–10, ~1 = normal) */
  rate: number;
  pitch?: number;
};

export type CategoryCoaching = {
  headline: string;
  intro: string;
  example: VoiceDeliveryCoachingExample;
};

export const CATEGORY_COACHING: Record<string, CategoryCoaching> = {
  pace_rhythm: {
    headline: 'Steady pace wins trust',
    intro:
      'Buyers need time to absorb numbers and next steps. Match a calm rhythm on key points, then use brief pauses instead of filler words.',
    example: {
      label: 'Ideal pace on pricing',
      text: 'The all-in is forty-two hundred a month. … That includes onboarding and support. … Does that line up with what you had in mind?',
      rate: 0.88,
      pitch: 1,
    },
  },
  tone_timbre: {
    headline: 'Warm, professional tone',
    intro:
      'Tone is how safe you sound before the words land. Stay conversational — not flat, not salesy — especially on opens and acknowledgments.',
    example: {
      label: 'Warm tonality',
      text: 'I hear you — timing is tight right now. … What would need to be true for this to feel worth a closer look?',
      rate: 0.92,
      pitch: 1.02,
    },
  },
  emotional_tone: {
    headline: 'Stay steady under pushback',
    intro:
      'When they object, slow down and validate first. Your voice should sound curious, not defensive — that keeps the conversation open.',
    example: {
      label: 'Calm objection response',
      text: 'That makes sense — budget is real. … Help me understand what you are comparing us to, so I do not waste your time.',
      rate: 0.9,
      pitch: 0.98,
    },
  },
  conversational_dynamics: {
    headline: 'Make space for them',
    intro:
      'Great calls feel like a dialogue. Ask, then stop. Let silence do work after your question or your price.',
    example: {
      label: 'Talk / listen balance',
      text: 'What would a good outcome from this call look like for you? … … … Got it — thank you for sharing that.',
      rate: 0.93,
      pitch: 1,
    },
  },
  pitch_intonation: {
    headline: 'Confident, varied pitch',
    intro:
      'End statements with a steady downward finish — not a question unless you are asking one. Add light energy on your opener only.',
    example: {
      label: 'Confident intonation',
      text: 'Thanks for making time today. … I will keep this focused — and I would love your take as we go.',
      rate: 0.95,
      pitch: 1.03,
    },
  },
  articulation_clarity: {
    headline: 'Clear, filler-free delivery',
    intro:
      'Replace um and like with a one-beat pause. Shorter sentences make you easier to follow on a phone line.',
    example: {
      label: 'Clean articulation',
      text: 'We help teams cut ramp time in half. … Next step — a twenty-minute walkthrough with your lead rep.',
      rate: 0.9,
      pitch: 1,
    },
  },
  authenticity: {
    headline: 'Sound like yourself — on purpose',
    intro:
      'Authentic delivery is consistent energy, honest pacing, and no scripted monotone. Practice until it feels natural.',
    example: {
      label: 'Natural presence',
      text: 'I will be direct — if this is not a fit, we will say so. … If it is, we will map a clear path forward together.',
      rate: 0.92,
      pitch: 1,
    },
  },
};

const PARAM_TO_META_KEY: Record<string, string> = {
  speaking_pace: 'speaking_pace',
  pause_quality: 'pause_quality',
  speech_rate_wpm: 'speaking_pace',
  vocal_confidence: 'vocal_confidence',
  energy_enthusiasm: 'energy_enthusiasm',
  tonality: 'tonality',
  filler_words: 'filler_words',
  filler_count: 'filler_words',
  objection_handling: 'objection_handling',
  talk_listen: 'talk_listen_ratio',
  overall_vocal: 'overall_vocal',
  pacing: 'pacing',
};

export type DeliveryParamLike = {
  key: string;
  label: string;
  value: number | null;
  valueKind: 'score' | 'count' | 'wpm';
  status: 'good' | 'watch' | 'flag' | null;
  track: 'skill' | 'style';
};

export function coachingTipsForParams(params: DeliveryParamLike[], max = 3): string[] {
  const scored = params
    .filter((p) => p.valueKind === 'score' && p.value != null)
    .sort((a, b) => (a.value ?? 100) - (b.value ?? 100));

  const tips: string[] = [];
  for (const p of scored) {
    if (p.status === 'good' && tips.length > 0) break;
    const metaKey = PARAM_TO_META_KEY[p.key] ?? p.key;
    const fix = skillMeta(metaKey).fix;
    if (fix && !tips.includes(fix)) tips.push(fix);
    if (tips.length >= max) break;
  }

  if (tips.length === 0) {
    tips.push('Run one scored voice practice and listen back for pace and tone on your opener.');
  }

  return tips.slice(0, max);
}

export function categoryCoaching(categoryId: string): CategoryCoaching {
  return (
    CATEGORY_COACHING[categoryId] ?? {
      headline: 'Keep practicing',
      intro: 'Use your scores on the left to spot what to work on next. Small changes in delivery add up quickly.',
      example: {
        label: 'Professional opener',
        text: 'Good to connect — I will keep this brief and make sure we leave with a clear next step.',
        rate: 0.92,
        pitch: 1,
      },
    }
  );
}

const PARAM_CATEGORY: Record<string, string> = {
  speaking_pace: 'pace_rhythm',
  pause_quality: 'pace_rhythm',
  speech_rate_wpm: 'pace_rhythm',
  pacing: 'pace_rhythm',
  vocal_confidence: 'pitch_intonation',
  energy_enthusiasm: 'pitch_intonation',
  tonality: 'tone_timbre',
  filler_words: 'articulation_clarity',
  filler_count: 'articulation_clarity',
  objection_handling: 'emotional_tone',
  talk_listen: 'conversational_dynamics',
  overall_vocal: 'authenticity',
};

export function exampleForParam(param: DeliveryParamLike): VoiceDeliveryCoachingExample {
  const catId = PARAM_CATEGORY[param.key];
  if (catId && CATEGORY_COACHING[catId]) {
    return { ...CATEGORY_COACHING[catId].example, label: `Example: ${param.label}` };
  }
  const meta = skillMeta(PARAM_TO_META_KEY[param.key] ?? param.key);
  return {
    label: `Example: ${param.label}`,
    text: meta.win,
    rate: 0.9,
    pitch: 1,
  };
}

export function weakestScoredParam(params: DeliveryParamLike[]): DeliveryParamLike | null {
  const scored = params.filter((p) => p.valueKind === 'score' && p.value != null);
  if (!scored.length) return null;
  return scored.reduce((min, p) => ((p.value ?? 100) < (min.value ?? 100) ? p : min));
}

const SKILL_TO_METRIC: Record<string, CoachingMetricKey> = {
  objection_handling: 'objection_handling',
  tonality: 'tonality',
  pacing: 'pacing',
  talk_listen: 'talk_listen_ratio',
};

const SKILL_META_KEY: Record<string, string> = {
  objection_handling: 'objection_handling',
  tonality: 'tonality',
  pacing: 'pacing',
  talk_listen: 'talk_listen_ratio',
};

const KEEP_PROPER = new Set([
  'pause',
  'hello',
  'smile',
  'slow',
  'ask',
  'try',
  'keep',
  'stay',
  'soft',
  'warm',
  'hatch',
]);

function isPracticeAssignment(text: string): boolean {
  const t = text.toLowerCase();
  return (
    /\brun a\b/.test(t) ||
    /\blive practice\b/.test(t) ||
    /\bvoice bot\b/.test(t) ||
    /\bbot session\b/.test(t) ||
    /\bpractice call with\b/.test(t) ||
    /\bdrill clear introductions\b/.test(t)
  );
}

/** Drop one-off buyer names so advice reads as a pattern, not a single call. */
export function generalizeBuyerNames(text: string): string {
  return text.replace(/\b[A-Z][a-z]{2,}\b/g, (word, offset: number) => {
    if (offset === 0) return word;
    if (KEEP_PROPER.has(word.toLowerCase())) return word;
    const before = text.slice(Math.max(0, offset - 2), offset);
    if (before === '' || /[.!?]\s*$/.test(before)) return word;
    return 'the buyer';
  });
}

function rankByFrequency(items: string[]): string[] {
  const counts = new Map<string, { text: string; n: number }>();
  for (const raw of items) {
    const key = raw.toLowerCase();
    const cur = counts.get(key);
    if (cur) cur.n += 1;
    else counts.set(key, { text: raw, n: 1 });
  }
  return [...counts.values()].sort((a, b) => b.n - a.n).map((row) => row.text);
}

function adviceFromSession(session: VoiceSessionMetric, metric: CoachingMetricKey): string[] {
  return (session.improvements ?? [])
    .map((item) => generalizeBuyerNames(humanizeDisplayText(item)))
    .filter((t) => t && !isPracticeAssignment(t) && coachingTextMatchesMetric(t, metric));
}

function linesFromSession(session: VoiceSessionMetric, metric: CoachingMetricKey): string[] {
  return (session.better_lines ?? [])
    .map((item) => generalizeBuyerNames(humanizeDisplayText(item)))
    .filter((t) => t && !isPracticeAssignment(t) && coachingTextMatchesMetric(t, metric));
}

/** Next step copy: most common delivery advice across scored calls, not a single session. */
export function nextStepFromCallAnalysis(
  profile: CallProfileData | null | undefined,
  skillId: string,
): CategoryCoaching {
  const metric = SKILL_TO_METRIC[skillId];
  const meta = skillMeta(SKILL_META_KEY[skillId] ?? skillId);
  const sessions = profile?.sessions ?? [];

  const tips: string[] = [];
  const lines: string[] = [];
  if (metric) {
    for (const session of sessions) {
      tips.push(...adviceFromSession(session, metric));
      lines.push(...linesFromSession(session, metric));
    }
    for (const raw of profile?.voice?.top_improvements ?? []) {
      const t = generalizeBuyerNames(humanizeDisplayText(raw));
      if (t && !isPracticeAssignment(t) && coachingTextMatchesMetric(t, metric)) tips.push(t);
    }
  }

  const rankedTips = rankByFrequency(tips);
  const rankedLines = rankByFrequency(lines);
  const headline = rankedTips[0] ?? humanizeDisplayText(meta.fix);
  const second = rankedTips[1];
  const intro =
    second && second.toLowerCase() !== headline.toLowerCase() ? second : '';
  const spoken = rankedLines[0] ?? humanizeDisplayText(meta.win);

  return {
    headline,
    intro,
    example: {
      label: rankedLines[0] ? 'Try this line' : 'How it should sound',
      text: spoken,
      rate: skillId === 'pacing' ? 0.88 : 0.92,
      pitch: 1,
    },
  };
}
