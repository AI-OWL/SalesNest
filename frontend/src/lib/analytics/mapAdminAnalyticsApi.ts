/** Map snake_case admin analytics API payloads to frontend camelCase types. */

import type { AdminSectionInsight } from '@/lib/analytics/adminSectionInsights';
import type { ManagerBrief, SkillBar } from '@/lib/analytics/buildManagerBrief';
import type { CrmSyncSummary, ConnectionHealthBucket } from '@/lib/analytics/crmAnalyticsDerived';
import type {
  CourseSummary,
  LessonCardData,
  RepCourseRow,
  CourseOption,
  ModuleDropoffRow,
  ModuleTimeOutlierRow,
} from '@/lib/analytics/coursesAnalyticsDerived';
import type {
  DnaAreaRow,
  DnaGapRow,
  DnaSummary,
} from '@/lib/analytics/onboardingAnalyticsDerived';
import type { VoiceSummary } from '@/lib/analytics/voiceAnalyticsDerived';
import type { AnalyticsTone } from '@/components/analytics/analyticsUi';

type ApiInsight = {
  tone: string;
  headline: string;
  summary: string;
  highlights: { label: string; value: string; tone?: string | null }[];
  actions: string[];
};

export function mapSectionInsightFromApi(raw: ApiInsight): AdminSectionInsight {
  return {
    tone: (raw.tone || 'neutral') as AnalyticsTone,
    headline: raw.headline,
    summary: raw.summary,
    highlights: raw.highlights.map((h) => ({
      label: h.label,
      value: h.value,
      tone: h.tone ? (h.tone as AnalyticsTone) : undefined,
    })),
    actions: raw.actions,
  };
}

type ApiRecord = Record<string, unknown>;

function asRecordArray(value: unknown): ApiRecord[] {
  return Array.isArray(value) ? (value as ApiRecord[]) : [];
}

function mapSkillBar(raw: unknown): SkillBar {
  const r = raw && typeof raw === 'object' ? (raw as ApiRecord) : {};
  return {
    name: String(r.name ?? ''),
    score: Number(r.score ?? 0),
    details: asRecordArray(r.details).map((d) => ({
      moduleTitle: String(d.module_title ?? d.moduleTitle ?? ''),
      avgScore: Number(d.avg_score ?? d.avgScore ?? 0),
      sampleCount: Number(d.sample_count ?? d.sampleCount ?? 0),
      kind: d.kind === 'objection' ? 'objection' : d.kind === 'hub' ? 'hub' : 'module',
      weakestReps: asRecordArray(d.weakest_reps ?? d.weakestReps).map((p) => ({
        name: String(p.name ?? ''),
        score: Number(p.score ?? 0),
      })),
    })),
  };
}

