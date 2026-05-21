import type { ProgressOverview, ModuleSummary } from '@/features/hatch-learning/api';
import {
  DEV_MOCK_LIBRARY_COURSE,
  DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS,
  getDevMockProgressMode,
} from '@/lib/library/devMockLibraryCourse';

const DEV_MOCK_ENROLLMENTS: Record<string, { courseId: string; title: string; outline: { id: string; title: string }[] }> = {
  'dev-mock-enrollment-in-progress': {
    courseId: DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS.id,
    title: DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS.title,
    outline: DEV_MOCK_LIBRARY_COURSE_IN_PROGRESS.hatch_module_outline ?? [],
  },
  'dev-mock-enrollment-ui-test': {
    courseId: DEV_MOCK_LIBRARY_COURSE.id,
    title: DEV_MOCK_LIBRARY_COURSE.title,
    outline: DEV_MOCK_LIBRARY_COURSE.hatch_module_outline ?? [],
  },
};

export function isDevMockRepHomeEnrollmentId(enrollmentId: string): boolean {
  return enrollmentId in DEV_MOCK_ENROLLMENTS;
}

/** Progress payload for the home continue strip when using dev mock enrollments. */
export function buildDevMockRepHomeProgress(enrollmentId: string): ProgressOverview | null {
  const meta = DEV_MOCK_ENROLLMENTS[enrollmentId];
  if (!meta) return null;
  const mode = getDevMockProgressMode(meta.courseId);
  const blocksTotal = 3;

  const modules: ModuleSummary[] = meta.outline.map((m, i) => {
    let progress_status = 'not_started';
    let blocks_completed = 0;
    if (mode === 'completed') {
      progress_status = 'completed';
      blocks_completed = blocksTotal;
    } else if (mode === 'in_progress') {
      if (i === 0) {
        progress_status = 'in_progress';
        blocks_completed = 1;
      } else if (i === 1) {
        progress_status = 'not_started';
      }
    }
    return {
      id: m.id,
      title: m.title,
      description: null,
      order_index: i,
      is_required: true,
      has_milestone_call: false,
      has_assessment_quiz: false,
      status: 'published',
      progress_status,
      blocks_completed,
      blocks_total: blocksTotal,
    };
  });

  const completed = modules.filter((m) => m.progress_status === 'completed').length;
  const progress_percent =
    modules.length > 0 ? Math.round((completed / modules.length) * 100) : 0;

  return {
    enrollment_id: enrollmentId,
    course_id: meta.courseId,
    course_title: meta.title,
    status: mode === 'completed' ? 'completed' : 'active',
    modules,
    completed_modules: completed,
    total_modules: modules.length,
    progress_percent,
    total_time_spent_seconds: 0,
  };
}
