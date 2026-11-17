/** Field-specific Improve context templates for the create-course wizard. */

export type WizardImproveField = 'goal' | 'expectations' | 'notes'

export function buildImproveContext(
  field: WizardImproveField,
  meta: {
    courseName?: string
    audience?: string
    difficulty?: string
    companyName?: string
  },
): string {
  const course = (meta.courseName || '').trim() || '(untitled)'
  const audience = (meta.audience || '').trim() || '(not specified)'
  const difficulty = (meta.difficulty || 'standard').trim()
  const company = (meta.companyName || '').trim() || 'the company'

  if (field === 'goal') {
    return [
      'Field: course goal for a sales training LMS.',
      `Company: ${company}. Course: ${course}. Audience: ${audience}. Difficulty: ${difficulty}.`,
      'Rewrite as 1–2 clear sentences: what reps will be able to do after finishing.',
      'Be specific and measurable. No markdown. Do not invent product facts.',
      'Keep meaning; tighten clarity and punch.',
    ].join('\n')
  }

  if (field === 'expectations') {
    return [
      'Field: expected outcomes for a sales training course.',
      `Company: ${company}. Course: ${course}. Audience: ${audience}. Difficulty: ${difficulty}.`,
      'Rewrite as clean, informative outcomes reps should demonstrate on live calls.',
      'Prefer short clauses or 1–2 sentences. No markdown. No invented product claims.',
      'Keep meaning; make it concrete and scannable.',
    ].join('\n')
  }

  return [
    'Field: optional notes for course generation.',
    `Company: ${company}. Course: ${course}.`,
    'Tighten into clear admin notes the curriculum planner can use.',
    'No markdown. Do not invent facts not present in the text.',
  ].join('\n')
}
