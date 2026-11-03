import { humanizeDisplayList, humanizeDisplayText } from '@/lib/copy/humanize'

const TEXT_FIELDS = new Set([
  'wizard_brief',
  'course_title',
  'outcome',
  'audience_type',
  'team',
  'expectations',
  'pasted_text',
])

const JSON_LIST_FIELDS = new Set(['extract_goals', 'audience'])

function humanizeMultiline(text: string): string {
  return text.split('\n').map((line) => humanizeDisplayText(line)).join('\n')
}

/** Strip dash punctuation from Create course / library job FormData before POST. */
export function sanitizeLibraryCourseJobFormData(fd: FormData): FormData {
  const out = new FormData()
  for (const [key, value] of fd.entries()) {
    if (value instanceof File) {
      out.set(key, value)
      continue
    }
    const s = String(value)
    if (TEXT_FIELDS.has(key)) {
      out.set(
        key,
        key === 'wizard_brief' || key === 'pasted_text' ? humanizeMultiline(s) : humanizeDisplayText(s),
      )
      continue
    }
    if (JSON_LIST_FIELDS.has(key)) {
      try {
        const parsed: unknown = JSON.parse(s)
        if (Array.isArray(parsed)) {
          out.set(key, JSON.stringify(humanizeDisplayList(parsed.map(String))))
          continue
        }
      } catch {
        /* keep raw */
      }
    }
    out.set(key, s)
  }
  return out
}
