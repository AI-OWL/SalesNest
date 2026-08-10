import type { AssignedRep, LearningTrack, LibraryCourse, ModuleCategory, ModuleLesson, TrainingModule } from '@/types/module'
import { parseProgramTitleFromWizardBrief } from '@/lib/library/wizardBriefParse'

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

function inferCategoryFromWizardBrief(brief: string): ModuleCategory {
  const aud = brief.match(/^\s*-\s*Audience:\s*(.+)$/im)?.[1]?.toLowerCase() ?? ''
  const blob = brief.toLowerCase()
  const s = `${aud} ${blob}`
  if (/new\s*hire|onboarding|onboard|ramp|intern|green/i.test(s)) return 'new_hire'
  if (/enterprise|strategic|vp|cio/i.test(s)) return 'enterprise'
  if (/objection|pushback/i.test(s)) return 'objections'
  if (/clos(e|ing)/i.test(s)) return 'closing'
  if (/coach|manager|leader/i.test(s)) return 'coaching'
  if (/cold|prospect/i.test(s)) return 'cold_call'
  return 'custom'
}

const now = new Date().toISOString()

const seedReps: AssignedRep[] = []

const lessonsA: ModuleLesson[] = []

const seedModules: TrainingModule[] = []

function buildTracks(mods: TrainingModule[]): LearningTrack[] {
  const t1Mods = mods.filter((m) => ['m_ent_live', 'm_obj_review', 'm_close_live'].includes(m.id))
  const t2Mods = mods.filter((m) => ['m_nh_draft', 'm_cold_draft'].includes(m.id))
  const sumLessons = (ms: TrainingModule[]) => ms.reduce((a, m) => a + m.lesson_count, 0)
  const avgRep = (ms: TrainingModule[]) => {
    const reps = new Set<string>()
    let sum = 0
    let n = 0
    ms.forEach((m) => {
      m.assigned_reps.forEach((r) => {
        reps.add(r.id)
        sum += r.completion_pct
        n += 1
      })
    })
    const pct = n ? Math.round(sum / n) : 0
    return { assigned_rep_count: reps.size, avg_completion_pct: pct }
  }
  const a1 = avgRep(t1Mods)
  const a2 = avgRep(t2Mods)
  if (!mods.length) return []
  return [
    {
      id: 't1',
      name: 'Enterprise GTM core',
      description: 'Discovery through close for strategic accounts.',
      category: 'enterprise',
      modules: clone(t1Mods),
      assigned_rep_count: a1.assigned_rep_count,
      avg_completion_pct: a1.avg_completion_pct || 0,
    },
    {
      id: 't2',
      name: 'Ramp essentials',
      description: 'First two weeks for new reps.',
      category: 'new_hire',
      modules: clone(t2Mods),
      assigned_rep_count: a2.assigned_rep_count,
      avg_completion_pct: a2.avg_completion_pct || 0,
    },
  ]
}

let modulesState = clone(seedModules)
let tracksState = buildTracks(modulesState)

const seedCourses: LibraryCourse[] = []
let coursesState = clone(seedCourses)

function refreshTracks() {
  tracksState = buildTracks(modulesState)
}

function syncModuleCourseIdsFromCourses() {
  modulesState = modulesState.map((m) => {
    const host = coursesState.find((c) => c.module_ids.includes(m.id))
    return { ...m, course_id: host?.id ?? null }
  })
}

export function libraryGetModules(): TrainingModule[] {
  syncModuleCourseIdsFromCourses()
  return clone(modulesState)
}

export function libraryGetCourses(): LibraryCourse[] {
  syncModuleCourseIdsFromCourses()
  return clone(coursesState)
}

export function libraryGetTracks(): LearningTrack[] {
  return clone(tracksState)
}

export function libraryGetReps(): AssignedRep[] {
  return clone(seedReps)
}

