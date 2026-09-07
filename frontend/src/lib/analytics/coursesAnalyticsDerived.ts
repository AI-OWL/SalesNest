import type { CourseJourneyModule } from '@/components/analytics/CourseModuleJourneyCard';
import type {
  HatchRepProgressRow,
  HatchTeamHeatmapCell,
  ModuleAttemptsToPassPayload,
  ModuleTimeSpentPayload,
} from '@/features/hatch-admin/api';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import { MODULE_PASS_SCORE_THRESHOLD } from '@/features/team/getModulePerformanceStatus';

export type CourseSummary = {
  courseTitle: string;
  lessonCount: number;
  enrolledReps: number;
  avgProgressPct: number;
  courseCompletionPct: number;
  avgPassRate: number | null;
  stuckReps: number;
  frictionLesson: string | null;
};

export type RepCourseRow = {
  userId: string;
  name: string;
  progressPct: number;
  completedModules: number;
  totalModules: number;
  passedModules: number;
  avgScore: number | null;
  currentModule: string | null;
  status: 'certified' | 'on_track' | 'stuck' | 'not_started';
  lastActive: string | null;
};

export type LessonCardData = {
  moduleId: string;
  order: number;
  title: string;
  format?: string;
  assigned: number;
  passed: number;
  inProgress: number;
  passRate: number | null;
  avgScore: number | null;
  avgAttempts: number | null;
  avgMinutes: number | null;
  longerThanUsual: boolean;
  health: 'on_track' | 'at_risk' | 'behind';
};

export type MatrixModule = { id: string; title: string; order: number };
export type MatrixRep = { userId: string; name: string };
export type MatrixCell = {
  moduleId: string;
  userId: string;
  status: string;
  score: number | null;
};

export type CourseOption = {
  id: string;
  title: string;
  lessonCount: number;
};

export type ModuleDropoffRow = {
  moduleId: string;
  title: string;
  order: number;
  started: number;
  passed: number;
  dropoffPct: number | null;
};

export type ModuleTimeOutlierRow = {
  moduleId: string;
  title: string;
  avgMinutes: number;
  expectedMinutes: number;
  ratio: number;
};

