/**
 * Voice coaching command center — maps API coaching_command or derives a
 * frontend fallback from the existing live payload so the Coaching tab stays
 * actionable even if aggregations are missing.
 */

import type { AnalyticsTone } from '@/components/analytics/analyticsUi';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  buildRepPerformance,
  buildSkillHeatmap,
  formatPracticeDate,
  scoreTone,
  type VoiceRepPerformance,
  type VoiceTrajectory,
} from '@/lib/analytics/voiceAnalyticsDerived';

export type VoiceCoachableMoment = {
  userId: string;
  name: string;
  label: string;
  momentType: string;
  quote: string | null;
  coachingNote: string | null;
  timestampSeconds: number | null;
  sessionId: string | null;
  practicedAt: string | null;
};

export type VoiceSkillRepDetail = {
  userId: string;
  name: string;
  score: number | null;
  sampleCount: number;
  lastPracticedAt: string | null;
};

export type VoiceSkillCommand = {
  label: string;
  avgScore: number | null;
  sampleCount: number;
  sessionCount: number;
  scoredRepCount: number;
  weakRepCount: number;
  trajectory: VoiceTrajectory;
  scoreDelta: number | null;
  trendValues: Array<number | null>;
  recommendedAction: string;
  trainingCompletionPct: number | null;
  trainingCompletionLabel: string | null;
  reps: VoiceSkillRepDetail[];
  volumeKind: 'practiced_weak' | 'unpracticed' | 'healthy';
};

export type CoachingFilterId = 'below_60' | 'declining' | 'idle' | 'unscored';

export type VoiceCoachingFilterTile = {
  id: CoachingFilterId;
  label: string;
  count: number;
  hint: string;
  people: string[];
  tone: AnalyticsTone;
};

export type VoiceCoachingPriority = {
  userId: string;
  name: string;
  urgency: AnalyticsTone;
  why: string;
  suggestedAction: string;
  avgScore: number | null;
  weakestSkill: string | null;
  weakestScore: number | null;
  daysSinceLastScored: number | null;
  lastScoredLabel: string;
  filterTags: CoachingFilterId[];
  severity: number;
  moments: VoiceCoachableMoment[];
};

export type VoiceCoachingEffectiveness = {
  userId: string;
  name: string;
  skillLabel: string | null;
  beforeScore: number | null;
  afterScore: number | null;
  delta: number | null;
  touchpointLabel: string | null;
  daysSinceCoached: number | null;
  improved: boolean;
  stalled: boolean;
  detail: string;
};

export type VoiceCoachingCommandView = {
  filterTiles: VoiceCoachingFilterTile[];
  priorityQueue: VoiceCoachingPriority[];
  effectiveness: VoiceCoachingEffectiveness[];
  skillCommand: VoiceSkillCommand[];
};

function firstName(name: string | null | undefined): string {
  const n = (name || '').trim();
  if (!n) return 'Rep';
  return n.split(/\s+/)[0]!;
}

function trajStroke(t: VoiceTrajectory): string {
  if (t === 'improving') return 'var(--g)';
  if (t === 'declining') return 'var(--r)';
  return 'var(--blue)';
}

export { trajStroke, scoreTone };

function skillActionFallback(skill: VoiceSkillCommand): string {
  if (skill.sessionCount <= 0 || skill.scoredRepCount <= 0) {
    const names = skill.reps.slice(0, 3).map((r) => firstName(r.name)).join(', ') || 'your team';
    return `Assign ${skill.label} scenarios to ${names}`;
  }
  if (skill.scoredRepCount === 1 && skill.reps[0]) {
    return `Only ${firstName(skill.reps[0].name)} has practiced this skill — assign ${skill.label} drills to the rest of the team`;
  }
  if (skill.trajectory === 'improving' && skill.scoreDelta != null && skill.reps[0]) {
    const mover = [...skill.reps].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0]!;
    const before = Math.max(0, Math.round((mover.score ?? 0) - Math.abs(skill.scoreDelta)));
    return `Improving — ${firstName(mover.name)} went from ${before} to ${Math.round(mover.score ?? 0)} this period`;
  }
  if (
    skill.avgScore != null &&
    skill.avgScore < 60 &&
    skill.sessionCount >= Math.max(5, skill.scoredRepCount * 2)
  ) {
    return `Review ${skill.label} training content — reps are practicing but not improving`;
  }
  const weak = skill.reps.filter((r) => r.score != null && r.score < 60);
  if (weak.length >= 1 && weak.length <= 2 && skill.scoredRepCount >= 3) {
    const names = weak.map((r) => firstName(r.name)).join(', ');
    const rest = skill.reps.filter((r) => (r.score ?? 0) >= 60);
    const restAvg =
      rest.length > 0
        ? Math.round(rest.reduce((s, r) => s + (r.score as number), 0) / rest.length)
        : null;
    return restAvg != null
      ? `Focus coaching on ${names} — rest of team averages ${restAvg}`
      : `Focus coaching on ${names}`;
  }
  if (skill.avgScore != null && skill.avgScore < 60) {
    return `Schedule targeted ${skill.label} coaching for the weakest reps`;
  }
  return `Keep reinforcing ${skill.label} — team is holding steady`;
}

