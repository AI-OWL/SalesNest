/**
 * Client for Hatch course video pipeline (admin).
 *
 * Flow: startModuleVideo → poll getVideoJob until succeeded|failed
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

const BASE = '/api/hatch/course-video'

export async function startModuleVideo(
  moduleId: string,
  force = false,
): Promise<CourseVideoJob> {
  const { data, error, status } = await api.post<CourseVideoJob>(
    `${BASE}/modules/${moduleId}/videos`,
    { force },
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
