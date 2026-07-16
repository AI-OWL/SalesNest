import { cn } from '@/lib/utils'
import { editorInputClass } from '../adminEditorStyles'

export type CatalogBlockFormProps = {
  blockId: string
  content: Record<string, unknown>
  saving: boolean
  saved: boolean
  onSave: (content: Record<string, unknown>) => void | Promise<void>
  onDraftChange?: (content: Record<string, unknown>) => void
  onDirtyChange?: (dirty: boolean) => void
}

export const PERSONALITY_TYPES = ['driver', 'expressive', 'analytical', 'amiable'] as const
export type PersonalityType = (typeof PERSONALITY_TYPES)[number]

export const TENSION_LEVELS = ['low', 'medium', 'high', 'critical'] as const
export type TensionLevel = (typeof TENSION_LEVELS)[number]

export const PUSH_PAUSE = ['push', 'pause'] as const
export type PushPauseChoice = (typeof PUSH_PAUSE)[number]

export const CONVERSATION_MOVE_IDS = [
  'lead_data',
  'open_story',
  'ask_pitch',
  'match_pace',
  'give_control',
  'rapport',
  'vision',
  'challenge',
  'validate',
  'team',
  'proof',
  'time',
] as const
export type ConversationMoveId = (typeof CONVERSATION_MOVE_IDS)[number]

export const MOVE_ID_LABELS: Record<ConversationMoveId, string> = {
  lead_data: 'Lead with data',
  open_story: 'Open with story',
  ask_pitch: 'Ask before pitch',
  match_pace: 'Match pace',
  give_control: 'Give control',
  rapport: 'Build rapport',
  vision: 'Paint vision',
  challenge: 'Challenge',
  validate: 'Validate',
  team: 'Team / consensus',
  proof: 'Offer proof',
  time: 'Respect time',
}

export const DEFAULT_JUKEBOX_TRACKS: Array<{
  id: PersonalityType
  name: string
  vibe: string
  personalityType: PersonalityType
}> = [
  { id: 'driver', name: 'Direct Drive', vibe: 'Fast tempo, outcome first.', personalityType: 'driver' },
  {
    id: 'expressive',
    name: 'Spotlight FM',
    vibe: 'Story and vision before details.',
    personalityType: 'expressive',
  },
  {
    id: 'analytical',
    name: 'Precision Mode',
    vibe: 'Evidence, proof, no hype.',
    personalityType: 'analytical',
  },
  {
    id: 'amiable',
    name: 'Steady Groove',
    vibe: 'Warm, patient, low pressure.',
    personalityType: 'amiable',
  },
]

export const editorSelectClass = cn(
  editorInputClass,
  'cursor-pointer appearance-none pr-6',
  'bg-[color:var(--s2)] rounded-lg px-3 py-2 ring-1 ring-inset ring-[color:var(--line2)]',
  'focus:ring-[color:var(--blue)]',
)

export const editorHintClass = 'text-[12px] leading-relaxed text-[color:var(--t3)]'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

export function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return fallback
}

export function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback
}

export function isPersonalityType(value: unknown): value is PersonalityType {
  return typeof value === 'string' && (PERSONALITY_TYPES as readonly string[]).includes(value)
}

export function isTensionLevel(value: unknown): value is TensionLevel {
  return typeof value === 'string' && (TENSION_LEVELS as readonly string[]).includes(value)
}

export function isPushPause(value: unknown): value is PushPauseChoice {
  return typeof value === 'string' && (PUSH_PAUSE as readonly string[]).includes(value)
}

export function isConversationMoveId(value: unknown): value is ConversationMoveId {
  return typeof value === 'string' && (CONVERSATION_MOVE_IDS as readonly string[]).includes(value)
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(value)
}

export const CATALOG_STRUCTURED_FORM_TYPES = [
  'activity_personality_jukebox',
  'activity_push_or_pause',
  'activity_wire_tap',
  'arena_intro',
  'activity_iceberg_dig',
  'activity_conversation_mix',
  'situation_brief',
  'situation_brief_2',
  'arena_call',
  'arena_mentor',
] as const

export type CatalogStructuredFormType = (typeof CATALOG_STRUCTURED_FORM_TYPES)[number]

export function isCatalogStructuredFormType(blockType: string): blockType is CatalogStructuredFormType {
  return (CATALOG_STRUCTURED_FORM_TYPES as readonly string[]).includes(blockType)
}