function deriveSkillCommand(data: VoiceLiveAnalyticsPayload): VoiceSkillCommand[] {
  const heatmap = buildSkillHeatmap(data);
  return heatmap.skills
    .map((label) => {
      const org = (data.skill_gaps ?? []).find((g) => g.label === label);
      const reps: VoiceSkillRepDetail[] = heatmap.rows
        .map((row) => {
          const cell = row.cells.find((c) => c.skill === label);
          if (cell?.score == null) return null;
          const raw = data.per_rep.find((r) => r.user_id === row.userId);
          const lastDay = [...(raw?.volume_over_time ?? [])]
            .reverse()
            .find((p) => p.sessions > 0 && p.avg_score != null)?.date;
          const detail: VoiceSkillRepDetail = {
            userId: row.userId,
            name: row.name,
            score: cell.score,
            sampleCount: cell.samples,
            lastPracticedAt: lastDay ? `${lastDay}T12:00:00` : null,
          };
          return detail;
        })
        .filter((r): r is VoiceSkillRepDetail => r != null)
        .sort((a, b) => (a.score ?? 101) - (b.score ?? 101));

      const sessionCount = reps.reduce((s, r) => s + r.sampleCount, 0);
      const weakRepCount = reps.filter((r) => (r.score ?? 100) < 60).length;
      const avgScore =
        org?.avg_score ??
        (reps.length
          ? Math.round(reps.reduce((s, r) => s + (r.score as number), 0) / reps.length)
          : null);

      // Without weekly skill series, approximate trajectory from overall rep volumes of weak reps.
      let trajectory: VoiceTrajectory = 'unknown';
      let scoreDelta: number | null = null;
      const trendValues: Array<number | null> = [];
      if (reps.length > 0) {
        const volumes = data.per_rep
          .filter((r) => reps.some((x) => x.userId === r.user_id))
          .flatMap((r) => r.volume_over_time ?? [])
          .filter((p) => p.avg_score != null);
        const scored = volumes.map((p) => p.avg_score as number);
        if (scored.length >= 2) {
          const mid = Math.max(1, Math.floor(scored.length / 2));
          const earlier = scored.slice(0, mid);
          const recent = scored.slice(mid);
          const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
          scoreDelta = Math.round(avg(recent) - avg(earlier));
          trajectory =
            scoreDelta >= 4 ? 'improving' : scoreDelta <= -4 ? 'declining' : 'flat';
          const step = Math.max(1, Math.floor(scored.length / 6));
          for (let i = 0; i < scored.length; i += step) trendValues.push(scored[i]!);
        }
      }

      const volumeKind: VoiceSkillCommand['volumeKind'] =
        sessionCount <= 0
          ? 'unpracticed'
          : avgScore != null && avgScore < 60
            ? 'practiced_weak'
            : 'healthy';

      const base: VoiceSkillCommand = {
        label,
        avgScore,
        sampleCount: org?.sample_count ?? sessionCount,
        sessionCount,
        scoredRepCount: reps.length,
        weakRepCount,
        trajectory,
        scoreDelta,
        trendValues,
        recommendedAction: '',
        trainingCompletionPct: null,
        trainingCompletionLabel: null,
        reps,
        volumeKind,
      };
      base.recommendedAction = skillActionFallback(base);
      return base;
    })
    .sort((a, b) => (a.avgScore ?? 101) - (b.avgScore ?? 101));
}

