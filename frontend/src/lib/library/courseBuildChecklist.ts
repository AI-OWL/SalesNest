/** User-facing steps while a library course job runs (see library_course_jobs.py). */
export type CourseBuildChecklistStep = {
  id: string
  label: string
  detail: string
}

export const LIBRARY_COURSE_BUILD_STEPS: CourseBuildChecklistStep[] = [
  {
    id: 'dna',
    label: 'Load Company Information',
    detail: 'Product, ICP, objections, and sales playbook',
  },
  {
    id: 'outline',
    label: 'Design curriculum',
    detail: 'AI outlines modules and lessons from your brief',
  },
  {
    id: 'save',
    label: 'Save course structure',
    detail: 'Create draft modules in Hatch',
  },
  {
    id: 'lessons',
    label: 'Write lesson content',
    detail: 'Reads, practice scenarios, and quizzes for each module',
  },
]

export const NEW_HIRE_BUILD_STEPS: CourseBuildChecklistStep[] = [
  {
    id: 'scaffold',
    label: 'Set up Sales Ramp program',
    detail: 'Standard module path from Company Information',
  },
  {
    id: 'lessons',
    label: 'Generate lesson content',
    detail: 'AI writes each module in your library',
  },
]

export const REGENERATE_BUILD_STEPS: CourseBuildChecklistStep[] = [
  {
    id: 'start',
    label: 'Start regeneration',
    detail: 'Queue a full lesson rebuild from Company Information',
  },
  {
    id: 'lessons',
    label: 'Rewrite lesson content',
    detail: 'Refresh reads, practice, and quizzes per module',
  },
]

export type CourseBuildChecklistMode = 'library' | 'new_hire' | 'regenerate'

export function stepsForBuildMode(mode: CourseBuildChecklistMode): CourseBuildChecklistStep[] {
  if (mode === 'new_hire') return NEW_HIRE_BUILD_STEPS
  if (mode === 'regenerate') return REGENERATE_BUILD_STEPS
  return LIBRARY_COURSE_BUILD_STEPS
}

/** Backend `current_step` is 1–5; step 5 means finished. */
export function libraryJobActiveStepIndex(
  currentStep: number,
  status: LibraryCourseJobStatusForChecklist,
): number {
  if (status === 'complete') return LIBRARY_COURSE_BUILD_STEPS.length
  if (currentStep <= 0) return 0
  if (currentStep >= 5) return LIBRARY_COURSE_BUILD_STEPS.length
  return Math.min(LIBRARY_COURSE_BUILD_STEPS.length - 1, currentStep - 1)
}

type LibraryCourseJobStatusForChecklist = 'queued' | 'running' | 'complete' | 'failed'

export function newHireActiveStepIndex(percent: number, modulesTotal: number): number {
  if (percent >= 100) return NEW_HIRE_BUILD_STEPS.length
  if (modulesTotal > 0 || percent >= 12) return 1
  return 0
}

export function regenerateActiveStepIndex(percent: number, totalModules: number): number {
  if (percent >= 100) return REGENERATE_BUILD_STEPS.length
  if (totalModules > 0 && percent > 5) return 1
  return 0
}

export function libCourseProgressFromJob(j: {
  progress_pct: number
  current_step?: number
  step_label?: string | null
  status: LibraryCourseJobStatusForChecklist
}) {
  return {
    pct: j.progress_pct,
    label: j.step_label ?? undefined,
    checklistIndex: libraryJobActiveStepIndex(j.current_step ?? 0, j.status),
  }
}
