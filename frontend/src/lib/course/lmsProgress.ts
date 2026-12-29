import type { PlayerProgress, RoleplayAnalysis } from '@/lib/course-schema'

const EMPTY: PlayerProgress = {
  completedSteps: [],
  quizAnswers: {},
  quizSubmitted: {},
  unlockedAllDemo: false,
  checkedClosing: false,
  selectedTrimId: null,
  quizAttempt: {},
  knowledgePhase: {},
  applyAnswers: {},
  applySubmitted: {},
  scores: {},
  roleplayAnalysis: {},
}

function key(courseId: string) {
  return `sn.lms.progress.${courseId}`
}

function asRecord<T>(value: unknown): Record<string, T> {
  return value && typeof value === 'object' ? (value as Record<string, T>) : {}
}

export function emptyProgress(): PlayerProgress {
  return {
    ...EMPTY,
    completedSteps: [],
    quizAnswers: {},
    quizSubmitted: {},
    quizAttempt: {},
    knowledgePhase: {},
    applyAnswers: {},
    applySubmitted: {},
    scores: {},
    roleplayAnalysis: {},
  }
}

export function readLocalProgress(courseId: string): PlayerProgress {
  if (typeof window === 'undefined') return emptyProgress()
  try {
    const raw = window.localStorage.getItem(key(courseId))
    if (!raw) return emptyProgress()
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>
    return {
      completedSteps: Array.isArray(parsed.completedSteps) ? parsed.completedSteps.map(String) : [],
      quizAnswers: asRecord<number>(parsed.quizAnswers),
      quizSubmitted: asRecord<boolean>(parsed.quizSubmitted),
      unlockedAllDemo: Boolean(parsed.unlockedAllDemo),
      checkedClosing: Boolean(parsed.checkedClosing),
      selectedTrimId: parsed.selectedTrimId ? String(parsed.selectedTrimId) : null,
      quizAttempt: asRecord<number>(parsed.quizAttempt),
      knowledgePhase: asRecord<'quiz' | 'apply' | 'review'>(parsed.knowledgePhase),
      applyAnswers: asRecord<string>(parsed.applyAnswers),
      applySubmitted: asRecord<boolean>(parsed.applySubmitted),
      scores: asRecord<number>(parsed.scores),
      roleplayAnalysis: asRecord<RoleplayAnalysis>(parsed.roleplayAnalysis),
    }
  } catch {
    return emptyProgress()
  }
}

export function writeLocalProgress(courseId: string, progress: PlayerProgress) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(key(courseId), JSON.stringify(progress))
}

export function stepKey(moduleIndex: number, stepIndex: number) {
  return `m${moduleIndex}-s${stepIndex}`
}

export function scoreKey(moduleIndex: number, kind: 'quiz' | 'apply' | 'kc' | 'roleplay') {
  return `m${moduleIndex}-${kind}`
}

export function parseStoredScore(status: string): number | null {
  const match = /^s(\d{1,3})$/.exec(status)
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null
}
