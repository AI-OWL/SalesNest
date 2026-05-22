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
): ModuleSummary[] {
  const outline = resolveLibraryCourseModuleOutline(course);
  const completed = isEnrollmentCompleted(enrollmentStatus);
  return outline.map((m, index) => ({
    id: m.id,
    title: m.title,
    description: null,
    order_index: index,
    is_required: true,
    has_milestone_call: false,
    has_assessment_quiz: false,
    status: 'published',
    progress_status: completed ? 'completed' : 'not_started',
    blocks_completed: 0,
    blocks_total: 0,
  }));
}

export function resolveRepHomeCourseMapModules(
  learnModules: ModuleSummary[] | undefined,
  activeEnrollment: RepHomeEnrolledCourse | undefined,
): ModuleSummary[] {
  if (learnModules && learnModules.length > 0) return learnModules;
  if (!activeEnrollment) return [];
  return moduleSummariesFromEnrollmentCourse(
    activeEnrollment.course,
    activeEnrollment.enrollmentStatus,
  );
}