export function mapManagerBriefFromApi(raw: Record<string, unknown>): ManagerBrief {
  const tiles = asRecordArray(raw.tiles).map((t) => ({
    id: t.id as ManagerBrief['tiles'][0]['id'],
    label: String(t.label ?? ''),
    value: String(t.value ?? ''),
    tone: (t.tone ?? 'neutral') as ManagerBrief['tiles'][0]['tone'],
    hint: String(t.hint ?? ''),
    actionHint: String(t.action_hint ?? t.actionHint ?? ''),
    people: asRecordArray(t.people).map((p) => ({
      userId: String(p.user_id ?? p.userId ?? ''),
      name: String(p.name ?? ''),
      why: String(p.why ?? ''),
    })),
  }));

  const snapshot = asRecordArray(raw.snapshot).map((s) => ({
    id: String(s.id ?? ''),
    label: String(s.label ?? ''),
    value: String(s.value ?? ''),
    tone: (s.tone ?? 'neutral') as ManagerBrief['snapshot'][0]['tone'],
    hint: String(s.hint ?? ''),
    people: asRecordArray(s.people).map((p) => ({
      userId: String(p.user_id ?? p.userId ?? ''),
      name: String(p.name ?? ''),
      why: String(p.why ?? ''),
    })),
    series: asRecordArray(s.series).map((pt) => ({
      label: String(pt.label ?? ''),
      value: Number(pt.value ?? 0),
      display: String(pt.display ?? ''),
    })),
    seriesCaption: String(s.series_caption ?? s.seriesCaption ?? ''),
  }));

  const morningQueue = asRecordArray(raw.morning_queue).map((q) => ({
    userId: String(q.user_id ?? q.userId ?? ''),
    name: String(q.name ?? ''),
    why: String(q.why ?? ''),
    action: String(q.action ?? ''),
    due: String(q.due ?? ''),
    severity: Number(q.severity ?? 0),
    priority: (q.priority ?? 'talk') as ManagerBrief['morningQueue'][0]['priority'],
  }));

  const skillRaw = raw.skill_leak as ApiRecord | null | undefined;
  const skillLeak = skillRaw
    ? {
        sentence: String(skillRaw.sentence ?? ''),
        strongest: mapSkillBar(skillRaw.strongest),
        weakest: mapSkillBar(skillRaw.weakest),
        ok: skillRaw.ok != null ? mapSkillBar(skillRaw.ok) : null,
      }
    : null;

  const ramp = asRecordArray(raw.ramp).map((r) => ({
    userId: String(r.user_id ?? r.userId ?? ''),
    name: String(r.name ?? ''),
    day: Number(r.day ?? 0),
    stage: (r.stage ?? 'Watch') as ManagerBrief['ramp'][0]['stage'],
    onPlan: Boolean(r.on_plan ?? r.onPlan),
  }));

  const lackingCourses = asRecordArray(raw.lacking_courses).map((c) => ({
    moduleTitle: String(c.module_title ?? c.moduleTitle ?? ''),
    behindCount: Number(c.behind_count ?? c.behindCount ?? 0),
    people: asRecordArray(c.people).map((p) => ({
      userId: String(p.user_id ?? p.userId ?? ''),
      name: String(p.name ?? ''),
      why: String(p.why ?? ''),
    })),
  }));

  const repTrends = asRecordArray(raw.rep_trends).map((r) => ({
    userId: String(r.user_id ?? r.userId ?? ''),
    name: String(r.name ?? ''),
    points: asRecordArray(r.points).map((pt) => ({
      date: String(pt.date ?? ''),
      avgScore: pt.avg_score != null ? Number(pt.avg_score) : pt.avgScore != null ? Number(pt.avgScore) : null,
      sessions: Number(pt.sessions ?? 0),
    })),
    wowScoreDelta:
      r.wow_score_delta != null
        ? Number(r.wow_score_delta)
        : r.wowScoreDelta != null
          ? Number(r.wowScoreDelta)
          : null,
    wowSessionsDelta:
      r.wow_sessions_delta != null
        ? Number(r.wow_sessions_delta)
        : r.wowSessionsDelta != null
          ? Number(r.wowSessionsDelta)
          : null,
  }));

  const rampDistribution = asRecordArray(raw.ramp_distribution).map((b) => ({
    label: String(b.label ?? ''),
    count: Number(b.count ?? 0),
  }));

  return {
    headline: String(raw.headline ?? ''),
    tiles,
    snapshot,
    morningQueue,
    skillLeak,
    ramp,
    lackingCourses,
    repTrends,
    rampDistribution,
  };
}

