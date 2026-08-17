import { SALES_RAMP_READ_SCREEN_TYPES } from '@/features/hatch-course-rooms/screenFlow/salesRampReadTypes'
import { normalizeBlockContentForEditor } from '@/features/hatch-course-rooms/adapter'
import { blockLabel, BLOCK_TYPE_LABELS, stepSummary } from './moduleStepLabels'

/** Short pill label shown on each step row (covers all blockKind categories + fallbacks). */
export type StepPillCategory =
  | 'Intro'
  | 'Read'
  | 'Quiz'
  | 'Practice'
  | 'Certification'
  | 'Brief'
  | 'Call'
  | 'Checkpoint'
  | 'Complete'
  | 'Step'

const PILL_CLASS: Record<StepPillCategory, string> = {
  Intro: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-[color:var(--bb)]',
  Read: 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-[color:var(--line2)]',
  Quiz: 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]',
  Practice: 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-[color:var(--bb)]/60',
  Certification: 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]',
  Brief: 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-[color:var(--line2)]',
  Call: 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-[color:var(--line2)]',
  Checkpoint: 'bg-[color:var(--at)] text-[color:var(--a)] ring-[color:var(--ab)]',
  Complete: 'bg-[color:var(--s2)] text-[color:var(--t3)] ring-[color:var(--line2)]',
  Step: 'bg-[color:var(--s2)] text-[color:var(--t3)] ring-[color:var(--line2)]',
}

function kindToPillCategory(blockType: string): StepPillCategory {
  const t = blockType.toLowerCase()
  if (t === 'intro' || t === 'module_intro') return 'Intro'
  if (t === 'lesson_video') return 'Read'
  if (t === 'complete' || t === 'reflection' || t === 'debrief') return 'Complete'
  if (t.includes('quiz') || t === 'inline_quiz' || t === 'checkpoint') return 'Quiz'
  if (t.includes('assessment')) return 'Certification'
  if (t.startsWith('activity_')) return 'Practice'
  if (t.startsWith('read') || t === 'reading' || t === 'concept') return 'Read'
  if (t.startsWith('situation_brief') || t === 'arena_intro') return 'Brief'
  if (t === 'arena_call' || t === 'inline_call' || t === 'roleplay') return 'Call'
  if (t.startsWith('note_') || t.startsWith('checkpoint_')) return 'Checkpoint'
  return 'Step'
}

export function getStepTypePill(blockType: string): { category: StepPillCategory; className: string } {
  const category = kindToPillCategory(blockType)
  return { category, className: PILL_CLASS[category] }
}

/** Types creators can add from the editor (union of catalog labels + sales ramp reads + manual add list). */
const MANUAL_ADD_TYPES = [
  'intro',
  'lesson_video',
  'read',
  'quiz',
  'complete',
  'activity_so_what',
  'activity_pitch_judge',
  'activity_signal_decoder',
  'activity_call_kill',
  'activity_objection_autopsy',
  'activity_qualification_funnel',
  'activity_linkedin_autopsy',
  'activity_personality_jukebox',
  'activity_iceberg_dig',
  'activity_push_or_pause',
  'activity_wire_tap',
  'activity_conversation_mix',
  'read_personality_types',
  'note_icp_verify',
  'note_personality_adapt',
  'arena_intro',
  'situation_brief',
  'situation_brief_2',
  'arena_call',
  'arena_mentor',
  'module_assessment',
  'module_assessment_report',
  'read_company_who_we_are',
  'read_company_examples',
  'read_company_mission_values',
  'read_role_understanding',
  'read_icp_prospect',
  'read_pitch_structure',
] as const

const ACTIVITY_ADD_LABELS: Record<string, string> = {
  activity_so_what: 'Feature-to-value practice',
  activity_pitch_judge: 'Pitch judge',
  activity_signal_decoder: 'Signal decoder',
  activity_call_kill: 'Call decision practice',
  activity_objection_autopsy: 'Objection autopsy',
  activity_qualification_funnel: 'Qualification funnel',
  activity_linkedin_autopsy: 'LinkedIn profile autopsy',
  activity_personality_jukebox: 'Personality jukebox',
  activity_iceberg_dig: 'Iceberg discovery',
  activity_push_or_pause: 'Push or pause',
  activity_wire_tap: 'Conversation wiretap',
  activity_conversation_mix: 'Conversation mix',
}

function buildAddStepTypes(): { type: string; label: string; category: StepPillCategory }[] {
  const seen = new Set<string>()
  const rows: { type: string; label: string; category: StepPillCategory }[] = []

  const push = (type: string) => {
    const key = type.trim()
    if (!key || seen.has(key)) return
    seen.add(key)
    rows.push({
      type: key,
      label: ACTIVITY_ADD_LABELS[key] ?? BLOCK_TYPE_LABELS[key] ?? blockLabel(key),
      category: getStepTypePill(key).category,
    })
  }

  for (const t of MANUAL_ADD_TYPES) push(t)
  for (const t of Object.keys(BLOCK_TYPE_LABELS)) push(t)
  for (const t of SALES_RAMP_READ_SCREEN_TYPES) push(t)

  const order: StepPillCategory[] = [
    'Intro',
    'Read',
    'Quiz',
    'Practice',
    'Brief',
    'Call',
    'Certification',
    'Checkpoint',
    'Complete',
    'Step',
  ]
  rows.sort((a, b) => {
    const ai = order.indexOf(a.category)
    const bi = order.indexOf(b.category)
    if (ai !== bi) return ai - bi
    return a.label.localeCompare(b.label)
  })
  return rows
}

export const MODULE_EDITOR_ADD_STEP_TYPES = buildAddStepTypes()

export type AddStepGroup = {
  label: string
  items: typeof MODULE_EDITOR_ADD_STEP_TYPES
}

const ADD_STEP_GROUP_ORDER = [
  'Lesson types',
  'Quiz',
  'Activities',
  'Simulations',
  'Checkpoints',
  'Completion',
  'Other',
] as const

function addStepGroup(type: string): (typeof ADD_STEP_GROUP_ORDER)[number] {
  if (type === 'intro' || type === 'read' || type.startsWith('read_')) return 'Lesson types'
  if (type === 'quiz' || type.includes('quiz')) return 'Quiz'
  if (type.startsWith('activity_')) return 'Activities'
  if (type.startsWith('arena_') || type.startsWith('situation_brief')) return 'Simulations'
  if (type.startsWith('note_') || type.includes('assessment')) return 'Checkpoints'
  if (type === 'complete') return 'Completion'
  return 'Other'
}

export const MODULE_EDITOR_ADD_STEP_GROUPS: AddStepGroup[] = ADD_STEP_GROUP_ORDER.map(
  (label) => ({
    label,
    items: MODULE_EDITOR_ADD_STEP_TYPES.filter((item) => addStepGroup(item.type) === label),
  }),
).filter((group) => group.items.length > 0)

export function stepDisplayTitle(content: unknown, blockType: string): string {
  const normalized = normalizeBlockContentForEditor(blockType, content)
  const summary = stepSummary(normalized, blockType)
  if (summary && summary !== blockLabel(blockType)) return summary
  return blockLabel(blockType)
}
