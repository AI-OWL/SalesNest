import { authFetch } from '@/lib/api/authFetch'
import {
  LIBRARY_COURSE_JOB_START_TIMEOUT_MS,
  LIBRARY_PLAN_OUTLINE_TIMEOUT_MS,
} from '@/lib/library/libraryApiTimeouts'
import { sanitizeLibraryCourseJobFormData } from '@/lib/library/sanitizeCourseGenerationInput'
import type {
  CompanyDnaWire,
  LibraryCourseJobStatusWire,
  LibraryHatchWizardExtractResponseWire,
  LibraryHatchWizardStepRequestWire,
  LibraryHatchWizardStepResponseWire,
  ModuleSuggestion,
  ProfileStrengthGapsWire,
  ProfileStrengthStepRequestWire,
  ProfileStrengthStepResponseWire,
} from '@/types/companyDna'

const BASE = '/api/company-dna'

export async function fetchCompanyDna(opts?: { timeoutMs?: number }) {
  return authFetch<CompanyDnaWire>(BASE, opts?.timeoutMs ? { timeoutMs: opts.timeoutMs } : {})
}

export async function patchCompanyDna(body: Record<string, unknown>, opts?: { timeoutMs?: number }) {
  return authFetch<CompanyDnaWire>(BASE, {
    method: 'PATCH',
    body: JSON.stringify(body),
    ...(opts?.timeoutMs ? { timeoutMs: opts.timeoutMs } : {}),
  })
}

export async function postRegenerateDna() {
  return authFetch<{ job_id: string }>(`${BASE}/regenerate`, { method: 'POST' })
}

export async function fetchDnaJob(jobId: string) {
  return authFetch<Record<string, unknown>>(`${BASE}/jobs/${encodeURIComponent(jobId)}`)
}

export async function analyzeDnaFile(file: File) {
  const fd = new FormData()
  fd.set('file', file)
  return authFetch<{
    company_dna: CompanyDnaWire
    extracted_sections: string[]
    new_objections_found: number
    new_competitors_found?: number
    section_details?: Array<{
      section: string
      label: string
      snippet: string
      written_to: string
      card_id: string
      card_label: string
      applied: boolean
    }>
    uncategorized_note?: string | null
  }>(`${BASE}/analyze-file`, { method: 'POST', body: fd })
}

export async function addDnaText(text: string, label?: string) {
  return authFetch<CompanyDnaWire>(`${BASE}/add-text`, {
    method: 'POST',
    body: JSON.stringify({ text, label: label ?? null }),
  })
}

export async function addDnaUrl(url: string) {
  const trimmed = url.trim()
  return authFetch<CompanyDnaWire>(`${BASE}/add-url`, {
    method: 'POST',
    body: JSON.stringify({ url: trimmed }),
  })
}

export async function deleteDnaSource(sourceId: string) {
  return authFetch<CompanyDnaWire>(`${BASE}/sources/${encodeURIComponent(sourceId)}`, {
    method: 'DELETE',
  })
}

export async function fetchModuleSuggestions() {
  return authFetch<ModuleSuggestion[]>(`${BASE}/module-suggestions`)
}

export type LibraryCourseSuggestDetailsWire = {
  goal: string
  expectations: string
  selling_situations: string[]
  skill_focus: string[]
  /** Skill areas for this course's subject (Topics step options). */
  topics?: string[]
}

export async function postLibraryCourseSuggestDetails(body: {
  course_name: string
  audience?: string
  difficulty?: string
  fill_goal?: boolean
  fill_expectations?: boolean
  /** Uploaded docs / pasted notes for this course (primary source). */
  source_context?: string
  rag_session_id?: string | null
}) {
  return authFetch<LibraryCourseSuggestDetailsWire>(
    `${BASE}/library-course-wizard/suggest-details`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      timeoutMs: 45_000,
    },
  )
}

export type LibraryCourseImproveField = 'goal' | 'expectations' | 'notes'

export async function postLibraryCourseImproveField(body: {
  field: LibraryCourseImproveField
  text: string
  course_name?: string
  audience?: string
  difficulty?: string
  practice_format?: string
  selling_situations?: string[]
  skill_focus?: string[]
  topics?: string[]
  sibling_goal?: string
}) {
  return authFetch<{ improved: string; field: LibraryCourseImproveField }>(
    `${BASE}/library-course-wizard/improve-field`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      timeoutMs: 60_000,
    },
  )
}

export type LibraryLessonKeyPointWire = {
  id?: string
  text: string
  source?: string
  grounded?: boolean
}

export type LibraryLessonGuidedFormat = 'best_response' | 'diagnose' | 'next_step'
export type LibraryLessonOpenFormat = 'scenario_response' | 'free_response' | 'roleplay'
export type LibraryLessonCheckKind = 'mcq' | 'true_false' | 'ranking'

/** Planned learning sequence for one lesson (admin preview → generation). */
export type LibraryLessonPlanWire = {
  situation: string
  key_points: LibraryLessonKeyPointWire[]
  guided_format: LibraryLessonGuidedFormat
  open_format: LibraryLessonOpenFormat
  check_kinds: LibraryLessonCheckKind[]
}

export type LibraryCoursePlanLessonWire = {
  title: string
  type?: string
  duration_minutes?: number
  order?: number
  plan?: LibraryLessonPlanWire | null
}

export type LibraryCoursePlanModuleWire = {
  title: string
  description?: string
  lessons: LibraryCoursePlanLessonWire[]
}