export function mapVoiceSummaryFromApi(raw: Record<string, unknown>): VoiceSummary {
  return {
    practiceSessions: Number(raw.practice_sessions ?? 0),
    completedSessions: Number(raw.completed_sessions ?? 0),
    inProgressSessions: Number(raw.in_progress_sessions ?? 0),
    abandonedSessions: Number(raw.abandoned_sessions ?? 0),
    droppedSessions: Number(raw.dropped_sessions ?? 0),
    droppedRatePct: raw.dropped_rate_pct != null ? Number(raw.dropped_rate_pct) : null,
    scoredSessions: Number(raw.scored_sessions ?? 0),
    voiceSessions: Number(raw.voice_sessions ?? 0),
    textSessions: Number(raw.text_sessions ?? 0),
    completionPct: raw.completion_pct != null ? Number(raw.completion_pct) : null,
    scoredPct: raw.scored_pct != null ? Number(raw.scored_pct) : null,
    avgScore: raw.avg_score != null ? Number(raw.avg_score) : null,
    avgDurationSeconds: raw.avg_duration_seconds != null ? Number(raw.avg_duration_seconds) : null,
    needsCoachingReps: Number(raw.needs_coaching_reps ?? 0),
    weakestSkill: raw.weakest_skill != null ? String(raw.weakest_skill) : null,
    weakestSkillScore: raw.weakest_skill_score != null ? Number(raw.weakest_skill_score) : null,
    activeReps: Number(raw.active_reps ?? 0),
  };
}

export function mapCrmSyncSummaryFromApi(raw: Record<string, unknown>): CrmSyncSummary {
  return {
    connectedCrms: Number(raw.connected_crms ?? 0),
    connectedWorkspaces: Number(raw.connected_workspaces ?? 0),
    dealsInDna: Number(raw.deals_in_dna ?? 0),
    objectionsInDna: Number(raw.objections_in_dna ?? 0),
    syncErrors: Number(raw.sync_errors ?? 0),
    syncSuccessRate: raw.sync_success_rate != null ? Number(raw.sync_success_rate) : null,
    workspaceSyncRuns: Number(raw.workspace_sync_runs ?? 0),
    workspaceEventsIngested: Number(raw.workspace_events_ingested ?? 0),
    totalConnections: Number(raw.total_connections ?? 0),
    healthyConnections: Number(raw.healthy_connections ?? 0),
    problemConnections: Number(raw.problem_connections ?? 0),
  };
}

export function mapConnectionHealthFromApi(
  buckets: Record<string, unknown>[],
): ConnectionHealthBucket[] {
  return buckets.map((b) => ({
    health: b.health as ConnectionHealthBucket['health'],
    label: String(b.label ?? ''),
    count: Number(b.count ?? 0),
    connections: asRecordArray(b.connections).map((c) => ({
      key: String(c.key ?? ''),
      kind: String(c.kind ?? ''),
      provider: String(c.provider ?? ''),
      status: String(c.status ?? ''),
      detail: String(c.detail ?? ''),
    })),
  }));
}

export function mapCourseSummaryFromApi(raw: Record<string, unknown>): CourseSummary {
  return {
    courseTitle: String(raw.course_title ?? 'Program'),
    lessonCount: Number(raw.lesson_count ?? 0),
    enrolledReps: Number(raw.enrolled_reps ?? 0),
    avgProgressPct: Number(raw.avg_progress_pct ?? 0),
    courseCompletionPct: Number(raw.course_completion_pct ?? 0),
    avgPassRate: raw.avg_pass_rate != null ? Number(raw.avg_pass_rate) : null,
    stuckReps: Number(raw.stuck_reps ?? 0),
    frictionLesson: raw.friction_lesson != null ? String(raw.friction_lesson) : null,
  };
}

export function mapLessonCardFromApi(raw: Record<string, unknown>): LessonCardData {
  return {
    moduleId: String(raw.module_id ?? ''),
    order: Number(raw.order ?? 0),
    title: String(raw.title ?? ''),
    format: raw.format != null ? String(raw.format) : undefined,
    assigned: Number(raw.assigned ?? 0),
    passed: Number(raw.passed ?? 0),
    inProgress: Number(raw.in_progress ?? 0),
    passRate: raw.pass_rate != null ? Number(raw.pass_rate) : null,
    avgScore: raw.avg_score != null ? Number(raw.avg_score) : null,
    avgAttempts: raw.avg_attempts != null ? Number(raw.avg_attempts) : null,
    avgMinutes: raw.avg_minutes != null ? Number(raw.avg_minutes) : null,
    longerThanUsual: Boolean(raw.longer_than_usual),
    health: (raw.health ?? 'on_track') as LessonCardData['health'],
  };
}

