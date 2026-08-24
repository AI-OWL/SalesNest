import { authFetch } from '@/lib/api/authFetch'

/** Default Hatch block shell for a new custom module (7 steps). */
export const DEFAULT_MODULE_BLOCK_FLOW = [
  'intro',
  'read',
  'quiz',
  'activity_so_what',
  'module_assessment',
  'module_assessment_report',
  'complete',
] as const

export type HatchModuleWire = {
  id: string
  title: string
  description?: string | null
  order_index: number
  status: string
  content_blocks?: {
    id: string
    block_type: string
    order_index: number
    title?: string | null
  }[]
}

export async function restoreHatchCourseToDraft(
  courseId: string,
): Promise<{ ok: boolean; error: string | null }> {
  const res = await authFetch(`/api/hatch/courses/${encodeURIComponent(courseId)}/restore`, {
    method: 'POST',
  })
  if (res.error) return { ok: false, error: res.error }
  return { ok: true, error: null }
}

export async function addHatchModule(
  courseId: string,
  payload: {
    title: string
    description?: string
    block_flow?: string[]
  },
): Promise<{ module: HatchModuleWire | null; error: string | null }> {
  const res = await authFetch<HatchModuleWire>(`/api/hatch/courses/${encodeURIComponent(courseId)}/modules`, {
    method: 'POST',
    body: JSON.stringify({
      title: payload.title,
      description: payload.description ?? null,
      block_flow: payload.block_flow ?? [...DEFAULT_MODULE_BLOCK_FLOW],
      status: 'draft',
    }),
  })
  if (res.error || !res.data) return { module: null, error: res.error ?? 'Failed to add module' }
  return { module: res.data, error: null }
}

export async function generateHatchModuleContent(
  courseId: string,
  moduleId?: string,
  opts?: { includeVideos?: boolean },
): Promise<{ ok: boolean; message: string; error: string | null }> {
  const body: Record<string, unknown> = {}
  if (moduleId) body.module_id = moduleId
  if (opts?.includeVideos === false) body.include_videos = false
  const res = await authFetch<{ status?: string; message?: string }>(
    `/api/hatch/courses/${encodeURIComponent(courseId)}/generate-content`,
    {
      method: 'POST',
      body: JSON.stringify(body),
      timeoutMs: 120_000,
    },
  )
  if (res.error) return { ok: false, message: '', error: res.error }
  return {
    ok: true,
    message: res.data?.message ?? 'Generation started',
    error: null,
  }
}

export async function pollHatchGenerationStatus(courseId: string): Promise<{
  status: 'complete' | 'generating'
  modulesReady: number
  totalModules: number
  percent: number
  error: string | null
}> {
  const res = await authFetch<{
    status: string
    modules_ready: number
    total_modules: number
    percent: number
  }>(`/api/hatch/courses/${encodeURIComponent(courseId)}/generate-content/status`)
  if (res.error || !res.data) {
    return { status: 'generating', modulesReady: 0, totalModules: 0, percent: 0, error: res.error ?? null }
  }
  return {
    status: res.data.status === 'complete' ? 'complete' : 'generating',
    modulesReady: res.data.modules_ready,
    totalModules: res.data.total_modules,
    percent: res.data.percent,
    error: null,
  }
}

export async function waitForHatchGeneration(
  courseId: string,
  opts?: { maxAttempts?: number; intervalMs?: number },
): Promise<boolean> {
  const max = opts?.maxAttempts ?? 90
  const interval = opts?.intervalMs ?? 2000
  for (let i = 0; i < max; i++) {
    const st = await pollHatchGenerationStatus(courseId)
    if (st.error) return false
    if (st.status === 'complete') return true
    await new Promise((r) => setTimeout(r, interval))
  }
  return false
}

export async function saveLessonAdminContext(
  moduleId: string,
  blockId: string,
  existingContent: unknown,
  notes: string,
): Promise<{ error: string | null }> {
  const base =
    typeof existingContent === 'object' && existingContent !== null && !Array.isArray(existingContent)
      ? { ...(existingContent as Record<string, unknown>) }
      : {}
  const content = {
    ...base,
    library_admin_context: notes.trim() || null,
  }
  const res = await authFetch<{ id: string }>(
    `/api/hatch/courses/modules/${encodeURIComponent(moduleId)}/blocks/${encodeURIComponent(blockId)}`,
    { method: 'PUT', body: JSON.stringify({ content }) },
  )
  if (res.error) return { error: res.error }
  return { error: null }
}

export async function generateHatchBlockContent(
  courseId: string,
  moduleId: string,
  blockId: string,
): Promise<{ ok: boolean; error: string | null }> {
  const res = await authFetch<{ status?: string }>(
    `/api/hatch/courses/${encodeURIComponent(courseId)}/generate-content`,
    {
      method: 'POST',
      body: JSON.stringify({ module_id: moduleId, block_id: blockId }),
      timeoutMs: 120_000,
    },
  )
  if (res.error) return { ok: false, error: res.error }
  return { ok: true, error: null }
}

/** Poll until a single module has at least one content block (for per-module Generate). */
export async function waitForModuleLessons(
  courseId: string,
  moduleId: string,
  opts?: { maxAttempts?: number; intervalMs?: number },
): Promise<boolean> {
  const max = opts?.maxAttempts ?? 60
  const interval = opts?.intervalMs ?? 2000
  for (let i = 0; i < max; i++) {
    const res = await authFetch<{
      modules?: { id: string; content_blocks?: { id: string }[] }[]
    }>(`/api/hatch/courses/${encodeURIComponent(courseId)}`)
    if (!res.error && res.data?.modules) {
      const mod = res.data.modules.find((m) => m.id === moduleId)
      if (mod && (mod.content_blocks?.length ?? 0) > 0) return true
    }
    await new Promise((r) => setTimeout(r, interval))
  }
  return false
}
