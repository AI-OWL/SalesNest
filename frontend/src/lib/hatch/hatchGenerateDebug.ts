import { lessonContentNeedsGeneration } from '@/features/hatch-course/lib/moduleContentComplete'

export const HATCH_GENERATE_LOG = '[hatch-generate]'

export function summarizeLessonContent(content: unknown): {
  needsGeneration: boolean
  type: string
  keys: string[]
  preview: string
} {
  if (content == null) {
    return { needsGeneration: true, type: 'null', keys: [], preview: '' }
  }
  if (typeof content !== 'object') {
    const text = String(content)
    return {
      needsGeneration: lessonContentNeedsGeneration(content),
      type: typeof content,
      keys: [],
      preview: text.slice(0, 120),
    }
  }
  const rec = content as Record<string, unknown>
  const keys = Object.keys(rec)
  const blob = JSON.stringify(rec)
  return {
    needsGeneration: lessonContentNeedsGeneration(content),
    type: Array.isArray(content) ? 'array' : 'object',
    keys,
    preview: blob.slice(0, 180),
  }
}

export function hatchGenerateLog(step: string, detail?: Record<string, unknown>): void {
  if (detail) {
    console.log(HATCH_GENERATE_LOG, step, detail)
  } else {
    console.log(HATCH_GENERATE_LOG, step)
  }
}