/** Distinct courses from heatmap, with cohort names when ids match. */
export function listCoursesFromHeatmap(
  heatmap: HatchTeamHeatmapCell[],
  cohorts?: { id: string; name: string }[],
): CourseOption[] {
  const cohortNames = new Map((cohorts ?? []).map((c) => [c.id, c.name]));
  const byCourse = new Map<string, { title: string; modules: Set<string> }>();

  for (const cell of heatmap) {
    const id = cell.course_id?.trim() || '_default';
    const cur = byCourse.get(id) ?? {
      title: cell.course_title?.trim() || cohortNames.get(id) || 'Program',
      modules: new Set<string>(),
    };
    if (cell.module_id) cur.modules.add(cell.module_id);
    if (cell.course_title?.trim()) cur.title = cell.course_title.trim();
    else if (cohortNames.get(id)) cur.title = cohortNames.get(id)!;
    byCourse.set(id, cur);
  }

  return [...byCourse.entries()]
    .map(([id, v]) => ({
      id,
      title: v.title,
      lessonCount: v.modules.size,
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function filterHeatmapByCourse(
  heatmap: HatchTeamHeatmapCell[],
  courseId: string,
): HatchTeamHeatmapCell[] {
  if (!heatmap.some((c) => c.course_id)) return heatmap;
  return heatmap.filter((c) => (c.course_id?.trim() || '_default') === courseId);
}

export function filterRepsByCourse(
  reps: HatchRepProgressRow[],
  courseId: string,
): HatchRepProgressRow[] {
  if (!reps.some((r) => r.course_id)) return reps;
  return reps.filter((r) => r.course_id === courseId);
}

export type LessonPathStep = {
  order: number;
  moduleId: string;
  title: string;
  startedPct: number;
  passedPct: number;
  dropPct: number | null;
  health: LessonCardData['health'];
};

export function buildLessonPathSteps(lessons: LessonCardData[]): LessonPathStep[] {
  return lessons.map((l, idx) => {
    const startedPct = l.assigned
      ? Math.round(((l.passed + l.inProgress) / l.assigned) * 100)
      : 0;
    const passedPct = l.passRate ?? 0;
    let dropPct: number | null = null;
    if (idx > 0) {
      const prev = lessons[idx - 1]!;
      const prevStarted = prev.assigned
        ? Math.round(((prev.passed + prev.inProgress) / prev.assigned) * 100)
        : 0;
      const drop = prevStarted - startedPct;
      if (drop > 0) dropPct = drop;
    }
    return {
      order: l.order,
      moduleId: l.moduleId,
      title: l.title,
      startedPct,
      passedPct,
      dropPct,
      health: l.health,
    };
  });
}

export type LessonHealthBucket = {
  health: LessonCardData['health'];
  label: string;
  count: number;
  lessons: { moduleId: string; title: string }[];
};

export function buildLessonHealthBuckets(lessons: LessonCardData[]): LessonHealthBucket[] {
  const buckets: Record<LessonCardData['health'], LessonHealthBucket> = {
    on_track: { health: 'on_track', label: 'On track', count: 0, lessons: [] },
    at_risk: { health: 'at_risk', label: 'At risk', count: 0, lessons: [] },
    behind: { health: 'behind', label: 'Behind', count: 0, lessons: [] },
  };
  for (const l of lessons) {
    const b = buckets[l.health];
    b.count += 1;
    b.lessons.push({ moduleId: l.moduleId, title: l.title });
  }
  return [buckets.on_track, buckets.at_risk, buckets.behind].filter((b) => b.count > 0);
}

function repDisplayName(r: HatchRepProgressRow | { full_name?: string | null; email?: string | null; user_id: string }) {
  return r.full_name?.trim() || r.email?.split('@')[0]?.trim() || 'Rep';
}

function moduleOrder(cell: HatchTeamHeatmapCell, fallback: number): number {
  return typeof cell.order_index === 'number' && Number.isFinite(cell.order_index) ? cell.order_index : fallback;
}

export function buildCourseSummary(
  heatmap: HatchTeamHeatmapCell[],
  reps: HatchRepProgressRow[],
): CourseSummary {
  const courseTitle = heatmap.find((c) => c.course_title)?.course_title?.trim() || 'Program';
  const moduleIds = new Set(heatmap.map((c) => c.module_id).filter(Boolean));
  const throughput = aggregateModuleThroughput(heatmap, { limit: Number.POSITIVE_INFINITY });
  const passRates = throughput.map((r) => r.passRate).filter((n): n is number => n != null);
  const avgPassRate = passRates.length
    ? Math.round(passRates.reduce((a, b) => a + b, 0) / passRates.length)
    : null;

  const repIds = new Set(heatmap.map((c) => c.user_id));
  const enrolledReps = reps.length > 0 ? reps.length : repIds.size;
  const progressValues =
    reps.length > 0
      ? reps.map((r) => r.progress_percent ?? 0)
      : [...repIds].map((uid) => {
          const cells = heatmap.filter((c) => c.user_id === uid);
          const passed = cells.filter((c) => (c.status || '').toLowerCase() === 'passed').length;
          const total = moduleIds.size || cells.length;
          return total ? Math.round((passed / total) * 100) : 0;
        });
  const avgProgressPct = progressValues.length
    ? Math.round(progressValues.reduce((a, b) => a + b, 0) / progressValues.length)
    : 0;

  const graduated = reps.filter(
    (r) => (r.enrollment_status || '').toLowerCase() === 'graduated' || Boolean(r.graduated_at),
  ).length;
  const courseCompletionPct =
    enrolledReps > 0 ? Math.round((graduated / enrolledReps) * 100) : avgProgressPct;

  const stuckReps = buildRepCourseRows(heatmap, reps).filter((r) => r.status === 'stuck').length;
  const weakest = throughput
    .filter((r) => r.passRate != null)
    .sort((a, b) => (a.passRate ?? 100) - (b.passRate ?? 100))[0];

  return {
    courseTitle,
    lessonCount: moduleIds.size,
    enrolledReps,
    avgProgressPct,
    courseCompletionPct,
    avgPassRate,
    stuckReps,
    frictionLesson: weakest && (weakest.passRate ?? 100) < 70 ? weakest.title : null,
  };
}

export function buildRepCourseRows(
  heatmap: HatchTeamHeatmapCell[],
  reps: HatchRepProgressRow[],
): RepCourseRow[] {
  const moduleOrderMap = new Map<string, number>();
  heatmap.forEach((c, i) => {
    if (c.module_id && !moduleOrderMap.has(c.module_id)) {
      moduleOrderMap.set(c.module_id, moduleOrder(c, i));
    }
  });
  const sortedModuleIds = [...moduleOrderMap.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);
  const totalModules = sortedModuleIds.length;

  const repMap = new Map<string, HatchRepProgressRow>();
  for (const r of reps) repMap.set(r.user_id, r);

  const userIds = new Set<string>();
  for (const r of reps) userIds.add(r.user_id);
  for (const c of heatmap) userIds.add(c.user_id);

  const rows: RepCourseRow[] = [];
  for (const userId of userIds) {
    const rep = repMap.get(userId);
    const cells = heatmap.filter((c) => c.user_id === userId);
    const name =
      rep?.full_name?.trim() ||
      cells[0]?.rep_name?.trim() ||
      rep?.email?.split('@')[0] ||
      'Rep';

    const passedModules = cells.filter((c) => (c.status || '').toLowerCase() === 'passed').length;
    const inProgress = cells.filter((c) => (c.status || '').toLowerCase() === 'in_progress');
    const stuckCells = cells.filter((c) => {
      const st = (c.status || '').toLowerCase();
      const health = (c.workspace_health_status || '').toLowerCase();
      return (
        st === 'failed' ||
        health === 'behind' ||
        health === 'at_risk' ||
        (c.score != null && c.score < MODULE_PASS_SCORE_THRESHOLD && st !== 'not_started')
      );
    });

    let currentModule: string | null = null;
    for (const modId of sortedModuleIds) {
      const cell = cells.find((c) => c.module_id === modId);
      const st = (cell?.status || '').toLowerCase();
      if (!cell || st === 'not_started' || st === 'in_progress') {
        currentModule = cell?.module_title || heatmap.find((c) => c.module_id === modId)?.module_title || null;
        break;
      }
    }
    if (!currentModule && inProgress[0]) currentModule = inProgress[0]!.module_title;

    const enrollment = (rep?.enrollment_status || '').toLowerCase();
    let status: RepCourseRow['status'] = 'on_track';
    if (enrollment === 'graduated' || rep?.graduated_at) {
      status = 'certified';
    } else if (stuckCells.length > 0) {
      status = 'stuck';
    } else if (passedModules === 0 && (rep?.progress_percent ?? 0) === 0) {
      status = 'not_started';
    } else {
      status = 'on_track';
    }

    const scored = cells.map((c) => c.score).filter((s): s is number => s != null && s > 0);
    const avgScore =
      rep?.avg_score != null && rep.avg_score > 0
        ? Math.round(rep.avg_score)
        : scored.length
          ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length)
          : null;

    rows.push({
      userId,
      name,
      progressPct: rep?.progress_percent ?? (totalModules ? Math.round((passedModules / totalModules) * 100) : 0),
      completedModules: rep?.completed_modules ?? passedModules,
      totalModules: rep?.total_modules ?? totalModules,
      passedModules,
      avgScore,
      currentModule,
      status,
      lastActive: rep?.last_active_at ?? null,
    });
  }

  rows.sort((a, b) => {
    const rank = (s: RepCourseRow['status']) =>
      s === 'stuck' ? 0 : s === 'not_started' ? 1 : s === 'on_track' ? 2 : 3;
    const dr = rank(a.status) - rank(b.status);
    if (dr !== 0) return dr;
    return a.progressPct - b.progressPct;
  });

  return rows;
}

export function buildJourneyModules(
  heatmap: HatchTeamHeatmapCell[],
  timeData?: ModuleTimeSpentPayload | null,
  attemptsData?: ModuleAttemptsToPassPayload | null,
): CourseJourneyModule[] {
  const timeMap = new Map((timeData?.modules ?? []).map((m) => [m.module_id, m]));
  const attemptsMap = new Map((attemptsData?.modules ?? []).map((m) => [m.module_id, m]));
  const throughput = aggregateModuleThroughput(heatmap, { limit: Number.POSITIVE_INFINITY });

  const modules = throughput
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
    .map((row, idx, arr) => {
      const time = timeMap.get(row.moduleId);
      const attempts = attemptsMap.get(row.moduleId);
      const assigned = row.assignedCount;
      const started = row.completedCount + row.inProgressCount;
      const startPct = assigned ? Math.round((started / assigned) * 100) : 0;
      const passRate = row.passRate ?? 0;
      const highFriction =
        (row.passRate != null && row.passRate < 70) ||
        (attempts?.avg_attempts ?? 0) >= 3 ||
        Boolean(time?.longer_than_usual);

      let dropToNext: number | null = null;
      if (idx < arr.length - 1) {
        const next = arr[idx + 1]!;
        const nextStarted = next.assignedCount
          ? Math.round(((next.completedCount + next.inProgressCount) / next.assignedCount) * 100)
          : 0;
        const drop = startPct - nextStarted;
        dropToNext = drop > 0 ? drop : null;
      }

      return {
        id: row.moduleId,
        title: row.title,
        startPct,
        avgMin: time ? Math.max(1, Math.round(time.avg_seconds / 60)) : 0,
        avgScore: row.avgScore != null ? Math.round(row.avgScore) : 0,
        friction: highFriction ? ('high' as const) : null,
        dropToNext,
      };
    });

  return modules;
}

export function buildLessonCards(
  heatmap: HatchTeamHeatmapCell[],
  timeData?: ModuleTimeSpentPayload | null,
  attemptsData?: ModuleAttemptsToPassPayload | null,
): LessonCardData[] {
  const timeMap = new Map((timeData?.modules ?? []).map((m) => [m.module_id, m]));
  const attemptsMap = new Map((attemptsData?.modules ?? []).map((m) => [m.module_id, m]));
  const throughput = aggregateModuleThroughput(heatmap, { limit: Number.POSITIVE_INFINITY });

  return throughput
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
    .map((row) => {
      const time = timeMap.get(row.moduleId);
      const attempts = attemptsMap.get(row.moduleId);
      const override = heatmap.find(
        (c) => c.module_id === row.moduleId && c.workspace_health_status,
      )?.workspace_health_status;
      let health: LessonCardData['health'] = 'on_track';
      if (override === 'at_risk') health = 'at_risk';
      else if (override === 'behind') health = 'behind';
      else if (row.passRate != null && row.passRate < 70) health = 'at_risk';
      else if (row.status === 'needs_coaching') health = 'at_risk';

      return {
        moduleId: row.moduleId,
        order: row.orderIndex ?? 0,
        title: row.title,
        format: row.format,
        assigned: row.assignedCount,
        passed: row.passedCount,
        inProgress: row.inProgressCount,
        passRate: row.passRate,
        avgScore: row.avgScore != null ? Math.round(row.avgScore) : null,
        avgAttempts: attempts?.avg_attempts ?? null,
        avgMinutes: time ? Math.round(time.avg_seconds / 60) : null,
        longerThanUsual: Boolean(time?.longer_than_usual),
        health,
      };
    });
}

export function buildProgressMatrix(heatmap: HatchTeamHeatmapCell[]): {
  modules: MatrixModule[];
  reps: MatrixRep[];
  cells: MatrixCell[];
} {
  const moduleMap = new Map<string, MatrixModule>();
  const repMap = new Map<string, MatrixRep>();
  const cells: MatrixCell[] = [];

  heatmap.forEach((c, i) => {
    if (!c.module_id) return;
    if (!moduleMap.has(c.module_id)) {
      moduleMap.set(c.module_id, {
        id: c.module_id,
        title: c.module_title || 'Lesson',
        order: moduleOrder(c, i),
      });
    }
    if (!repMap.has(c.user_id)) {
      repMap.set(c.user_id, {
        userId: c.user_id,
        name: c.rep_name?.trim() || 'Rep',
      });
    }
    cells.push({
      moduleId: c.module_id,
      userId: c.user_id,
      status: (c.status || 'not_started').toLowerCase(),
      score: c.score,
    });
  });

  const modules = [...moduleMap.values()].sort((a, b) => a.order - b.order);
  const reps = [...repMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  return { modules, reps, cells };
}

export function cellStatusTone(status: string, score: number | null): 'green' | 'blue' | 'amber' | 'red' | 'neutral' {
  const st = status.toLowerCase();
  if (st === 'passed') {
    if (score != null && score < MODULE_PASS_SCORE_THRESHOLD) return 'amber';
    return 'green';
  }
  if (st === 'in_progress') return 'blue';
  if (st === 'failed') return 'red';
  return 'neutral';
}
