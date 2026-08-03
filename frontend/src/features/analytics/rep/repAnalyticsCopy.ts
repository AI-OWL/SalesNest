/** Plain English skill labels for non-technical sales reps. */

import { humanizeDisplayText } from '@/lib/copy/humanize';

export type SkillMeta = {
  /** Primary label shown in UI */
  name: string;
  /** One line: what this skill means on a call */
  tagline: string;
  fix: string;
  win: string;
};

const SKILL_META: Record<string, SkillMeta> = {
  empathy: {
    name: 'Empathy',
    tagline: 'You pick up on what the buyer really cares about',
    fix: 'Repeat their concern in your own words before you pitch.',
    win: 'Buyers open up when they feel understood first.',
  },
  confidence: {
    name: 'Confidence',
    tagline: 'You sound sure of yourself without being pushy',
    fix: 'Lead with one clear value statement, then pause.',
    win: 'Calm confidence earns trust faster than a hard sell.',
  },
  objection_handling: {
    name: 'Objection handling',
    tagline: 'You stay cool when they push back',
    fix: 'Acknowledge the concern, ask one question, then answer with proof.',
    win: 'Handled objections often mean they are still interested.',
  },
  clarity: {
    name: 'Clarity',
    tagline: 'You explain things in simple, direct language',
    fix: 'Keep answers to two short sentences. Check they understood.',
    win: 'Clear reps close faster because buyers never feel lost.',
  },
  pacing: {
    name: 'Pacing',
    tagline: 'You move the call at the right speed',
    fix: 'Slow down on pricing and key points. Speed up on small talk.',
    win: 'Good pacing makes you sound experienced and in control.',
  },
  active_listening: {
    name: 'Listening',
    tagline: 'You hear them instead of waiting for your turn to talk',
    fix: 'Summarize what they said before you respond.',
    win: 'Great listeners uncover budget, timing, and real objections.',
  },
  closing: {
    name: 'Closing',
    tagline: 'You land a clear next step before hanging up',
    fix: 'Ask for a specific follow up date or time.',
    win: 'Deals move when the next step is on the calendar.',
  },
  rapport: {
    name: 'Rapport',
    tagline: 'You build a genuine connection early on the call',
    fix: 'Start with one real human moment before business talk.',
    win: 'People buy from reps they like and trust.',
  },
  tonality: {
    name: 'Tone of voice',
    tagline: 'How warm and professional you sound',
    fix: 'Smile while you talk. Soften your tone at the end of sentences.',
    win: 'A friendly tone gets more callbacks and return calls.',
  },
  talk_listen_ratio: {
    name: 'Talk vs listen',
    tagline: 'Balance between talking and letting them speak',
    fix: 'Ask one more question before your next long explanation.',
    win: 'The rep who listens more often learns the real budget first.',
  },
};

const VOICE_META: Record<string, SkillMeta> = {
  vocal_confidence: {
    name: 'Voice confidence',
    tagline: 'You sound steady and believable',
    fix: 'Stand up on calls and speak from your chest.',
    win: 'A grounded voice builds trust before the pitch lands.',
  },
  energy_enthusiasm: {
    name: 'Energy',
    tagline: 'You bring life to the conversation',
    fix: 'Add a little more energy on your opening line only.',
    win: 'Energy shows you care about helping them.',
  },
  speaking_pace: {
    name: 'Speaking pace',
    tagline: 'How fast or slow you talk',
    fix: 'Aim for a steady pace. Slow down when sharing numbers.',
    win: 'Controlled pace makes you easier to follow.',
  },
  filler_words: {
    name: 'Filler words',
    tagline: 'How often you say um, uh, or like',
    fix: 'Replace fillers with a brief pause. Silence is fine.',
    win: 'Fewer fillers make you sound more polished.',
  },
  pause_quality: {
    name: 'Pauses',
    tagline: 'Using silence at the right moments',
    fix: 'Pause for two beats after your price or main point.',
    win: 'Good pauses give buyers room to say yes.',
  },
  overall_vocal: {
    name: 'Overall delivery',
    tagline: 'Your full voice presence on the call',
    fix: 'Record one practice call and listen back once.',
    win: 'Strong delivery supports everything you say.',
  },
};

