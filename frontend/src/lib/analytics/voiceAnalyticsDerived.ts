import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AnalyticsTone } from '@/components/analytics/analyticsUi';

export type VoiceSummary = {
  practiceSessions: number;
  completedSessions: number;
  inProgressSessions: number;
  abandonedSessions: number;
  droppedSessions: number;
  droppedRatePct: number | null;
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
  abandonedSessions: number;
  droppedSessions: number;
  droppedRatePct: number | null;
  completionPct: number | null;
  voiceSessions: number;
  textSessions: number;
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
    inProgressSessions: data.in_progress_sessions ?? 0,
    abandonedSessions: data.abandoned_sessions,
    droppedSessions: data.dropped_sessions ?? 0,
    droppedRatePct: data.dropped_rate_pct ?? null,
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
      const completionPct =
        r.session_count > 0 ? Math.round((r.completed_sessions / r.session_count) * 100) : null;
      return {
        userId: r.user_id,
        name: r.full_name?.trim() || 'Rep',
        sessionCount: r.session_count,
        completedSessions: r.completed_sessions,
        abandonedSessions: r.abandoned_sessions ?? 0,
        droppedSessions: r.dropped_sessions ?? 0,
        droppedRatePct: r.dropped_rate_pct ?? null,
        completionPct,
        voiceSessions: r.voice_sessions ?? 0,
        textSessions: r.text_sessions ?? 0,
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
    in_progress_sessions: rep.in_progress_sessions ?? 0,
    abandoned_sessions: rep.abandoned_sessions,
    dropped_sessions: rep.dropped_sessions ?? 0,
    dropped_rate_pct: rep.dropped_rate_pct ?? null,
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
    score_trend_over_time: rep.volume_over_time ?? [],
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

export type VoiceScenarioRollup = {
  scenarioId: string;
  scenarioTitle: string;
  assignees: number;
  sessions: number;
  completed: number;
  abandoned: number;
  completionPct: number | null;
  abandonPct: number | null;
  avgScore: number | null;
  notStarted: number;
};

/** Aggregate assigned-scenario rows by scenario for coach prioritization. */
export function buildScenarioRollups(
  rows: VoiceAssignedScenarioRow[],
): VoiceScenarioRollup[] {
  const byId = new Map<string, VoiceAssignedScenarioRow[]>();
  for (const r of rows) {
    const list = byId.get(r.scenarioId) ?? [];
    list.push(r);
    byId.set(r.scenarioId, list);
  }

  return [...byId.entries()]
    .map(([scenarioId, list]) => {
      const sessions = list.reduce((s, r) => s + r.sessionCount, 0);
      const completed = list.reduce((s, r) => s + r.completedSessions, 0);
      const abandoned = list.reduce((s, r) => s + r.abandonedSessions, 0);
      const scored = list.filter((r) => r.avgScore != null);
      const avgScore =
        scored.length > 0
          ? Math.round(
              scored.reduce((s, r) => s + (r.avgScore as number), 0) / scored.length,
            )
          : null;
      return {
        scenarioId,
        scenarioTitle: list[0]?.scenarioTitle ?? 'Scenario',
        assignees: list.length,
        sessions,
        completed,
        abandoned,
        completionPct: sessions > 0 ? Math.round((completed / sessions) * 100) : null,
        abandonPct: sessions > 0 ? Math.round((abandoned / sessions) * 100) : null,
        avgScore,
        notStarted: list.filter((r) => r.status === 'not_started').length,
      };
    })
    .sort((a, b) => {
      const aRisk = (a.abandonPct ?? 0) + (a.notStarted > 0 ? 10 : 0) - (a.avgScore ?? 50) / 10;
      const bRisk = (b.abandonPct ?? 0) + (b.notStarted > 0 ? 10 : 0) - (b.avgScore ?? 50) / 10;
      return bRisk - aRisk;
    });
}

export function formatPracticeDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export type VoiceTrajectory = 'improving' | 'declining' | 'flat' | 'unknown';

export type VoiceRepPerformance = VoiceRepRow & {
  trajectory: VoiceTrajectory;
  scoreDelta: number | null;
  activeDays: number;
  idleDays: number | null;
  consistencyPct: number | null;
  voiceSharePct: number | null;
  abandonPct: number | null;
};

export type VoiceSkillHeatmap = {
  skills: string[];
  rows: {
    userId: string;
    name: string;
    avgScore: number | null;
    cells: { skill: string; score: number | null; samples: number }[];
  }[];
};

export type VoiceAssignmentCompliance = {
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  completedPct: number | null;
  lagging: VoiceAssignedScenarioRow[];
};

export type VoiceHubGap = {
  id:
    | 'needs_coaching'
    | 'declining'
    | 'stale'
    | 'abandon'
    | 'text_heavy'
    | 'weak_skill'
    | 'not_started'
    | 'unscored';
  title: string;
  detail: string;
  count: number;
  severity: 'critical' | 'watch' | 'info';
  userIds: string[];
};

function daysBetween(isoA: string, isoB: string): number {
  const a = new Date(`${isoA}T12:00:00`);
  const b = new Date(`${isoB}T12:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86_400_000));
}

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function trajectoryFromVolume(
  volume: { date: string; sessions: number; avg_score: number | null }[],
): { trajectory: VoiceTrajectory; scoreDelta: number | null } {
  const scored = volume.filter((p) => p.avg_score != null && p.sessions > 0);
  if (scored.length < 2) return { trajectory: 'unknown', scoreDelta: null };

  const mid = Math.floor(scored.length / 2);
  const earlier = scored.slice(0, Math.max(1, mid));
  const recent = scored.slice(Math.max(1, mid));
  const avg = (pts: typeof scored) =>
    pts.reduce((s, p) => s + (p.avg_score as number), 0) / pts.length;
  const delta = Math.round(avg(recent) - avg(earlier));
  if (delta >= 4) return { trajectory: 'improving', scoreDelta: delta };
  if (delta <= -4) return { trajectory: 'declining', scoreDelta: delta };
  return { trajectory: 'flat', scoreDelta: delta };
}

/** Per-rep Training Hub performance: trajectory, idle, mix, abandon. */
export function buildRepPerformance(data: VoiceLiveAnalyticsPayload): VoiceRepPerformance[] {
  const rangeDays = Math.max(1, data.range_days || 14);
  const today = todayIso();
  const base = buildRepRows(data);
  const byId = new Map(data.per_rep.map((r) => [r.user_id, r]));

  return base.map((row) => {
    const raw = byId.get(row.userId);
    const volume = raw?.volume_over_time ?? [];
    const { trajectory, scoreDelta } = trajectoryFromVolume(volume);
    const activeDays = volume.filter((p) => p.sessions > 0).length;
    const lastActive = [...volume].reverse().find((p) => p.sessions > 0)?.date ?? null;
    const idleDays = lastActive != null ? daysBetween(lastActive, today) : null;
    const mixTotal = row.voiceSessions + row.textSessions;
    const voiceSharePct =
      mixTotal > 0 ? Math.round((row.voiceSessions / mixTotal) * 100) : null;
    const abandonBase = row.abandonedSessions + row.droppedSessions;
    const abandonPct =
      row.sessionCount > 0 ? Math.round((abandonBase / row.sessionCount) * 100) : null;

    return {
      ...row,
      trajectory,
      scoreDelta,
      activeDays,
      idleDays,
      consistencyPct: Math.round((activeDays / rangeDays) * 100),
      voiceSharePct,
      abandonPct,
    };
  });
}

/** Rep × skill matrix from graded sessions. */
export function buildSkillHeatmap(data: VoiceLiveAnalyticsPayload): VoiceSkillHeatmap {
  const skillSet = new Set<string>();
  for (const g of data.skill_gaps ?? []) skillSet.add(g.label);
  for (const rep of data.per_rep) {
    for (const g of rep.skill_gaps ?? []) skillSet.add(g.label);
  }
  const skills = [...skillSet].sort((a, b) => a.localeCompare(b));

  const rows = data.per_rep
    .map((rep) => {
      const bySkill = new Map(
        (rep.skill_gaps ?? []).map((g) => [
          g.label,
          { score: g.avg_score, samples: g.sample_count },
        ]),
      );
      return {
        userId: rep.user_id,
        name: rep.full_name?.trim() || 'Rep',
        avgScore: rep.avg_score,
        cells: skills.map((skill) => {
          const hit = bySkill.get(skill);
          return {
            skill,
            score: hit?.score ?? null,
            samples: hit?.samples ?? 0,
          };
        }),
      };
    })
    .filter((r) => r.cells.some((c) => c.score != null) || r.avgScore != null)
    .sort((a, b) => (a.avgScore ?? 101) - (b.avgScore ?? 101));

  return { skills, rows };
}

/** Assignment completion vs lagging open work. */
export function buildAssignmentCompliance(
  data: VoiceLiveAnalyticsPayload,
): VoiceAssignmentCompliance {
  const rows = buildAssignedScenarioRows(data);
  const completed = rows.filter((r) => r.status === 'completed').length;
  const inProgress = rows.filter((r) => r.status === 'in_progress').length;
  const notStarted = rows.filter((r) => r.status === 'not_started').length;
  const total = rows.length;
  const lagging = rows
    .filter((r) => r.status !== 'completed')
    .sort((a, b) => {
      const rank = (s: VoiceAssignedScenarioRow['status']) =>
        s === 'not_started' ? 0 : s === 'in_progress' ? 1 : 2;
      return rank(a.status) - rank(b.status) || a.name.localeCompare(b.name);
    });

  return {
    total,
    completed,
    inProgress,
    notStarted,
    completedPct: total > 0 ? Math.round((completed / total) * 100) : null,
    lagging,
  };
}

/** Admin-facing Training Hub gaps — who needs attention and why. */
export function buildHubGaps(
  data: VoiceLiveAnalyticsPayload,
  performance?: VoiceRepPerformance[],
): VoiceHubGap[] {
  const perf = performance ?? buildRepPerformance(data);
  const assignments = buildAssignedScenarioRows(data);
  const gaps: VoiceHubGap[] = [];

  const push = (
    id: VoiceHubGap['id'],
    title: string,
    detail: string,
    severity: VoiceHubGap['severity'],
    userIds: string[],
  ) => {
    if (userIds.length === 0) return;
    gaps.push({
      id,
      title,
      detail,
      count: userIds.length,
      severity,
      userIds: [...new Set(userIds)],
    });
  };

  push(
    'needs_coaching',
    'Below coaching threshold',
    'Avg score under 60 — schedule 1:1s and assign spoken drills.',
    'critical',
    perf.filter((r) => r.status === 'needs_coaching').map((r) => r.userId),
  );

  push(
    'declining',
    'Scores trending down',
    'Recent practice scores are lower than earlier in the period.',
    'critical',
    perf.filter((r) => r.trajectory === 'declining').map((r) => r.userId),
  );

  push(
    'stale',
    'Idle in Training Hub',
    'No practice in 5+ days — re-engage before skills decay.',
    'watch',
    perf.filter((r) => (r.idleDays ?? 0) >= 5).map((r) => r.userId),
  );

  push(
    'abandon',
    'High abandon / drop',
    '≥30% of sessions abandoned or dropped — shorten scenarios or coach finish habits.',
    'watch',
    perf.filter((r) => (r.abandonPct ?? 0) >= 30 && r.sessionCount >= 2).map((r) => r.userId),
  );

  push(
    'text_heavy',
    'Text-heavy practice',
    'Under 30% voice share — delivery skills (tonality, pacing) stay under-trained.',
    'watch',
    perf
      .filter((r) => (r.voiceSharePct ?? 100) < 30 && r.sessionCount >= 3)
      .map((r) => r.userId),
  );

  push(
    'weak_skill',
    'Weak skill dimension',
    'At least one graded skill under 60 — use the skill matrix to target drills.',
    'watch',
    perf.filter((r) => r.status === 'weak_skill' || (r.weakestScore != null && r.weakestScore < 60)).map((r) => r.userId),
  );

  push(
    'unscored',
    'Practice without scores',
    'Sessions started but nothing graded — coaching queue stays empty.',
    'info',
    perf.filter((r) => r.sessionCount > 0 && r.avgScore == null).map((r) => r.userId),
  );

  const notStartedIds = assignments
    .filter((r) => r.status === 'not_started')
    .map((r) => r.userId);
  push(
    'not_started',
    'Assignments not started',
    'Assigned Training Hub scenarios with zero sessions — nudge or reassign.',
    'watch',
    notStartedIds,
  );

  const rank = (s: VoiceHubGap['severity']) =>
    s === 'critical' ? 0 : s === 'watch' ? 1 : 2;
  return gaps.sort((a, b) => rank(a.severity) - rank(b.severity) || b.count - a.count);
}

/** Colors for multi-rep comparison series (stable by selection index). */
export const VOICE_COMPARE_COLORS = [
  '#0ea5e9',
  '#f97316',
  '#22c55e',
  '#a855f7',
  '#eab308',
  '#ec4899',
  '#14b8a6',
  '#6366f1',
] as const;

export function voiceCompareColor(index: number): string {
  return VOICE_COMPARE_COLORS[index % VOICE_COMPARE_COLORS.length]!;
}

function emptyVoicePayload(rangeDays: number): VoiceLiveAnalyticsPayload {
  return {
    practice_sessions: 0,
    completed_sessions: 0,
    in_progress_sessions: 0,
    abandoned_sessions: 0,
    dropped_sessions: 0,
    dropped_rate_pct: null,
    voice_sessions: 0,
    text_sessions: 0,
    scored_sessions: 0,
    avg_session_score: null,
    avg_duration_seconds: null,
    needs_coaching_reps: 0,
    weakest_skill: null,
    weakest_skill_score: null,
    score_bands: [],
    skill_gaps: [],
    focus_themes: [],
    volume_over_time: [],
    score_trend_over_time: [],
    per_rep: [],
    assigned_scenarios: [],
    range_days: rangeDays,
  };
}

function mergeVolumeByDate(
  seriesList: { date: string; sessions: number; avg_score: number | null }[][],
): { date: string; sessions: number; avg_score: number | null }[] {
  const byDate = new Map<string, { sessions: number; scoreSum: number; scoreN: number }>();
  for (const series of seriesList) {
    for (const point of series) {
      const cur = byDate.get(point.date) ?? { sessions: 0, scoreSum: 0, scoreN: 0 };
      cur.sessions += point.sessions;
      if (point.avg_score != null) {
        cur.scoreSum += point.avg_score;
        cur.scoreN += 1;
      }
      byDate.set(point.date, cur);
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      sessions: v.sessions,
      avg_score: v.scoreN > 0 ? Math.round(v.scoreSum / v.scoreN) : null,
    }));
}

function mergeBands(
  lists: { label: string; count: number }[][],
): { label: string; count: number }[] {
  const byLabel = new Map<string, number>();
  for (const list of lists) {
    for (const b of list) {
      byLabel.set(b.label, (byLabel.get(b.label) ?? 0) + b.count);
    }
  }
  return [...byLabel.entries()].map(([label, count]) => ({ label, count }));
}

function mergeSkills(
  lists: { label: string; avg_score: number | null; sample_count: number }[][],
): { label: string; avg_score: number | null; sample_count: number }[] {
  const byLabel = new Map<string, { scoreSum: number; sample: number; n: number }>();
  for (const list of lists) {
    for (const s of list) {
      if (s.avg_score == null) continue;
      const cur = byLabel.get(s.label) ?? { scoreSum: 0, sample: 0, n: 0 };
      cur.scoreSum += s.avg_score * Math.max(1, s.sample_count);
      cur.sample += s.sample_count;
      cur.n += 1;
      byLabel.set(s.label, cur);
    }
  }
  return [...byLabel.entries()].map(([label, v]) => ({
    label,
    avg_score: v.sample > 0 ? Math.round(v.scoreSum / v.sample) : null,
    sample_count: v.sample,
  }));
}

function mergeThemes(lists: { label: string; count: number }[][]): { label: string; count: number }[] {
  const byLabel = new Map<string, number>();
  for (const list of lists) {
    for (const t of list) {
      byLabel.set(t.label, (byLabel.get(t.label) ?? 0) + t.count);
    }
  }
  return [...byLabel.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Restrict org voice-live payload to selected reps (or a single admin user).
 * Aggregates sessions, bands, skills, themes, and volume from per_rep rows.
 */
export function filterVoiceDataToReps(
  data: VoiceLiveAnalyticsPayload,
  userIds: string[],
): VoiceLiveAnalyticsPayload {
  if (userIds.length === 0) {
    return emptyVoicePayload(data.range_days ?? 0);
  }
  const idSet = new Set(userIds);
  const perRep = data.per_rep.filter((r) => idSet.has(r.user_id));
  if (perRep.length === 0) {
    return {
      ...emptyVoicePayload(data.range_days ?? 0),
      assigned_scenarios: (data.assigned_scenarios ?? []).filter((r) => idSet.has(r.user_id)),
    };
  }

  const practice = perRep.reduce((n, r) => n + r.session_count, 0);
  const completed = perRep.reduce((n, r) => n + r.completed_sessions, 0);
  const inProgress = perRep.reduce((n, r) => n + (r.in_progress_sessions ?? 0), 0);
  const abandoned = perRep.reduce((n, r) => n + r.abandoned_sessions, 0);
  const dropped = perRep.reduce((n, r) => n + (r.dropped_sessions ?? 0), 0);
  const scored = perRep.reduce((n, r) => n + r.scored_sessions, 0);
  const voice = perRep.reduce((n, r) => n + r.voice_sessions, 0);
  const text = perRep.reduce((n, r) => n + r.text_sessions, 0);
  const scoredReps = perRep.filter((r) => r.avg_score != null);
  const avgScore =
    scoredReps.length > 0
      ? Math.round(
          scoredReps.reduce((s, r) => s + (r.avg_score as number), 0) / scoredReps.length,
        )
      : null;
  const needsCoaching = perRep.filter((r) => r.avg_score != null && r.avg_score < 60).length;
  const weakest = [...perRep]
    .filter((r) => r.weakest_score != null)
    .sort((a, b) => (a.weakest_score as number) - (b.weakest_score as number))[0];
  const volume = mergeVolumeByDate(perRep.map((r) => r.volume_over_time ?? []));
  const bands = mergeBands(perRep.map((r) => r.score_bands ?? []));
  const skills = mergeSkills(perRep.map((r) => r.skill_gaps ?? []));
  const themes = mergeThemes(perRep.map((r) => r.focus_themes ?? []));
  const dropDenom = practice;
  const droppedRatePct =
    dropDenom > 0 ? Math.round((dropped / dropDenom) * 100) : null;

  return {
    practice_sessions: practice,
    completed_sessions: completed,
    in_progress_sessions: inProgress,
    abandoned_sessions: abandoned,
    dropped_sessions: dropped,
    dropped_rate_pct: droppedRatePct,
    voice_sessions: voice,
    text_sessions: text,
    scored_sessions: scored,
    avg_session_score: avgScore,
    avg_duration_seconds: data.avg_duration_seconds,
    needs_coaching_reps: needsCoaching,
    weakest_skill: weakest?.weakest_skill ?? null,
    weakest_skill_score: weakest?.weakest_score ?? null,
    score_bands: bands,
    skill_gaps: skills,
    focus_themes: themes,
    volume_over_time: volume,
    score_trend_over_time: volume,
    per_rep: perRep,
    assigned_scenarios: (data.assigned_scenarios ?? []).filter((r) => idSet.has(r.user_id)),
    coaching_command: data.coaching_command,
    recent_conversations: data.recent_conversations,
    range_days: data.range_days,
    summary: {
      practice_sessions: practice,
      completed_sessions: completed,
      in_progress_sessions: inProgress,
      abandoned_sessions: abandoned,
      dropped_sessions: dropped,
      dropped_rate_pct: droppedRatePct,
      scored_sessions: scored,
      voice_sessions: voice,
      text_sessions: text,
      completion_pct: practice > 0 ? Math.round((completed / practice) * 100) : null,
      scored_pct: practice > 0 ? Math.round((scored / practice) * 100) : null,
      avg_score: avgScore,
      avg_duration_seconds: data.avg_duration_seconds,
      needs_coaching_reps: needsCoaching,
      weakest_skill: weakest?.weakest_skill ?? null,
      weakest_skill_score: weakest?.weakest_score ?? null,
      active_reps: perRep.length,
    },
    section_insight: data.section_insight,
  };
}

export type VoiceCompareSeriesMeta = {
  userId: string;
  name: string;
  color: string;
  key: string;
};

export type VoiceCompareTrendRow = {
  date: string;
  label: string;
  [key: string]: string | number | null;
};

/** One row per day with session counts keyed by rep (`s_<userId>`). */
export function buildMultiRepSessionTrend(
  data: VoiceLiveAnalyticsPayload,
  userIds: string[],
): { rows: VoiceCompareTrendRow[]; series: VoiceCompareSeriesMeta[] } {
  const series: VoiceCompareSeriesMeta[] = [];
  const dates = new Set<string>();
  for (const id of userIds) {
    const rep = findRepPayload(data, id);
    if (!rep) continue;
    const idx = series.length;
    series.push({
      userId: id,
      name: rep.full_name?.trim() || 'Rep',
      color: voiceCompareColor(idx),
      key: `s_${id}`,
    });
    for (const p of rep.volume_over_time ?? []) dates.add(p.date);
  }
  const sorted = [...dates].sort();
  const rows: VoiceCompareTrendRow[] = sorted.map((date) => {
    const row: VoiceCompareTrendRow = { date, label: date.slice(5) };
    for (const s of series) {
      const rep = findRepPayload(data, s.userId);
      const point = (rep?.volume_over_time ?? []).find((p) => p.date === date);
      row[s.key] = point?.sessions ?? 0;
    }
    return row;
  });
  return { rows, series };
}

/** One row per day with avg scores keyed by rep (`sc_<userId>`). */
export function buildMultiRepScoreTrend(
  data: VoiceLiveAnalyticsPayload,
  userIds: string[],
): { rows: VoiceCompareTrendRow[]; series: VoiceCompareSeriesMeta[] } {
  const series: VoiceCompareSeriesMeta[] = [];
  const dates = new Set<string>();
  for (const id of userIds) {
    const rep = findRepPayload(data, id);
    if (!rep) continue;
    const idx = series.length;
    series.push({
      userId: id,
      name: rep.full_name?.trim() || 'Rep',
      color: voiceCompareColor(idx),
      key: `sc_${id}`,
    });
    for (const p of rep.volume_over_time ?? []) {
      if (p.avg_score != null) dates.add(p.date);
    }
  }
  const sorted = [...dates].sort();
  const rows: VoiceCompareTrendRow[] = sorted.map((date) => {
    const row: VoiceCompareTrendRow = { date, label: date.slice(5) };
    for (const s of series) {
      const rep = findRepPayload(data, s.userId);
      const point = (rep?.volume_over_time ?? []).find((p) => p.date === date);
      row[s.key] = point?.avg_score ?? null;
    }
    return row;
  });
  return { rows, series };
}

export type VoiceCompareBarRow = {
  userId: string;
  name: string;
  shortName: string;
  sessions: number;
  avgScore: number | null;
  completionPct: number | null;
  color: string;
};

export function buildRepCompareBars(
  data: VoiceLiveAnalyticsPayload,
  userIds: string[],
): VoiceCompareBarRow[] {
  return userIds
    .map((id, i) => {
      const rep = findRepPayload(data, id);
      if (!rep) return null;
      const name = rep.full_name?.trim() || 'Rep';
      return {
        userId: id,
        name,
        shortName: truncateLabel(name, 14),
        sessions: rep.session_count,
        avgScore: rep.avg_score,
        completionPct:
          rep.session_count > 0
            ? Math.round((rep.completed_sessions / rep.session_count) * 100)
            : null,
        color: voiceCompareColor(i),
      };
    })
    .filter((r): r is VoiceCompareBarRow => r != null);
}

export type VoiceModePieSlice = {
  key: string;
  name: string;
  value: number;
  fill: string;
};

/** Voice vs text session mix for scoped data. */
export function buildModePie(data: VoiceLiveAnalyticsPayload): VoiceModePieSlice[] {
  const slices: VoiceModePieSlice[] = [];
  if (data.voice_sessions > 0) {
    slices.push({
      key: 'voice',
      name: 'Voice',
      value: data.voice_sessions,
      fill: '#0ea5e9',
    });
  }
  if (data.text_sessions > 0) {
    slices.push({
      key: 'text',
      name: 'Text',
      value: data.text_sessions,
      fill: '#a855f7',
    });
  }
  return slices;
}

/** Score-band pie for scoped data. */
export function buildBandPie(data: VoiceLiveAnalyticsPayload): VoiceModePieSlice[] {
  return buildScoreBands(data)
    .filter((b) => b.count > 0)
    .map((b) => ({
      key: b.key,
      name: b.label,
      value: b.count,
      fill: bandFill(b.key),
    }));
}
