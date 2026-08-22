import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AnalyticsTone } from '@/components/analytics/analyticsUi';

export type VoiceSummary = {
  practiceSessions: number;
  completedSessions: number;
  abandonedSessions: number;
  scoredSessions: number;
  voiceSessions: number;
  textSessions: number;
  completionPct: number | null;
  scoredPct: number | null;
  avgScore: number | null;
  avgDurationSeconds: number | null;
  needsCoachingReps: number;
  weakestSkill: string | null;
  weakestSkillScore: number | null;
  activeReps: number;
};

export type VoiceFunnelStep = {
  key: 'started' | 'completed' | 'scored';
  label: string;
  count: number;
  reachPct: number;
  dropPct: number | null;
};

export type VoiceVolumePoint = {
  label: string;
  date: string;
  sessions: number;
  avgScore: number | null;
};

export type VoiceScoreBand = {
  key: 'needs_coaching' | 'solid' | 'strong';
  label: string;
  count: number;
  pct: number;
};

export type VoiceSkillRow = {
  label: string;
  avgScore: number;
  sampleCount: number;
  health: 'strong' | 'solid' | 'weak';
};

export type VoiceThemeRow = {
  label: string;
  count: number;
};

export type VoiceRepRow = {
  userId: string;
  name: string;
  sessionCount: number;
  completedSessions: number;
  avgScore: number | null;
  weakestSkill: string | null;
  weakestScore: number | null;
  status: 'needs_coaching' | 'weak_skill' | 'solid' | 'strong' | 'unscored';
  statusLabel: string;
  statusTone: AnalyticsTone;
};

const BAND_KEY: Record<string, VoiceScoreBand['key']> = {
  'Needs coaching': 'needs_coaching',
  Solid: 'solid',
  Strong: 'strong',
};

export function scoreHealth(score: number): VoiceSkillRow['health'] {
  if (score < 60) return 'weak';
  if (score < 80) return 'solid';
  return 'strong';
}

export function scoreTone(score: number | null): AnalyticsTone {
  if (score == null) return 'neutral';
  if (score < 60) return 'red';
  if (score < 80) return 'amber';
  return 'green';
}

export function scoreFill(score: number): string {
  if (score < 60) return 'var(--r)';
  if (score < 80) return 'var(--a)';
  return 'var(--g)';
}

export function bandFill(key: VoiceScoreBand['key']): string {
  if (key === 'needs_coaching') return 'var(--r)';
  if (key === 'solid') return 'var(--a)';
  return 'var(--g)';
}

export function formatDuration(sec: number | null): string {
  if (sec == null) return 'None';
  if (sec < 60) return `${sec}s avg`;
  return `${Math.round(sec / 60)}m avg`;
}

export function truncateLabel(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > max * 0.5) return `${cut.slice(0, lastSpace)}…`;
  return `${cut}…`;
}

export function buildVoiceSummary(data: VoiceLiveAnalyticsPayload): VoiceSummary {
  const completionPct =
    data.practice_sessions > 0
      ? Math.round((data.completed_sessions / data.practice_sessions) * 100)
      : null;
  const scoredPct =
    data.practice_sessions > 0
      ? Math.round((data.scored_sessions / data.practice_sessions) * 100)
      : null;

  return {
    practiceSessions: data.practice_sessions,
    completedSessions: data.completed_sessions,
    abandonedSessions: data.abandoned_sessions,
    scoredSessions: data.scored_sessions,
    voiceSessions: data.voice_sessions,
    textSessions: data.text_sessions,
    completionPct,
    scoredPct,
    avgScore: data.avg_session_score,
    avgDurationSeconds: data.avg_duration_seconds,
    needsCoachingReps: data.needs_coaching_reps ?? 0,
    weakestSkill: data.weakest_skill,
    weakestSkillScore: data.weakest_skill_score,
    activeReps: data.per_rep.length,
  };
}

