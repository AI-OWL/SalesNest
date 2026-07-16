import type { ModuleSummary } from '@/features/hatch-learning/api';
import type { LibraryCourse } from '@/types/module';
import {
  isEnrollmentCompleted,
  type RepHomeEnrolledCourse,
} from '@/features/home/repHomeEnrolledCourses';
import { resolveLibraryCourseModuleOutline } from '@/lib/library/resolveCourseModuleOutline';

/** Build course-map module rows when progress API is unavailable (e.g. graduated enrollment). */
export function moduleSummariesFromEnrollmentCourse(
  course: LibraryCourse,
  enrollmentStatus: string,
  completedAt?: string | null,
): ModuleSummary[] {
  const outline = resolveLibraryCourseModuleOutline(course);
  const completed = isEnrollmentCompleted(enrollmentStatus, completedAt);
  return outline.map((m, index) => ({
    id: m.id,
    title: m.title,
    description: null,
    order_index: index,
    is_required: true,
    has_milestone_call: false,
    has_assessment_quiz: false,
    status: 'ready',
    progress_status: completed ? 'completed' : 'not_started',
    blocks_completed: 0,
    blocks_total: 0,
  }));
}

/**
 * Prefer progress API modules, but when the enrollment is genuinely completed
 * (completed, or graduated with completed_at), force every module to "completed"
 * so home matches the courses page. Reassignment-only graduated (no completed_at)
 * must keep real module progress.
 */
export function resolveRepHomeCourseMapModules(
  learnModules: ModuleSummary[] | undefined,
  activeEnrollment: RepHomeEnrolledCourse | undefined,
  learnStatus?: string | null,
  learnCompletedAt?: string | null,
): ModuleSummary[] {
  const enrollmentDone = Boolean(
    (activeEnrollment && isEnrollmentCompleted(activeEnrollment)) ||
      (learnStatus && isEnrollmentCompleted(learnStatus, learnCompletedAt)),
  );

  if (learnModules && learnModules.length > 0) {
    if (!enrollmentDone) return learnModules;
    return learnModules.map((m) =>
      m.progress_status === 'completed' ? m : { ...m, progress_status: 'completed' },
    );
  }

  if (!activeEnrollment) return [];
  return moduleSummariesFromEnrollmentCourse(
    activeEnrollment.course,
    activeEnrollment.enrollmentStatus,
    activeEnrollment.completedAt,
  );
}
