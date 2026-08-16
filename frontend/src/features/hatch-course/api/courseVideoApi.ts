/**
 * Client for Hatch course video pipeline (admin).
 *
 * Module: startModuleVideo → poll getVideoJob
 * Course: startCourseVideos (missing modules) → poll getCourseVideoStatus
 */
import { api } from '@/lib/api/authFetch'

export type CourseVideoJob = {
  id: string
  organization_id: string
  course_id: string
  module_id: string
  status: string
  step_label?: string | null
  progress_pct: number
  error_detail?: string | null
  video_url?: string | null
  duration_seconds?: number | null
  scene_count?: number | null
  created_at: string
  updated_at: string
  completed_at?: string | null
}

export type StartModuleVideoResult = CourseVideoJob & {
  jobs?: CourseVideoJob[]
  enqueued?: number
}

export type CourseVideoStatus = {
  course_id: string
  modules_total: number
  modules_with_video: number
  modules_in_progress: number
  modules_missing_video: number
}

export type CourseVideoEnqueueResult = {
  course_id: string
  jobs: CourseVideoJob[]
  enqueued: number
  skipped: number
  failed: number
  modules_missing_video: number
}

/** Pipeline statuses that mean "still working" (must match API ACTIVE_STATUSES). */
export const COURSE_VIDEO_ACTIVE_STATUSES = new Set([
  'queued',
  'scripting',
  'narrating',
  'captioning',
  'composing',
  'rendering',
  'uploading',
])

const BASE = '/api/hatch/course-video'

export async function startModuleVideo(
  moduleId: string,
  opts: {
    force?: boolean
    sourceBlockId?: string | null
    blockId?: string | null
  } = {},
): Promise<StartModuleVideoResult> {
  const body: Record<string, unknown> = { force: opts.force ?? false }
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const source = opts.sourceBlockId?.trim()
  const block = opts.blockId?.trim()
  if (source && uuid.test(source)) body.source_block_id = source
  if (block && uuid.test(block)) body.block_id = block
  const { data, error, status } = await api.post<StartModuleVideoResult>(
    `${BASE}/modules/${moduleId}/videos`,
    body,
  )
  if (error || !data) {
    throw new Error(error || `Failed to start video job (${status})`)
  }
  return data
}

export async function getVideoJob(jobId: string): Promise<CourseVideoJob> {
  const { data, error, status } = await api.get<CourseVideoJob>(`${BASE}/videos/${jobId}`)
  if (error || !data) {
    throw new Error(error || `Video job fetch failed (${status})`)
  }
  return data
}

export async function listModuleVideos(moduleId: string): Promise<CourseVideoJob[]> {
  const { data, error, status } = await api.get<{ jobs: CourseVideoJob[] }>(
    `${BASE}/modules/${moduleId}/videos`,
  )
  if (error || !data) {
    throw new Error(error || `Video jobs list failed (${status})`)
  }
  return data.jobs ?? []
}

export async function getCourseVideoStatus(courseId: string): Promise<CourseVideoStatus> {
  const { data, error, status } = await api.get<CourseVideoStatus>(
    `${BASE}/courses/${courseId}/videos/status`,
  )
  if (error || !data) {
    throw new Error(error || `Course video status failed (${status})`)
  }
  return data
}

export async function startCourseVideos(
  courseId: string,
  opts: { force?: boolean; onlyMissing?: boolean } = {},
): Promise<CourseVideoEnqueueResult> {
  const { data, error, status } = await api.post<CourseVideoEnqueueResult>(
    `${BASE}/courses/${courseId}/videos`,
    {
      force: opts.force ?? false,
      only_missing: opts.onlyMissing ?? true,
    },
  )
  if (error || !data) {
    throw new Error(error || `Failed to start course videos (${status})`)
  }
  return data
}