const DIM_META: Record<string, SkillMeta> = {
  tonality: SKILL_META.tonality,
  pacing: SKILL_META.pacing,
  objection_handling: SKILL_META.objection_handling,
  talk_listen_ratio: SKILL_META.talk_listen_ratio,
};

export const RADAR_SKILL_KEYS = [
  'empathy',
  'confidence',
  'objection_handling',
  'clarity',
  'pacing',
  'active_listening',
  'closing',
  'rapport',
] as const;

export type RadarSkillKey = (typeof RADAR_SKILL_KEYS)[number];

/** Short labels that fit on the radar chart without crowding. */
export function radarShortLabel(key: string): string {
  const k = normalizeSkillKey(key);
  const short: Record<string, string> = {
    empathy: 'Empathy',
    confidence: 'Confidence',
    objection_handling: 'Objections',
    clarity: 'Clarity',
    pacing: 'Pacing',
    active_listening: 'Listening',
    closing: 'Closing',
    rapport: 'Rapport',
  };
  return short[k] ?? plainSkillLabel(key);
}

export function normalizeSkillKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '_');
}

export function plainSkillLabel(key: string): string {
  return humanizeDisplayText(skillMeta(key).name);
}

export function skillMeta(key: string): SkillMeta {
  const k = normalizeSkillKey(key);
  return (
    SKILL_META[k] ??
    VOICE_META[k] ??
    DIM_META[k] ?? {
      name: humanizeDisplayText(
        k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      ),
      tagline: 'Practice this skill to see your score grow.',
      fix: 'Run one focused practice session on this today.',
      win: 'Small improvements here add up to more closed deals.',
    }
  );
}

/** @deprecated Use plainSkillLabel , kept for callers still importing formatSkillLabel */
export function formatSkillLabel(key: string): string {
  return plainSkillLabel(key);
}

export function radarAxisLabel(key: string): string {
  return radarShortLabel(key);
}

export function scoreVibe(score: number): { label: string; className: string; badgeClass: string } {
  if (score >= 75) {
    return {
      label: humanizeDisplayText('Strong'),
      className: 'text-emerald-400/90',
      badgeClass: 'bg-emerald-500/10 text-emerald-300/95',
    };
  }
  if (score >= 65) {
    return {
      label: humanizeDisplayText('Good'),
      className: 'text-[color:var(--blue)]',
      badgeClass: 'bg-[color:var(--blue)]/10 text-[color:var(--blue)]',
    };
  }
  if (score >= 50) {
    return {
      label: humanizeDisplayText('Building'),
      className: 'text-amber-400/90',
      badgeClass: 'bg-amber-500/10 text-amber-300/90',
    };
  }
  return {
    label: humanizeDisplayText('Room to grow'),
    className: 'text-[color:var(--t2)]',
    badgeClass: 'bg-white/[0.06] text-[color:var(--t2)]',
  };
}

export function scoreVibePlain(score: number): string {
  if (score >= 75) return humanizeDisplayText('You are doing well here. Keep it up.');
  if (score >= 65) return humanizeDisplayText('Solid foundation. A few more reps will sharpen it.');
  if (score >= 50) return humanizeDisplayText('You are building. Focused practice will help.');
  return humanizeDisplayText('A great place to focus your next practice session.');
}

export function deltaQuip(delta: number): string {
  if (delta >= 10) return humanizeDisplayText('Big improvement');
  if (delta > 0) return humanizeDisplayText('Trending up');
  if (delta === 0) return humanizeDisplayText('Holding steady');
  return humanizeDisplayText('Needs attention');
}

export function formatDisplayRange(text: string): string {
  return text.replace(/\s*[\u2013\u2014-]\s*/g, ' to ').trim();
}