export function librarySetModule(id: string, patch: Partial<TrainingModule>): TrainingModule | null {
  const i = modulesState.findIndex((m) => m.id === id)
  if (i < 0) return null
  modulesState[i] = {
    ...modulesState[i]!,
    ...patch,
    updated_at: new Date().toISOString(),
  }
  refreshTracks()
  syncModuleCourseIdsFromCourses()
  return clone(modulesState[i]!)
}

export function libraryDeleteModule(id: string): boolean {
  coursesState = coursesState.map((c) => ({
    ...c,
    module_ids: c.module_ids.filter((mid) => mid !== id),
    updated_at: new Date().toISOString(),
  }))
  const n = modulesState.filter((m) => m.id !== id)
  if (n.length === modulesState.length) return false
  modulesState = n
  refreshTracks()
  syncModuleCourseIdsFromCourses()
  return true
}

export function libraryAddModule(m: TrainingModule): void {
  modulesState = [{ ...m, course_id: m.course_id ?? null }, ...modulesState]
  refreshTracks()
  syncModuleCourseIdsFromCourses()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('library-modules-changed'))
  }
}

let idCounter = 100
function newId(prefix: string) {
  idCounter += 1
  return `${prefix}_${idCounter}`
}

export function libraryDuplicateModule(id: string): TrainingModule | null {
  const src = modulesState.find((m) => m.id === id)
  if (!src) return null
  const copy: TrainingModule = {
    ...clone(src),
    id: newId('m'),
    title: `${src.title} (copy)`,
    status: 'draft',
    assigned_reps: [],
    course_id: null,
    updated_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  }
  libraryAddModule(copy)
  return clone(copy)
}

