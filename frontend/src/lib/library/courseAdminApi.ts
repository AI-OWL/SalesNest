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

export async function planHatchModuleStructure(
  courseId: string,
  payload: { title: string; description: string; excludeModuleId?: string },
): Promise<{
  blockFlow: string[]
  previewLines: string[]
  rationale: string
  usedFallback: boolean
  siblingCount: number
  courseContextChars: number
  error: string | null
}> {
  const body: Record<string, unknown> = {
    title: payload.title,
    description: payload.description,
  }
  if (payload.excludeModuleId) body.exclude_module_id = payload.excludeModuleId
  const res = await authFetch<{
    block_flow: string[]
    preview_lines: string[]
    rationale: string
    used_fallback: boolean
    sibling_count: number
    course_context_chars: number
  }>(`/api/hatch/courses/${encodeURIComponent(courseId)}/modules/plan-structure`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
  if (res.error || !res.data) {
    return {
      blockFlow: [...DEFAULT_MODULE_BLOCK_FLOW],
      previewLines: [],
      rationale: '',
      usedFallback: true,
      siblingCount: 0,
      courseContextChars: 0,
      error: res.error ?? 'Could not preview module structure.',
    }
  }
  return {
    blockFlow: res.data.block_flow?.length ? res.data.block_flow : [...DEFAULT_MODULE_BLOCK_FLOW],
    previewLines: res.data.preview_lines ?? [],
    rationale: res.data.rationale ?? '',
    usedFallback: Boolean(res.data.used_fallback),
    siblingCount: res.data.sibling_count ?? 0,
    courseContextChars: res.data.course_context_chars ?? 0,
    error: null,
  }
}

export async function addHatchModule(
  courseId: string,
  payload: {
    title: string
    description?: string
    block_flow?: string[]
    module_metadata?: Record<string, unknown>
  },
): Promise<{ module: HatchModuleWire | null; error: string | null }> {
  const res = await authFetch<HatchModuleWire>(`/api/hatch/courses/${encodeURIComponent(courseId)}/modules`, {
    method: 'POST',
    body: JSON.stringify({
      title: payload.title,
      description: payload.description ?? null,
      block_flow: payload.block_flow ?? [...DEFAULT_MODULE_BLOCK_FLOW],
      status: 'draft',
      ...(payload.module_metadata ? { module_metadata: payload.module_metadata } : {}),
    }),
  })
  if (res.error || !res.data) return { module: null, error: res.error ?? 'Failed to add module' }
  return { module: res.data, error: null }
}

export async function generateHatchModuleContent(
  courseId: string,
  moduleId?: string,
): Promise<{ ok: boolean; message: string; error: string | null }> {
  const body: Record<string, unknown> = {}
  if (moduleId) body.module_id = moduleId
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
    if (!st.error && st.status === 'complete') return true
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

/** Poll until a module has lessons. For regenerate, pass previousBlockIds so we wait for a rewrite. */
export async function waitForModuleLessons(
  courseId: string,
  moduleId: string,
  opts?: {
    maxAttempts?: number
    intervalMs?: number
    /** When set (e.g. regenerate), wait until block ids differ from this snapshot. */
    previousBlockIds?: string[]
  },
): Promise<boolean> {
  const max = opts?.maxAttempts ?? 60
  const interval = opts?.intervalMs ?? 2000
  const previous = new Set(opts?.previousBlockIds ?? [])
  const requireRewrite = previous.size > 0

  for (let i = 0; i < max; i++) {
    const res = await authFetch<{
      modules?: { id: string; content_blocks?: { id: string }[] }[]
    }>(`/api/hatch/courses/${encodeURIComponent(courseId)}`)
    if (!res.error && res.data?.modules) {
      const mod = res.data.modules.find((m) => m.id === moduleId)
      const blocks = mod?.content_blocks ?? []
      if (blocks.length > 0) {
        if (!requireRewrite) return true
        const ids = blocks.map((b) => b.id)
        const rewritten =
          ids.length !== previous.size || ids.some((id) => !previous.has(id))
        if (rewritten) return true
      }
    }
    await new Promise((r) => setTimeout(r, interval))
  }
  return false
}
