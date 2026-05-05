import type { AssignedRep, LearningTrack, ModuleLesson, TrainingModule } from '@/types/module'

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

const now = new Date().toISOString()

const seedReps: AssignedRep[] = [
  { id: 'r1', name: 'Alex Rivera', initials: 'AR', completion_pct: 72 },
  { id: 'r2', name: 'Jordan Lee', initials: 'JL', completion_pct: 41 },
  { id: 'r3', name: 'Sam Patel', initials: 'SP', completion_pct: 88 },
  { id: 'r4', name: 'Taylor Kim', initials: 'TK', completion_pct: 15 },
]

const lessonsA: ModuleLesson[] = [
  { id: 'l1', title: 'Opener', type: 'voice_drill', duration_minutes: 8, order: 0 },
  { id: 'l2', title: 'Qualification', type: 'ai_scored', duration_minutes: 12, order: 1 },
]

const seedModules: TrainingModule[] = [
  {
    id: 'm_ent_live',
    title: 'Enterprise discovery',
    description: 'Multi-stakeholder discovery structure for complex buying committees.',
    type_label: 'AI · Guided',
    category: 'enterprise',
    status: 'live',
    lesson_count: 2,
    estimated_minutes: 45,
    lessons: clone(lessonsA),
    assigned_reps: [seedReps[0]!, seedReps[1]!, seedReps[2]!],
    created_by: 'Enablement',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'm_cold_draft',
    title: 'Cold call opener lab',
    description: 'Warm intro, pattern interrupt, and permission-based transitions.',
    type_label: 'Custom · Manual',
    category: 'cold_call',
    status: 'draft',
    lesson_count: 4,
    estimated_minutes: 28,
    lessons: [],
    assigned_reps: [],
    created_by: 'Manager',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'm_obj_review',
    title: 'Objection clinic: pricing',
    description: 'Reframe, validate, and isolate pricing objections without discounting reflex.',
    type_label: 'Custom · Manual',
    category: 'objections',
    status: 'in_review',
    lesson_count: 3,
    estimated_minutes: 22,
    lessons: [],
    assigned_reps: [seedReps[3]!],
    created_by: 'RevOps',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'm_close_live',
    title: 'Closing: trial close ladder',
    description: 'Micro-commitments through discovery to proposal without pressure.',
    type_label: 'AI · Wizard',
    category: 'closing',
    status: 'live',
    lesson_count: 5,
    estimated_minutes: 36,
    lessons: [],
    assigned_reps: [seedReps[0]!],
    created_by: 'Enablement',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'm_nh_draft',
    title: 'Week-one ramp basics',
    description: 'Product story, ICP, and first-call checklist for new hires.',
    type_label: 'Custom · Manual',
    category: 'new_hire',
    status: 'draft',
    lesson_count: 6,
    estimated_minutes: 55,
    lessons: [],
    assigned_reps: [],
    created_by: 'Onboarding',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'm_arch',
    title: 'Legacy pitch (deprecated)',
    description: 'Archived module kept for audit trail.',
    type_label: 'Custom · Manual',
    category: 'custom',
    status: 'archived',
    lesson_count: 1,
    estimated_minutes: 10,
    lessons: [],
    assigned_reps: [],
    created_by: 'Admin',
    created_at: now,
    updated_at: now,
  },
]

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
  return [
    {
      id: 't1',
      name: 'Enterprise GTM core',
      description: 'Discovery through close for strategic accounts.',
      category: 'enterprise',
      modules: clone(t1Mods),
      assigned_rep_count: a1.assigned_rep_count,
      avg_completion_pct: a1.avg_completion_pct || 62,
    },
    {
      id: 't2',
      name: 'Ramp essentials',
      description: 'First two weeks for new reps.',
      category: 'new_hire',
      modules: clone(t2Mods),
      assigned_rep_count: a2.assigned_rep_count,
      avg_completion_pct: a2.avg_completion_pct || 38,
    },
  ]
}

let modulesState = clone(seedModules)
let tracksState = buildTracks(modulesState)

function refreshTracks() {
  tracksState = buildTracks(modulesState)
}

export function libraryGetModules(): TrainingModule[] {
  return clone(modulesState)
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
  return clone(modulesState[i]!)
}

export function libraryDeleteModule(id: string): boolean {
  const n = modulesState.filter((m) => m.id !== id)
  if (n.length === modulesState.length) return false
  modulesState = n
  refreshTracks()
  return true
}

export function libraryAddModule(m: TrainingModule): void {
  modulesState = [m, ...modulesState]
  refreshTracks()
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
    description: 'Built from your saved company profile — refine lessons in the editor.',
    type_label: 'AI · DNA',
    category: 'custom',
    status: 'draft',
    lesson_count: 0,
    estimated_minutes: 0,
    lessons: [],
    assigned_reps: [],
    created_by: 'AI',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  libraryAddModule(m)
  return clone(m)
}

/** Async job completion — builds a draft module with sample lessons from flow payloads. */
export function libraryCreateGenerated(opts: { source: 'dna' | 'wizard' | 'file'; payload: unknown }): TrainingModule {
  const p = (opts.payload ?? {}) as Record<string, unknown>
  let title = 'Generated module'
  let description = 'AI drafted this module — review lessons and publish when ready.'
  let type_label = 'AI · Generated'

  if (opts.source === 'dna') {
    const skills = Array.isArray(p.skills) ? (p.skills as string[]) : []
    const audience = String(p.audience ?? 'reps')
    const skill0 = skills[0] ?? 'Core skills'
    title = `${skill0} — ${audience.replace(/_/g, ' ')}`
    if (typeof p.extra_context === 'string' && p.extra_context.trim()) {
      description = `${description} ${p.extra_context.trim().slice(0, 200)}`
    }
    type_label = 'AI · DNA'
  } else if (opts.source === 'wizard') {
    const q1 = String(p.q1_who_and_goal ?? p.q1 ?? '').trim().slice(0, 88)
    title = q1 ? `${q1}${q1.length >= 88 ? '…' : ''}` : 'Wizard-generated module'
    type_label = 'AI · Wizard'
  } else {
    type_label = 'AI · Upload'
    const fn = typeof p.file_name === 'string' ? p.file_name : ''
    title = fn ? `From ${fn.replace(/\.[^/.]+$/, '')}` : 'Uploaded content module'
  }

  const lessons: ModuleLesson[] = [
    { id: newId('l'), title: 'Scenario warm-up', type: 'voice_drill', duration_minutes: 8, order: 0 },
    { id: newId('l'), title: 'Applied practice', type: 'ai_scored', duration_minutes: 14, order: 1 },
    { id: newId('l'), title: 'Read & reflect', type: 'reading', duration_minutes: 6, order: 2 },
  ]

  const now = new Date().toISOString()
  const m: TrainingModule = {
    id: newId('m'),
    title,
    description,
    type_label,
    category: 'custom',
    status: 'draft',
    lesson_count: lessons.length,
    estimated_minutes: lessons.reduce((a, l) => a + l.duration_minutes, 0),
    lessons,
    assigned_reps: [],
    created_by: 'AI',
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
}