export function buildSessionFunnel(data: VoiceLiveAnalyticsPayload): VoiceFunnelStep[] {
  const started = data.practice_sessions;
  const steps: Omit<VoiceFunnelStep, 'reachPct' | 'dropPct'>[] = [
    { key: 'started', label: 'Started', count: started },
    { key: 'completed', label: 'Completed', count: data.completed_sessions },
    { key: 'scored', label: 'Scored', count: data.scored_sessions },
  ];

  return steps.map((step, idx) => {
    const reachPct = started > 0 ? Math.round((step.count / started) * 100) : 0;
    let dropPct: number | null = null;
    if (idx > 0) {
      const prev = steps[idx - 1]!;
      const prevReach = started > 0 ? Math.round((prev.count / started) * 100) : 0;
      const drop = prevReach - reachPct;
      if (drop > 0) dropPct = drop;
    }
    return { ...step, reachPct, dropPct };
  });
}

export function buildVolumeSeries(data: VoiceLiveAnalyticsPayload): VoiceVolumePoint[] {
  return data.volume_over_time.map((d) => ({
    label: d.date.slice(5),
    date: d.date,
    sessions: d.sessions,
    avgScore: d.avg_score,
  }));
}

export function buildScoreBands(data: VoiceLiveAnalyticsPayload): VoiceScoreBand[] {
  const total = (data.score_bands ?? []).reduce((n, b) => n + b.count, 0);
  return (data.score_bands ?? []).map((b) => ({
    key: BAND_KEY[b.label] ?? 'solid',
    label: b.label,
    count: b.count,
    pct: total > 0 ? Math.round((b.count / total) * 100) : 0,
  }));
}

export function buildSkillRows(data: VoiceLiveAnalyticsPayload): VoiceSkillRow[] {
  return (data.skill_gaps ?? [])
    .filter((g) => g.avg_score != null)
    .map((g) => ({
      label: g.label,
      avgScore: g.avg_score as number,
      sampleCount: g.sample_count,
      health: scoreHealth(g.avg_score as number),
    }))
    .sort((a, b) => a.avgScore - b.avgScore);
}

export function buildThemeRows(data: VoiceLiveAnalyticsPayload): VoiceThemeRow[] {
  return [...(data.focus_themes ?? [])].sort((a, b) => b.count - a.count);
}

function repStatus(
  avg: number | null,
  weakest: number | null,
): Pick<VoiceRepRow, 'status' | 'statusLabel' | 'statusTone'> {
  if (avg != null && avg < 60) {
    return { status: 'needs_coaching', statusLabel: 'Needs coaching', statusTone: 'red' };
  }
  if (weakest != null && weakest < 60) {
    return { status: 'weak_skill', statusLabel: 'Weak skill', statusTone: 'amber' };
  }
  if (avg != null && avg < 80) {
    return { status: 'solid', statusLabel: 'Solid', statusTone: 'amber' };
  }
  if (avg != null) {
    return { status: 'strong', statusLabel: 'Strong', statusTone: 'green' };
  }
  return { status: 'unscored', statusLabel: 'Unscored', statusTone: 'neutral' };
}

export function buildRepRows(data: VoiceLiveAnalyticsPayload): VoiceRepRow[] {
  return data.per_rep
    .map((r) => {
      const status = repStatus(r.avg_score, r.weakest_score);
      return {
        userId: r.user_id,
        name: r.full_name?.trim() || 'Rep',
        sessionCount: r.session_count,
        completedSessions: r.completed_sessions,
        avgScore: r.avg_score,
        weakestSkill: r.weakest_skill,
        weakestScore: r.weakest_score,
        ...status,
      };
    })
    .sort((a, b) => {
      const aScore = a.avgScore ?? 101;
      const bScore = b.avgScore ?? 101;
      if (aScore !== bScore) return aScore - bScore;
      return b.sessionCount - a.sessionCount;
    });
}

export type VoiceRepScopeId = 'all' | string;

export type VoiceScopedAnalytics = {
  scopeLabel: string;
  summary: VoiceSummary;
  funnel: VoiceFunnelStep[];
  volume: VoiceVolumePoint[];
  bands: VoiceScoreBand[];
  skills: VoiceSkillRow[];
  themes: VoiceThemeRow[];
};

export function findRepPayload(
  data: VoiceLiveAnalyticsPayload,
  repId: string,
): VoiceLiveAnalyticsPayload['per_rep'][number] | null {
  return data.per_rep.find((r) => r.user_id === repId) ?? null;
}

