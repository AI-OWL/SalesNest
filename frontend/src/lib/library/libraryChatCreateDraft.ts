import type { LibraryHatchWizardMessageWire } from '@/types/companyDna'
import type { HatchPendingUi } from '@/lib/library/hatchWizardTurns'

export const LIBRARY_CHAT_DRAFT_KEY = 'salesnest:library-chat-draft:v1'

export type LibraryChatDraftSurface = 'dna' | 'planning' | 'coach' | 'ready' | 'building' | 'review'

export type LibraryChatDraftBubble = { id: string; role: 'user' | 'assistant'; content: string }

export type LibraryChatDraftV1 = {
  v: 1
  savedAt: string
  surface: LibraryChatDraftSurface
  dnaIntroDone: boolean
  dnaRailStep: number
  bubbles: LibraryChatDraftBubble[]
  hatchMessages: LibraryHatchWizardMessageWire[]
  documentExcerpt: string
  moduleLength: 'short' | 'standard' | 'deep'
  pendingUi: HatchPendingUi | null
  selectedOptionIds: string[]
  scaleValue: number | null
  sufficient: boolean
  generationBrief: string
}

export function loadLibraryChatDraft(): LibraryChatDraftV1 | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(LIBRARY_CHAT_DRAFT_KEY)
    if (!raw) return null
    const j = JSON.parse(raw) as LibraryChatDraftV1
    if (j?.v !== 1 || !Array.isArray(j.bubbles) || !Array.isArray(j.hatchMessages)) return null
    if (j.surface === 'building') return null
    return j
  } catch {
    return null
  }
}

export function saveLibraryChatDraft(draft: LibraryChatDraftV1): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LIBRARY_CHAT_DRAFT_KEY, JSON.stringify(draft))
    window.dispatchEvent(new CustomEvent('library-chat-draft-changed'))
  } catch {
    /* quota */
  }
}

export function clearLibraryChatDraft(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(LIBRARY_CHAT_DRAFT_KEY)
    window.dispatchEvent(new CustomEvent('library-chat-draft-changed'))
  } catch {
    /* ignore */
  }
}

export function hasResumableLibraryChatDraft(): boolean {
  const d = loadLibraryChatDraft()
  if (!d) return false
  if (d.surface === 'dna' && d.hatchMessages.length === 0 && d.bubbles.length <= 2) return false
  return d.surface !== 'building'
}