function deriveFromPerformance(
  data: VoiceLiveAnalyticsPayload,
  performance: VoiceRepPerformance[],
): VoiceCoachingCommandView {
  const buckets: Record<CoachingFilterId, VoiceRepPerformance[]> = {
    below_60: performance.filter((r) => r.avgScore != null && r.avgScore < 60),
    declining: performance.filter((r) => r.trajectory === 'declining'),
    idle: performance.filter((r) => (r.idleDays ?? 0) >= 5),
    unscored: performance.filter((r) => r.sessionCount > 0 && r.avgScore == null),
  };

  const filterTiles: VoiceCoachingFilterTile[] = (
    [
      ['below_60', 'Below 60', 'Reps averaging under the coaching threshold', 'red'],
      ['declining', 'Declining', 'Score trend down vs earlier in the period', 'amber'],
      ['idle', 'Idle 5d+', 'No recent scored practice', 'amber'],
      ['unscored', 'Unscored', 'Practiced without a grade', 'neutral'],
    ] as const
  ).map(([id, label, hint, tone]) => ({
    id,
    label,
    count: buckets[id].length,
    hint,
    people: buckets[id].slice(0, 4).map((r) => firstName(r.name)),
    tone,
  }));

  const priorityQueue: VoiceCoachingPriority[] = [];
  for (const rep of performance) {
      const tags: CoachingFilterId[] = [];
      const reasons: string[] = [];
      let severity = 0;
      if (rep.avgScore != null && rep.avgScore < 60) {
        tags.push('below_60');
        severity += 90;
        reasons.push(
          `Averaging ${Math.round(rep.avgScore)} — weak on ${rep.weakestSkill ?? 'overall'}`,
        );
      }
      if (rep.trajectory === 'declining' && rep.scoreDelta != null) {
        tags.push('declining');
        severity += 55;
        reasons.push(
          `${rep.weakestSkill ?? 'Score'} dropped ${Math.abs(rep.scoreDelta)} pts this period`,
        );
      }
      if ((rep.idleDays ?? 0) >= 5) {
        tags.push('idle');
        severity += 40;
        reasons.push(
          `Idle ${rep.idleDays} days${rep.weakestSkill ? ` after weak ${rep.weakestSkill}` : ''}`,
        );
      }
      if (rep.sessionCount > 0 && rep.avgScore == null) {
        tags.push('unscored');
        severity += 35;
        reasons.push('Practiced but never received a score');
      }
      if (severity <= 0) continue;

      const urgency: AnalyticsTone =
        tags.includes('below_60') || severity >= 90
          ? 'red'
          : tags.includes('declining') || tags.includes('idle')
            ? 'amber'
            : 'neutral';

      priorityQueue.push({
        userId: rep.userId,
        name: rep.name,
        urgency,
        why: reasons.slice(0, 2).join('; '),
        suggestedAction:
          urgency === 'red'
            ? 'Schedule 1:1'
            : tags.includes('idle')
              ? 'Assign practice drill'
              : 'Review session replay',
        avgScore: rep.avgScore,
        weakestSkill: rep.weakestSkill,
        weakestScore: rep.weakestScore,
        daysSinceLastScored: rep.idleDays,
        lastScoredLabel:
          rep.idleDays == null
            ? 'No scored session yet'
            : rep.idleDays === 0
              ? 'Last scored session: today'
              : `Last scored session: ${rep.idleDays}d ago`,
        filterTags: tags,
        severity,
        moments: [],
      });
  }
  priorityQueue.sort(
    (a, b) => b.severity - a.severity || (a.avgScore ?? 101) - (b.avgScore ?? 101),
  );

  const effectiveness: VoiceCoachingEffectiveness[] = performance
    .filter((r) => r.scoreDelta != null && r.trajectory !== 'unknown')
    .slice(0, 8)
    .map((r) => {
      const delta = r.scoreDelta as number;
      const after = r.avgScore;
      const before =
        after != null ? Math.round(after - delta) : null;
      const improved = delta >= 4;
      const stalled = delta <= 0 && r.sessionCount >= 3;
      return {
        userId: r.userId,
        name: r.name,
        skillLabel: r.weakestSkill,
        beforeScore: before,
        afterScore: after,
        delta,
        touchpointLabel: null,
        daysSinceCoached: r.idleDays,
        improved,
        stalled,
        detail: stalled
          ? `Coached repeatedly on ${r.weakestSkill ?? 'practice'}, no score improvement — try a different approach`
          : improved
            ? `${firstName(r.name)}: ${r.weakestSkill ?? 'Overall'} went from ${before} to ${after} this period`
            : `${firstName(r.name)}: ${before} → ${after} (${delta >= 0 ? '+' : ''}${delta})`,
      };
    });

  return {
    filterTiles,
    priorityQueue,
    effectiveness,
    skillCommand: deriveSkillCommand(data),
  };
}