export type LibraryCoursePlanOutlineWire = {
  course_title: string
  course_description: string
  modules: LibraryCoursePlanModuleWire[]
  course_count: number
  module_count: number
  lesson_count: number
  quiz_count: number
  cert_count: number
  expectations_echo?: string
}

export type LibraryLessonPreviewWire = {
  modules: LibraryCoursePlanModuleWire[]
  grounded_key_points: number
  total_key_points: number
}

/** Key points, situation and practice types per lesson, before full generation. */
export async function postLibraryCoursePreviewLessons(body: {
  modules: LibraryCoursePlanModuleWire[]
  wizard_brief?: string
  pasted_text?: string
  rag_session_id?: string | null
}) {
  return authFetch<LibraryLessonPreviewWire>(`${BASE}/library-course-wizard/preview-lessons`, {
    method: 'POST',
    body: JSON.stringify(body),
    timeoutMs: LIBRARY_PLAN_OUTLINE_TIMEOUT_MS,
  })
}

export async function postLibraryCoursePlanOutline(body: {
  wizard_brief: string
  course_title?: string
  extract_goals?: string[]
  audience?: string[]
  outcome?: string
  format?: string
  audience_type?: string
  team?: string
  difficulty?: string
  expectations?: string
  pasted_text?: string
  num_modules?: number
  lessons_per_module?: number
  duration_per_lesson?: number
  rag_session_id?: string | null
}) {
  const call = () =>
    authFetch<LibraryCoursePlanOutlineWire>(`${BASE}/library-course-wizard/plan-outline`, {
      method: 'POST',
      body: JSON.stringify(body),
      timeoutMs: LIBRARY_PLAN_OUTLINE_TIMEOUT_MS,
    })

  const retryable = (err: string | null | undefined, status: number) =>
    Boolean(
      err &&
        (/timed out|cancelled/i.test(err) ||
          status === 502 ||
          status === 503 ||
          status === 504 ||
          /failed with status 5\d\d/i.test(err)),
    )

  let res = await call()
  for (let attempt = 0; attempt < 2 && retryable(res.error, res.status); attempt++) {
    await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)))
    res = await call()
  }
  return res
}

/** Multipart: starts async job — poll with {@link fetchLibraryCourseJob}. */
export async function postStartLibraryCourseJob(formData: FormData) {
  return authFetch<{ job_id: string; course_id: string }>(
    `${BASE}/generate-library-course/start`,
    {
      method: 'POST',
      body: sanitizeLibraryCourseJobFormData(formData),
      timeoutMs: LIBRARY_COURSE_JOB_START_TIMEOUT_MS,
    },
  )
}

export async function fetchLibraryCourseJob(jobId: string) {
  return authFetch<LibraryCourseJobStatusWire>(
    `${BASE}/generate-library-course/jobs/${encodeURIComponent(jobId)}`,
    { timeoutMs: 25_000 },
  )
}

export type OnboardingGapFillEvalWire = {
  overall_pct: number;
  field_resolved: boolean;
  contribution_points: number;
  still_missing_for_courses: string[];
  brief_note: string;
};

export async function postOnboardingGapFillEvaluate(body: {
  field_id: string;
  field_label: string;
  submitted_content: string;
  previous_pct: number;
}) {
  return authFetch<OnboardingGapFillEvalWire>(`${BASE}/onboarding-gap-fill/evaluate`, {
    method: 'POST',
    body: JSON.stringify(body),
    timeoutMs: 90_000,
  });
}

export async function fetchProfileStrengthGaps() {
  return authFetch<ProfileStrengthGapsWire>(`${BASE}/profile-strength/gaps`)
}

export async function postProfileStrengthStep(body: ProfileStrengthStepRequestWire) {
  return authFetch<ProfileStrengthStepResponseWire>(`${BASE}/profile-strength/step`, {
    method: 'POST',
    body: JSON.stringify(body),
    timeoutMs: 90000,
  })
}

export async function postLibraryHatchWizardStep(body: LibraryHatchWizardStepRequestWire) {
  return authFetch<LibraryHatchWizardStepResponseWire>(`${BASE}/library-hatch-wizard/step`, {
    method: 'POST',
    body: JSON.stringify(body),
    timeoutMs: 90000,
  })
}

export async function postLibraryHatchWizardExtractDocument(file: File) {
  const fd = new FormData()
  fd.set('file', file)
  return authFetch<LibraryHatchWizardExtractResponseWire>(`${BASE}/library-hatch-wizard/extract-document`, {
    method: 'POST',
    body: fd,
    timeoutMs: 120000,
  })
}

export async function updateDnaSection(sectionKey: string, content: unknown) {
  return authFetch<CompanyDnaWire>(`${BASE}/section/${encodeURIComponent(sectionKey)}`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  })
}

export type RefreshDnaFromCrmResponseWire = {
  status: string
  timeline_days: number
  modules_marked_stale: number
  message: string
}

export type RefreshDnaFromCrmStatusWire = {
  status: string
  timeline_days: number
  modules_marked_stale: number
  modules_stale_remaining: number
  objections_found: number
  deals_analyzed: number
  updated_at?: string | null
  error?: string | null
}

export async function postRefreshDnaFromCrm(timelineDays = 90) {
  return authFetch<RefreshDnaFromCrmResponseWire>(`${BASE}/refresh-from-crm`, {
    method: 'POST',
    body: JSON.stringify({ timeline_days: timelineDays }),
    timeoutMs: 60000,
  })
}

export async function fetchRefreshDnaFromCrmStatus() {
  return authFetch<RefreshDnaFromCrmStatusWire>(`${BASE}/refresh-from-crm/status`)
}