export function weeklyScoreInsight(
  thisWeek: number,
  lastWeek: number,
  delta: number,
): { headline: string; detail: string } {
  const rounded = Math.round(thisWeek);
  const last = Math.round(lastWeek);
  const d = Math.round(delta);
  if (d >= 10) {
    return {
      headline: humanizeDisplayText(`Your scores jumped ${d} points this week.`),
      detail: humanizeDisplayText(
        `You averaged ${rounded} out of 100 on calls this week, up from ${last} last week. That is real progress. Keep the momentum.`,
      ),
    };
  }
  if (d > 0) {
    return {
      headline: humanizeDisplayText(`Your scores are up ${d} points this week.`),
      detail: humanizeDisplayText(
        `You averaged ${rounded} this week compared to ${last} last week. Small gains add up fast.`,
      ),
    };
  }
  if (d < 0) {
    return {
      headline: humanizeDisplayText(`Your scores dipped ${Math.abs(d)} points this week.`),
      detail: humanizeDisplayText(
        `You averaged ${rounded} this week vs ${last} last week. One or two focused practice calls can turn this around.`,
      ),
    };
  }
  return {
    headline: humanizeDisplayText(`You held steady at ${rounded} this week.`),
    detail: humanizeDisplayText(
      `Same average as last week (${last}). Consistency is good. Now push for a small bump.`,
    ),
  };
}

export function weeklyStreakInsight(streakDays: number, practiceDayCount: number): string {
  if (streakDays >= 3) {
    return humanizeDisplayText(
      `${streakDays} days in a row. Great habit. Reps who practice daily improve faster.`,
    );
  }
  if (streakDays === 1) {
    return humanizeDisplayText(
      practiceDayCount > 1
        ? `You practiced on ${practiceDayCount} days this week. Try linking sessions back-to-back to build a streak.`
        : 'You practiced today. Come back tomorrow to start a streak.',
    );
  }
  if (practiceDayCount > 0) {
    return humanizeDisplayText(
      `You showed up on ${practiceDayCount} day${practiceDayCount === 1 ? '' : 's'} this week. Aim for a little practice most days.`,
    );
  }
  return humanizeDisplayText('Practice a few minutes each day to build a streak and see scores climb.');
}

export function plainTimePatternNote(tp: {
  best_day: string;
  best_hour_range: string;
  avg_score_morning: number;
  avg_score_afternoon: number;
  avg_score_evening: number;
  pattern_note: string;
}): string {
  const buckets = [
    { label: 'morning', score: tp.avg_score_morning },
    { label: 'afternoon', score: tp.avg_score_afternoon },
    { label: 'evening', score: tp.avg_score_evening },
  ].filter((b) => b.score > 0);
  const best = buckets.sort((a, b) => b.score - a.score)[0];
  if (best) {
    return humanizeDisplayText(
      `You score highest in the ${best.label} (around ${Math.round(best.score)} on average). Your best slot is ${tp.best_day} around ${formatDisplayRange(tp.best_hour_range)}. Block that time if you can.`,
    );
  }
  return humanizeDisplayText(
    tp.pattern_note || 'Complete a few more calls and we will find your best time to practice.',
  );
}

export function skillTrendPlain(trend: {
  skill_name: string;
  delta: number;
  this_week_avg: number;
  trend: 'improving' | 'declining' | 'stable';
}): string {
  const name = plainSkillLabel(trend.skill_name);
  const d = Math.round(trend.delta);
  const avg = Math.round(trend.this_week_avg);
  if (trend.trend === 'improving') {
    return humanizeDisplayText(
      `${name} improved ${d} points this week. You are now averaging ${avg}. ${skillMeta(trend.skill_name).win}`,
    );
  }
  if (trend.trend === 'declining') {
    return humanizeDisplayText(
      `${name} dropped ${Math.abs(d)} points this week. Focus here: ${skillMeta(trend.skill_name).fix}`,
    );
  }
  return humanizeDisplayText(`${name} held steady at ${avg} this week.`);
}
