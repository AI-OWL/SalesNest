/** Map API / job errors to clear copy for course generation UI. */

const DEFAULT_MESSAGE =
  "Generation didn't complete. This is on our side, not your setup — try again, and contact support if it keeps failing."

export function humanizeCourseGenerationError(raw?: string | null): string {
  const msg = (raw ?? '').trim()
  if (!msg) return DEFAULT_MESSAGE

  const lower = msg.toLowerCase()

  if (
    lower.includes("no module named 'hatch'") ||
    lower.includes('no module named "hatch"') ||
    (lower.includes('internal server error') && lower.includes('hatch'))
  ) {
    return (
      'Lesson content could not be generated because the AI content engine is not available. ' +
      'Your course outline may still be in the Library — go back to courses to check, open the draft to retry lessons, or try again after restarting the API.'
    )
  }

  if (lower.includes('add a bit more context')) {
    return (
      'We need more material to design this course. Add wizard notes, upload a file, or complete Company Information (product, ICP, objections), then try again.'
    )
  }

  if (lower.includes('openai') && (lower.includes('key') || lower.includes('api'))) {
    return 'AI generation is temporarily unavailable. Try again in a few minutes or contact your administrator.'
  }

  if (lower.includes('lesson content') || lower.includes('modules without lessons')) {
    return msg
  }

  if (msg.length > 320) return `${msg.slice(0, 317)}…`
  return msg
}