export function mapRepCourseRowFromApi(raw: Record<string, unknown>): RepCourseRow {
  return {
    userId: String(raw.user_id ?? ''),
    name: String(raw.name ?? ''),
    progressPct: Number(raw.progress_pct ?? 0),
    completedModules: Number(raw.completed_modules ?? 0),
    totalModules: Number(raw.total_modules ?? 0),
    passedModules: Number(raw.passed_modules ?? 0),
    avgScore: raw.avg_score != null ? Number(raw.avg_score) : null,
    currentModule: raw.current_module != null ? String(raw.current_module) : null,
    status: (raw.status ?? 'on_track') as RepCourseRow['status'],
    lastActive: raw.last_active != null ? String(raw.last_active) : null,
  };
}

export function mapCourseOptionFromApi(raw: Record<string, unknown>): CourseOption {
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    lessonCount: Number(raw.lesson_count ?? 0),
  };
}

export function mapDropoffFromApi(raw: Record<string, unknown>): ModuleDropoffRow {
  return {
    moduleId: String(raw.module_id ?? ''),
    title: String(raw.title ?? ''),
    order: Number(raw.order ?? 0),
    started: Number(raw.started ?? 0),
    passed: Number(raw.passed ?? 0),
    dropoffPct: raw.dropoff_pct != null ? Number(raw.dropoff_pct) : null,
  };
}

export function mapTimeOutlierFromApi(raw: Record<string, unknown>): ModuleTimeOutlierRow {
  return {
    moduleId: String(raw.module_id ?? ''),
    title: String(raw.title ?? ''),
    avgMinutes: Number(raw.avg_minutes ?? 0),
    expectedMinutes: Number(raw.expected_minutes ?? 0),
    ratio: Number(raw.ratio ?? 0),
  };
}

export function mapDnaSummaryFromApi(raw: Record<string, unknown>): DnaSummary {
  const worst = raw.worst_area as Record<string, unknown> | null | undefined;
  return {
    overallPct: Number(raw.overall_pct ?? 0),
    remainingGain: Number(raw.remaining_gain ?? 0),
    gapCount: Number(raw.gap_count ?? 0),
    onTrackCount: Number(raw.on_track_count ?? 0),
    orgReady: Boolean(raw.org_ready),
    hasPublishedCourse: Boolean(raw.has_published_course),
    publishedCourseCount: Number(raw.published_course_count ?? 0),
    dnaThreshold: Number(raw.dna_threshold ?? 80),
    hasGaps: Boolean(raw.has_gaps),
    coachTips: (raw.coach_tips as string[]) ?? [],
    worstArea: worst
      ? {
          key: worst.key as DnaAreaRow['key'],
          label: String(worst.label ?? ''),
          score: Number(worst.score ?? 0),
          health: (worst.health ?? 'gap') as DnaAreaRow['health'],
          onTrack: Boolean(worst.on_track),
        }
      : null,
  };
}

export function mapDnaAreaFromApi(raw: Record<string, unknown>): DnaAreaRow {
  return {
    key: raw.key as DnaAreaRow['key'],
    label: String(raw.label ?? ''),
    score: Number(raw.score ?? 0),
    health: (raw.health ?? 'gap') as DnaAreaRow['health'],
    onTrack: Boolean(raw.on_track),
  };
}

export function mapDnaGapFromApi(raw: Record<string, unknown>): DnaGapRow {
  return {
    dimension: raw.dimension as DnaGapRow['dimension'],
    label: String(raw.label ?? ''),
    score: Number(raw.score ?? 0),
    weight_pct: Number(raw.weight_pct ?? 0),
    potential_gain: Number(raw.potential_gain ?? 0),
    missing: (raw.missing as string[]) ?? [],
    health: (raw.health ?? 'gap') as DnaGapRow['health'],
  };
}
