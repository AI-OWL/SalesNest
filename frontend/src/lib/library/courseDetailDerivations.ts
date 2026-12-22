export type CourseDetailModule = {
  id: string
  title: string
  description?: string | null
  order_index: number
  status: string
  dna_stale?: boolean
  content_blocks?: { id: string; block_type: string; order_index: number; title?: string | null }[]
}

const MINUTES_BY_BLOCK: Record<string, number> = {
  intro: 3,
  read: 8,
  quiz: 6,
  lesson_sequence: 12,
  knowledge_check: 6,
  module_practice_call: 12,
  module_assessment: 15,
  module_assessment_report: 5,
  complete: 2,
  activity_wire_tap: 12,
  activity_push_or_pause: 12,
  activity_personality_jukebox: 12,
  activity_call_kill: 15,
  activity_signal_decoder: 18,
}

export function blockMinutes(blockType: string): number {
  const t = blockType.toLowerCase()
  if (MINUTES_BY_BLOCK[t]) return MINUTES_BY_BLOCK[t]
  if (t.startsWith('read_')) return 8
  if (t.startsWith('activity_')) return 12
  if (t.includes('quiz') || t.includes('assessment')) return 10
  if (t.includes('voice')) return 12
  return 5
}

/** Sum minutes from persisted lesson blocks only. */
export function sumActualLessonMinutes(modules: CourseDetailModule[]): number {
  let total = 0
  for (const m of modules) {
    for (const b of m.content_blocks ?? []) {
      total += blockMinutes(b.block_type)
    }
  }
  return total
}

/** Planned duration from module scaffolding when lessons are not generated yet. */
export function estimateScaffoldMinutes(modules: CourseDetailModule[]): number {
  if (modules.length === 0) return 0
  let total = 0
  for (const m of modules) {
    if ((m.content_blocks?.length ?? 0) === 0) total += 35
  }
  return Math.max(total, modules.length * 20)
}

/** @deprecated Prefer {@link resolveCourseDuration} for UI labels. */
export function estimateCourseMinutes(modules: CourseDetailModule[]): number {
  const lessons = countLessons(modules)
  if (lessons > 0) return sumActualLessonMinutes(modules)
  return estimateScaffoldMinutes(modules)
}

export function formatCourseDuration(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes} min total`
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return m > 0 ? `${h}h ${m}m total` : `${h}h total`
}

export function formatEstimatedDuration(totalMinutes: number): string {
  if (totalMinutes <= 0) return ''
  if (totalMinutes < 60) return `Est. ${totalMinutes} min`
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return m > 0 ? `Est. ${h}h ${m}m` : `Est. ${h}h`
}

export type CourseDurationInfo = {
  minutes: number
  isEstimate: boolean
  /** Compact header chip — hidden when null. */
  chipLabel: string | null
  /** Stat card value — hidden when null. */
  statValue: string | null
  statLabel: string
}

/**
 * Resolve course duration for UI without contradicting lesson counts.
 * - Lessons exist → actual total from blocks.
 * - No lessons → hide header chip; About stats may show scaffold estimate with "Est." prefix.
 */
export function resolveCourseDuration(modules: CourseDetailModule[]): CourseDurationInfo {
  const lessonCount = countLessons(modules)

  if (lessonCount > 0) {
    const minutes = sumActualLessonMinutes(modules)
    return {
      minutes,
      isEstimate: false,
      chipLabel: formatCourseDuration(minutes),
      statValue: formatCourseDuration(minutes).replace(' total', ''),
      statLabel: 'Duration',
    }
  }

  const scaffold = estimateScaffoldMinutes(modules)
  if (modules.length === 0 || scaffold <= 0) {
    return {
      minutes: 0,
      isEstimate: false,
      chipLabel: null,
      statValue: null,
      statLabel: 'Duration',
    }
  }

  const est = formatEstimatedDuration(scaffold)
  return {
    minutes: scaffold,
    isEstimate: true,
    chipLabel: null,
    statValue: est,
    statLabel: 'Est. duration',
  }
}

export function countLessons(modules: CourseDetailModule[]): number {
  return modules.reduce((n, m) => n + (m.content_blocks?.length ?? 0), 0)
}

export type CourseIncludes = {
  modules: number
  lessons: number
  rolePlays: number
  quizzes: number
  readings: number
  voiceCertifications: number
  assessments: number
}

export function deriveCourseIncludes(modules: CourseDetailModule[]): CourseIncludes {
  const out: CourseIncludes = {
    modules: modules.length,
    lessons: 0,
    rolePlays: 0,
    quizzes: 0,
    readings: 0,
    voiceCertifications: 0,
    assessments: 0,
  }
  for (const m of modules) {
    for (const b of m.content_blocks ?? []) {
      const t = b.block_type.toLowerCase()
      if (t === 'lesson_video') continue
      out.lessons += 1
      if (t.startsWith('activity_') || t === 'module_practice_call') out.rolePlays += 1
      if (t.includes('quiz') || t === 'knowledge_check') out.quizzes += 1
      if (t.startsWith('read') || t === 'lesson_sequence') out.readings += 1
      if (t.includes('module_assessment') && !t.includes('report')) out.assessments += 1
      if (t.includes('voice') || t === 'module_assessment') out.voiceCertifications += 1
    }
  }
  return out
}

export function deriveLearningOutcomes(modules: CourseDetailModule[]): string[] {
  const lines: string[] = []
  for (const m of modules) {
    const desc = (m.description || '').trim()
    if (desc.length > 12) {
      lines.push(desc.length > 160 ? `${desc.slice(0, 157)}…` : desc)
      continue
    }
    lines.push(`Complete ${m.title}. Lessons, practice, and certification checkpoints.`)
  }
  return lines.slice(0, 12)
}

export function relatedTopicTags(audience: string | null | undefined): string[] {
  const tags: string[] = ['Sales training', 'Training course']
  const a = (audience || '').trim()
  if (a === 'new_hire') tags.push('New hire ramp', 'Onboarding', 'Company Information')
  else if (a === 'experienced') tags.push('Experienced reps', 'Advanced skills')
  else if (a === 'manager') tags.push('Sales management', 'Coaching')
  else if (a) tags.push(a.replace(/_/g, ' '))
  return [...new Set(tags)].slice(0, 6)
}
