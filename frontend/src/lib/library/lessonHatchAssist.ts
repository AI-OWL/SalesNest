import { authFetch } from '@/lib/api/authFetch'

export type HatchAssistMode = 'ask' | 'rewrite' | 'insert'

export async function lessonHatchAssist(
  courseId: string,
  moduleId: string,
  blockId: string,
  payload: {
    mode: HatchAssistMode
    selectedText: string
    message?: string
    save?: boolean
  },
): Promise<{
  answer?: string
  content?: Record<string, unknown>
  summary?: string
  saved?: boolean
  error: string | null
}> {
  const res = await authFetch<{
    mode: string
    answer?: string
    content?: Record<string, unknown>
    summary?: string
    saved?: boolean
  }>(
    `/api/hatch/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/blocks/${encodeURIComponent(blockId)}/hatch-assist`,
    {
      method: 'POST',
      body: JSON.stringify({
        mode: payload.mode,
        selected_text: payload.selectedText,
        message: payload.message ?? '',
        save: payload.save ?? true,
      }),
      timeoutMs: 120_000,
    },
  )
  if (res.error || !res.data) {
    return { error: res.error ?? 'Hatch request failed' }
  }
  return {
    answer: res.data.answer,
    content: res.data.content,
    summary: res.data.summary,
    saved: res.data.saved,
    error: null,
  }
}

export async function updateLessonBlockContent(
  moduleId: string,
  blockId: string,
  content: Record<string, unknown>,
): Promise<{ error: string | null }> {
  const res = await authFetch<{ id: string }>(
    `/api/hatch/courses/modules/${encodeURIComponent(moduleId)}/blocks/${encodeURIComponent(blockId)}`,
    { method: 'PUT', body: JSON.stringify({ content }) },
  )
  return { error: res.error ?? null }
}