export function libraryCreateFromDna(): TrainingModule {
  const m: TrainingModule = {
    id: newId('m'),
    title: 'DNA-generated practice module',
    description: 'Built from your saved company profile , refine lessons in the editor.',
    type_label: 'Hatch · DNA',
    category: 'custom',
    status: 'draft',
    lesson_count: 0,
    estimated_minutes: 0,
    lessons: [],
    assigned_reps: [],
    created_by: 'Hatch',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  libraryAddModule(m)
  return clone(m)
}

/** Async job completion , builds a draft module with sample lessons from flow payloads. */
export function libraryCreateGenerated(opts: { source: 'dna' | 'wizard' | 'file'; payload: unknown }): TrainingModule {
  const p = (opts.payload ?? {}) as Record<string, unknown>
  let title = 'Generated module'
  let description = 'Hatch drafted this module , review lessons and publish when ready.'
  let type_label = 'Hatch · Generated'

  if (opts.source === 'dna') {
    const skills = Array.isArray(p.skills) ? (p.skills as string[]) : []
    const audience = String(p.audience ?? 'reps')
    const skill0 = skills[0] ?? 'Core skills'
<<<<<<< HEAD
    title = `${skill0} , ${audience.replace(/_/g, ' ')}`
=======
    title = `${skill0}: ${audience.replace(/_/g, ' ')}`
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
    if (typeof p.extra_context === 'string' && p.extra_context.trim()) {
      description = `${description} ${p.extra_context.trim().slice(0, 200)}`
    }
    type_label = 'Hatch · DNA'
  } else if (opts.source === 'wizard') {
    const brief = String(p.library_hatch_wizard_brief ?? p.q1_who_and_goal ?? p.q1 ?? '').trim()
    const parsedTitle = parseProgramTitleFromWizardBrief(brief)
    const head = brief.slice(0, 88)
    title = parsedTitle || (head ? `${head}${head.length >= 88 ? '…' : ''}` : 'Wizard-generated module')
    const transcript = typeof p.wizard_transcript === 'string' ? p.wizard_transcript.trim() : ''
    if (transcript) {
      description = `${description} ${transcript.slice(0, 420)}${transcript.length > 420 ? '…' : ''}`
    }
    const cat = inferCategoryFromWizardBrief(brief)
    type_label = cat === 'custom' ? 'Hatch · Hatch' : `Hatch · Hatch · ${cat.replace(/_/g, ' ')}`
  } else {
    type_label = 'Hatch · Upload'
    const fn = typeof p.file_name === 'string' ? p.file_name : ''
    title = fn ? `From ${fn.replace(/\.[^/.]+$/, '')}` : 'Uploaded content module'
  }

  const lessons: ModuleLesson[] = [
    { id: newId('l'), title: 'Scenario warm-up', type: 'voice_drill', duration_minutes: 8, order: 0 },
    { id: newId('l'), title: 'Applied practice', type: 'ai_scored', duration_minutes: 14, order: 1 },
    { id: newId('l'), title: 'Read & reflect', type: 'reading', duration_minutes: 6, order: 2 },
  ]

  const now = new Date().toISOString()
  const wizardBrief = String(p.library_hatch_wizard_brief ?? p.q1_who_and_goal ?? p.q1 ?? '')
  const category: ModuleCategory =
    opts.source === 'wizard' ? inferCategoryFromWizardBrief(wizardBrief) : 'custom'
  const m: TrainingModule = {
    id: newId('m'),
    title,
    description,
    type_label,
    category,
    status: 'draft',
    lesson_count: lessons.length,
    estimated_minutes: lessons.reduce((a, l) => a + l.duration_minutes, 0),
    lessons,
    assigned_reps: [],
    created_by: 'Hatch',
    created_at: now,
    updated_at: now,
    ...(opts.source === 'dna'
      ? {
          built_from_dna_at: now,
          dna_stale: false,
        }
      : {}),
  }
  libraryAddModule(m)
  return clone(m)
}

export function libraryCreateManual(body: { title?: string; description?: string; category?: string }) {
  const m: TrainingModule = {
    id: newId('m'),
    title: body.title?.trim() || 'Untitled module',
    description: body.description?.trim() || '',
    type_label: 'Custom · Manual',
    category: (body.category as TrainingModule['category']) || 'custom',
    status: 'draft',
    lesson_count: 0,
    estimated_minutes: 0,
    lessons: [],
    assigned_reps: [],
    created_by: 'You',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  libraryAddModule(m)
  return clone(m)
}

export function libraryAssignModule(id: string, repIds: string[]): TrainingModule | null {
  const mod = modulesState.find((m) => m.id === id)
  if (!mod) return null
  const picked = seedReps.filter((r) => repIds.includes(r.id))
  return librarySetModule(id, { assigned_reps: picked })
}

export function libraryImportModules(imported: TrainingModule[]) {
  modulesState = [...imported.map((m) => ({ ...m, id: m.id || newId('m') })), ...modulesState]
  refreshTracks()
  syncModuleCourseIdsFromCourses()
}

export function libraryCreateCourse(body: { title?: string; description?: string }): LibraryCourse {
  const now = new Date().toISOString()
  const c: LibraryCourse = {
    id: newId('course'),
    title: body.title?.trim() || 'Untitled course',
    description: body.description?.trim() || '',
    module_ids: [],
    status: 'draft',
    created_at: now,
    updated_at: now,
  }
  coursesState = [c, ...coursesState]
  syncModuleCourseIdsFromCourses()
  return clone(c)
}

const LESSON_TYPES: ModuleLesson['type'][] = ['voice_drill', 'ai_scored', 'reading']

function normalizeLessonType(raw: string | undefined): ModuleLesson['type'] {
  const t = String(raw || '').trim()
  return LESSON_TYPES.includes(t as ModuleLesson['type']) ? (t as ModuleLesson['type']) : 'voice_drill'
}

/** Persist an AI outline as one library course plus ordered draft modules (mock store). */
export function libraryCreateCourseFromOutline(body: {
  course_title: string
  course_description?: string
  modules: {
    title: string
    description?: string
    lessons: { title: string; type?: string; duration_minutes?: number; order?: number }[]
  }[]
}): { course: LibraryCourse; modules: TrainingModule[] } {
  const now = new Date().toISOString()
  const courseId = newId('course')
  const created: TrainingModule[] = []

  for (const om of body.modules) {
    const lessons: ModuleLesson[] = (om.lessons || []).map((l, i) => ({
      id: newId('l'),
      title: (l.title || `Lesson ${i + 1}`).trim().slice(0, 200),
      type: normalizeLessonType(l.type),
      duration_minutes: Math.min(45, Math.max(3, Number(l.duration_minutes) || 8)),
      order: typeof l.order === 'number' ? l.order : i,
    }))
    if (lessons.length === 0) {
      lessons.push(
        { id: newId('l'), title: 'Practice warm-up', type: 'voice_drill', duration_minutes: 8, order: 0 },
        { id: newId('l'), title: 'Applied scenario', type: 'ai_scored', duration_minutes: 12, order: 1 },
      )
    }
    const est = lessons.reduce((a, x) => a + x.duration_minutes, 0)
    const m: TrainingModule = {
      id: newId('m'),
      title: (om.title || 'Module').trim().slice(0, 200),
      description: (om.description || '').trim().slice(0, 2000),
      type_label: 'Hatch · Course',
      category: 'custom',
      status: 'draft',
      lesson_count: lessons.length,
      estimated_minutes: est,
      lessons,
      assigned_reps: [],
      created_by: 'Hatch',
      created_at: now,
      updated_at: now,
      course_id: courseId,
    }
    created.push(m)
  }

  modulesState = [...created, ...modulesState]
  refreshTracks()

  const c: LibraryCourse = {
    id: courseId,
    title: (body.course_title || 'Generated course').trim().slice(0, 240),
    description: (body.course_description || '').trim().slice(0, 2000),
    module_ids: created.map((m) => m.id),
    status: 'draft',
    created_at: now,
    updated_at: now,
  }
  coursesState = [c, ...coursesState]
  syncModuleCourseIdsFromCourses()
  return { course: clone(c), modules: clone(created) }
}

export function libraryUpdateCourse(
  id: string,
  patch: Partial<Pick<LibraryCourse, 'title' | 'description' | 'status'>>,
): LibraryCourse | null {
  const i = coursesState.findIndex((c) => c.id === id)
  if (i < 0) return null
  coursesState[i] = {
    ...coursesState[i]!,
    ...patch,
    updated_at: new Date().toISOString(),
  }
  syncModuleCourseIdsFromCourses()
  return clone(coursesState[i]!)
}

export function libraryDeleteCourse(id: string): boolean {
  const c = coursesState.find((x) => x.id === id)
  if (!c) return false
  for (const mid of c.module_ids) {
    const idx = modulesState.findIndex((m) => m.id === mid)
    if (idx >= 0) {
      modulesState[idx] = { ...modulesState[idx]!, course_id: null, updated_at: new Date().toISOString() }
    }
  }
  coursesState = coursesState.filter((x) => x.id !== id)
  refreshTracks()
  syncModuleCourseIdsFromCourses()
  return true
}

export function libraryAttachModuleToCourse(courseId: string, moduleId: string): { course: LibraryCourse | null; module: TrainingModule | null } {
  if (!coursesState.some((c) => c.id === courseId) || !modulesState.some((m) => m.id === moduleId)) {
    return { course: null, module: null }
  }
  const now = new Date().toISOString()
  coursesState = coursesState.map((c) => {
    const without = c.module_ids.filter((mid) => mid !== moduleId)
    if (c.id === courseId) {
      return { ...c, module_ids: [...without, moduleId], updated_at: now }
    }
    return c.module_ids.includes(moduleId) ? { ...c, module_ids: without, updated_at: now } : c
  })
  syncModuleCourseIdsFromCourses()
  const course = coursesState.find((c) => c.id === courseId) ?? null
  const attachedModule = modulesState.find((m) => m.id === moduleId) ?? null
  return { course: course ? clone(course) : null, module: attachedModule ? clone(attachedModule) : null }
}