export function payloadFromRepForScope(
  rep: VoiceLiveAnalyticsPayload['per_rep'][number],
): VoiceLiveAnalyticsPayload {
  return {
    practice_sessions: rep.session_count,
    completed_sessions: rep.completed_sessions,
    abandoned_sessions: rep.abandoned_sessions,
    voice_sessions: rep.voice_sessions,
    text_sessions: rep.text_sessions,
    scored_sessions: rep.scored_sessions,
    avg_session_score: rep.avg_score,
    avg_duration_seconds: null,
    needs_coaching_reps: rep.avg_score != null && rep.avg_score < 60 ? 1 : 0,
    weakest_skill: rep.weakest_skill,
    weakest_skill_score: rep.weakest_score,
    score_bands: rep.score_bands ?? [],
    skill_gaps: rep.skill_gaps ?? [],
    focus_themes: rep.focus_themes ?? [],
    volume_over_time: rep.volume_over_time ?? [],
    per_rep: [],
    assigned_scenarios: [],
    range_days: 0,
  };
}

export function buildVoiceScope(
  data: VoiceLiveAnalyticsPayload,
  repId: VoiceRepScopeId,
): VoiceScopedAnalytics {
  if (repId === 'all') {
    return {
      scopeLabel: 'All reps',
      summary: buildVoiceSummary(data),
      funnel: buildSessionFunnel(data),
      volume: buildVolumeSeries(data),
      bands: buildScoreBands(data),
      skills: buildSkillRows(data),
      themes: buildThemeRows(data),
    };
  }

  const rep = findRepPayload(data, repId);
  if (!rep) {
    return buildVoiceScope(data, 'all');
  }

  const scoped = payloadFromRepForScope(rep);
  const name = rep.full_name?.trim() || 'Rep';
  return {
    scopeLabel: name,
    summary: {
      ...buildVoiceSummary(scoped),
      activeReps: 1,
      needsCoachingReps: rep.avg_score != null && rep.avg_score < 60 ? 1 : 0,
    },
    funnel: buildSessionFunnel(scoped),
    volume: buildVolumeSeries(scoped),
    bands: buildScoreBands(scoped),
    skills: buildSkillRows(scoped),
    themes: buildThemeRows(scoped),
  };
}

export function buildLowestRepChart(reps: VoiceRepRow[], limit = 8) {
  return reps
    .filter((r) => r.avgScore != null)
    .slice(0, limit)
    .map((r) => ({
      name: truncateLabel(r.name, 18),
      full: r.name,
      score: r.avgScore as number,
      userId: r.userId,
    }));
}

export type VoiceAssignedScenarioRow = {
  scenarioId: string;
  scenarioTitle: string;
  userId: string;
  name: string;
  sessionCount: number;
  completedSessions: number;
  abandonedSessions: number;
  bestScore: number | null;
  avgScore: number | null;
  lastPracticedAt: string | null;
  status: 'not_started' | 'in_progress' | 'completed';
  statusLabel: string;
  statusTone: AnalyticsTone;
};

const ASSIGNED_STATUS: Record<
  VoiceAssignedScenarioRow['status'],
  { label: string; tone: AnalyticsTone }
> = {
  not_started: { label: 'Not started', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'amber' },
  completed: { label: 'Completed', tone: 'green' },
};

export function buildAssignedScenarioRows(
  data: VoiceLiveAnalyticsPayload,
): VoiceAssignedScenarioRow[] {
  return (data.assigned_scenarios ?? []).map((row) => {
    const status = row.status ?? 'not_started';
    const meta = ASSIGNED_STATUS[status] ?? ASSIGNED_STATUS.not_started;
    return {
      scenarioId: row.scenario_id,
      scenarioTitle: row.scenario_title,
      userId: row.user_id,
      name: row.full_name?.trim() || 'Rep',
      sessionCount: row.session_count,
      completedSessions: row.completed_sessions,
      abandonedSessions: row.abandoned_sessions,
      bestScore: row.best_score,
      avgScore: row.avg_score,
      lastPracticedAt: row.last_practiced_at,
      status,
      statusLabel: meta.label,
      statusTone: meta.tone,
    };
  });
}

export function formatPracticeDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
