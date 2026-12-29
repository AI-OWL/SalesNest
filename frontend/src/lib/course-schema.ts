import { z } from 'zod'

export const LAB_IDS = [
  'yoy_compare',
  'exterior_3d_viewer',
  'powertrain_mpg',
  'interior_gallery',
  'infotainment_toggle',
  'safety_explorer',
  'trim_matrix',
  'competitor_matrix',
  'objection_accordion',
  'emi_calculator',
] as const

export type LabId = (typeof LAB_IDS)[number]

export const STEP_LABELS = ['Lesson Content', 'Talk Track', 'Interactive Lab', 'Knowledge Check', 'Role Play'] as const

export const OBJECTION_LEVELS = ['easy', 'medium', 'hard', 'hardcore'] as const
export type ObjectionLevel = (typeof OBJECTION_LEVELS)[number]

export const quizQuestionSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  choices: z.array(z.string()).min(2),
  correctIndex: z.number().int().nonnegative(),
  explanation: z.string(),
})

export const highlightCardSchema = z.object({
  title: z.string(),
  body: z.string(),
  unverified: z.boolean().optional(),
  kind: z.enum(['change', 'spec', 'rule']).optional(),
  then: z.string().optional(),
  now: z.string().optional(),
  appliesTo: z.string().optional(),
})

export const talkObjectionSchema = z.object({
  question: z.string(),
  insight: z.string(),
  sayThis: z.string(),
})

export const matchItemSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  answer: z.string(),
})

export const blankItemSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  answer: z.string(),
  bank: z.array(z.string()).min(2),
})

export const roleplayPromptSchema = z.object({
  title: z.string(),
  persona: z.string(),
  openingLine: z.string(),
  goal: z.string(),
  objections: z.array(z.string()).default([]),
})

export const playerStepSchema = z.object({
  index: z.number().int().min(0).max(4),
  label: z.string(),
  heading: z.string(),
  summary: z.string(),
  highlights: z.array(highlightCardSchema).default([]),
  talkTrack: z.string().optional(),
  talkObjections: z.array(talkObjectionSchema).optional(),
  talkObjectionLevels: z
    .object({
      easy: z.array(talkObjectionSchema),
      medium: z.array(talkObjectionSchema),
      hard: z.array(talkObjectionSchema),
      hardcore: z.array(talkObjectionSchema),
    })
    .optional(),
  labId: z.enum(LAB_IDS).optional(),
  questions: z.array(quizQuestionSchema).optional(),
  questionBank: z.array(quizQuestionSchema).optional(),
  matches: z.array(matchItemSchema).optional(),
  blanks: z.array(blankItemSchema).optional(),
  roleplay: roleplayPromptSchema.optional(),
})

export const playerModuleSchema = z.object({
  id: z.string(),
  index: z.number().int().min(1).max(40),
  title: z.string(),
  objective: z.string(),
  durationMinutes: z.number(),
  labId: z.enum(LAB_IDS),
  sourceLessonIds: z.array(z.string()),
  steps: z.array(playerStepSchema).length(5),
})

export const playerCourseSchema = z.object({
  id: z.string(),
  title: z.string(),
  brand: z.string(),
  model: z.string(),
  year: z.number().nullable(),
  status: z.enum(['draft', 'verified', 'upcoming_unverified']),
  disclosure: z.string().nullable(),
  sourceDomain: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  syncedAt: z.string().nullable(),
  verifiedSpecs: z.boolean(),
  glbUrl: z.string().nullable(),
  heroImageUrl: z.string().nullable(),
  specs: z
    .array(
      z.object({
        label: z.string(),
        value: z.string(),
        kind: z.enum(['price', 'mpg', 'power', 'screen']),
      }),
    )
    .default([]),
  modules: z.array(playerModuleSchema).min(1).max(40),
  capstone: z
    .object({
      questions: z.array(quizQuestionSchema),
      roleplay: z.object({
        title: z.string(),
        persona: z.string(),
        openingLine: z.string(),
        goal: z.string(),
      }),
    })
    .optional(),
})

export type QuizQuestion = z.infer<typeof quizQuestionSchema>
export type HighlightCard = z.infer<typeof highlightCardSchema>
export type TalkObjection = z.infer<typeof talkObjectionSchema>
export type MatchItem = z.infer<typeof matchItemSchema>
export type BlankItem = z.infer<typeof blankItemSchema>
export type RoleplayPrompt = z.infer<typeof roleplayPromptSchema>
export type PlayerStep = z.infer<typeof playerStepSchema>
export type PlayerModule = z.infer<typeof playerModuleSchema>
export type PlayerCourse = z.infer<typeof playerCourseSchema>

export type RoleplayAnalysis = {
  score: number
  passed: boolean
  feedback: string
  scores: Record<string, number>
  violations: string[]
}

export type PlayerProgress = {
  completedSteps: string[]
  quizAnswers: Record<string, number>
  quizSubmitted: Record<string, boolean>
  unlockedAllDemo: boolean
  checkedClosing: boolean
  selectedTrimId: string | null
  quizAttempt: Record<string, number>
  knowledgePhase: Record<string, 'quiz' | 'apply' | 'review'>
  applyAnswers: Record<string, string>
  applySubmitted: Record<string, boolean>
  scores: Record<string, number>
  roleplayAnalysis: Record<string, RoleplayAnalysis>
}