function mapFromApi(
  data: VoiceLiveAnalyticsPayload,
  performance: VoiceRepPerformance[],
): VoiceCoachingCommandView | null {
  const cmd = data.coaching_command;
  if (!cmd) return null;

  const filterTiles: VoiceCoachingFilterTile[] = (cmd.filter_tiles ?? []).map((t) => {
    const id = (['below_60', 'declining', 'idle', 'unscored'].includes(t.id)
      ? t.id
      : 'unscored') as CoachingFilterId;
    const tone: AnalyticsTone =
      id === 'below_60' ? 'red' : id === 'unscored' ? 'neutral' : 'amber';
    return {
      id,
      label: t.label,
      count: t.count,
      hint: t.hint,
      people: t.people ?? [],
      tone,
    };
  });

  // Ensure all 4 tiles exist
  const ids = new Set(filterTiles.map((t) => t.id));
  if (filterTiles.length < 4) {
    const fallback = deriveFromPerformance(data, performance).filterTiles;
    for (const f of fallback) {
      if (!ids.has(f.id)) filterTiles.push(f);
    }
  }

  const priorityQueue: VoiceCoachingPriority[] = (cmd.priority_queue ?? []).map((r) => {
    const urgency: AnalyticsTone =
      r.urgency === 'red' || r.urgency === 'amber' || r.urgency === 'neutral'
        ? r.urgency
        : 'neutral';
    const days = r.days_since_last_scored;
    return {
      userId: r.user_id,
      name: r.full_name?.trim() || 'Rep',
      urgency,
      why: r.why,
      suggestedAction: r.suggested_action,
      avgScore: r.avg_score,
      weakestSkill: r.weakest_skill,
      weakestScore: r.weakest_score,
      daysSinceLastScored: days,
      lastScoredLabel:
        days == null
          ? 'No scored session yet'
          : days === 0
            ? 'Last scored session: today'
            : `Last scored session: ${days}d ago`,
      filterTags: (r.filter_tags ?? []).filter((t): t is CoachingFilterId =>
        ['below_60', 'declining', 'idle', 'unscored'].includes(t),
      ),
      severity: r.severity,
      moments: (r.moments ?? []).map((m) => ({
        userId: m.user_id,
        name: m.full_name?.trim() || 'Rep',
        label: m.label,
        momentType: m.moment_type,
        quote: m.quote,
        coachingNote: m.coaching_note,
        timestampSeconds: m.timestamp_seconds,
        sessionId: m.session_id,
        practicedAt: m.practiced_at,
      })),
    };
  });

  const effectiveness: VoiceCoachingEffectiveness[] = (cmd.effectiveness ?? []).map((e) => {
    let daysSince: number | null = null;
    if (e.touchpoint_at) {
      const t = new Date(e.touchpoint_at).getTime();
      if (!Number.isNaN(t)) {
        daysSince = Math.max(0, Math.round((Date.now() - t) / 86_400_000));
      }
    }
    return {
      userId: e.user_id,
      name: e.full_name?.trim() || 'Rep',
      skillLabel: e.skill_label,
      beforeScore: e.before_score,
      afterScore: e.after_score,
      delta: e.delta,
      touchpointLabel: e.touchpoint_at ? formatPracticeDate(e.touchpoint_at) : null,
      daysSinceCoached: daysSince,
      improved: e.improved,
      stalled: e.stalled,
      detail: e.detail,
    };
  });

  const skillCommand: VoiceSkillCommand[] = (cmd.skill_command ?? []).map((s) => {
    const trajectory = (
      ['improving', 'declining', 'flat', 'unknown'].includes(s.trajectory)
        ? s.trajectory
        : 'unknown'
    ) as VoiceTrajectory;
    const reps: VoiceSkillRepDetail[] = (s.reps ?? []).map((r) => ({
      userId: r.user_id,
      name: r.full_name?.trim() || 'Rep',
      score: r.score,
      sampleCount: r.sample_count,
      lastPracticedAt: r.last_practiced_at,
    }));
    const volumeKind: VoiceSkillCommand['volumeKind'] =
      s.session_count <= 0
        ? 'unpracticed'
        : s.avg_score != null && s.avg_score < 60
          ? 'practiced_weak'
          : 'healthy';
    const row: VoiceSkillCommand = {
      label: s.label,
      avgScore: s.avg_score,
      sampleCount: s.sample_count,
      sessionCount: s.session_count,
      scoredRepCount: s.scored_rep_count,
      weakRepCount: s.weak_rep_count,
      trajectory,
      scoreDelta: s.score_delta,
      trendValues: (s.trend ?? []).map((p) => p.avg_score),
      recommendedAction: s.recommended_action || '',
      trainingCompletionPct: s.training_completion_pct,
      trainingCompletionLabel: s.training_completion_label,
      reps,
      volumeKind,
    };
    if (!row.recommendedAction) row.recommendedAction = skillActionFallback(row);
    return row;
  });

  return {
    filterTiles,
    priorityQueue,
    effectiveness,
    skillCommand: skillCommand.length > 0 ? skillCommand : deriveSkillCommand(data),
  };
}

/** Prefer API coaching_command; fall back to derived view from live payload. */
export function buildVoiceCoachingCommand(
  data: VoiceLiveAnalyticsPayload,
): VoiceCoachingCommandView {
  const performance = buildRepPerformance(data);
  return mapFromApi(data, performance) ?? deriveFromPerformance(data, performance);
}

export function formatMomentTimestamp(seconds: number | null): string | null {
  if (seconds == null || seconds < 0) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
