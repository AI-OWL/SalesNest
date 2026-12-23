export type BlueprintStatus = 'draft' | 'verified' | 'upcoming_unverified'
export type RepMode = 'new_hire' | 'existing_rep'
export type FlashcardCategory = 'spec' | 'trap' | 'policy' | 'competitor'
export type PracticeChannel = 'walk_in' | 'phone' | 'sms' | 'voice_roleplay'
export type PhotoAngle = 'exterior' | 'interior' | 'detail' | 'engine'
export type SrsRating = 'again' | 'hard' | 'good' | 'easy'
export type PlayerTab = 'learn' | 'photo' | 'podcast' | 'flashcards' | 'test' | 'practice'

export interface GroundingSource {
  id: string
  kind: 'policy' | 'internal_doc' | 'web_spec' | 'photo' | 'disclosure'
  title: string
  excerpt: string
  policyId?: string | null
  effectiveDate?: string | null
  sourceUrl?: string | null
  verifiedAt?: string | null
  status?: string | null
}

export interface PhotoHotspot {
  id: string
  xPct: number
  yPct: number
  label: string
  benefit: string
  policyRef?: string | null
  angle?: PhotoAngle | null
}

export interface VisualExplorer {
  exteriorUrl?: string | null
  interiorUrl?: string | null
  detailUrl?: string | null
  engineUrl?: string | null
  sourceUrl?: string | null
  verifiedAt?: string | null
  caption?: string | null
  hotspots: PhotoHotspot[]
  vinFallback: string
}

export interface PodcastBrief {
  title: string
  audioUrl?: string | null
  scriptSegments: string[]
}

export interface FlashcardSrs {
  reps: number
  intervalDays: number
  easeFactor: number
  dueAt: string
}

export interface FlashcardItem {
  id: string
  front: string
  back: string
  category: FlashcardCategory
  policyRef?: string | null
  srs: FlashcardSrs
}

export interface TestItem {
  id: string
  prompt: string
  choices: string[]
  correctIndex: number
  explanation: string
  policyRef?: string | null
}

export interface LessonTest {
  passScore: number
  questions: TestItem[]
}

export interface RubricWeights {
  factAccuracy: number
  benefitMapping: number
  suitability: number
  clarity: number
  objectionHandling: number
}

export interface PracticeConfig {
  channel: PracticeChannel
  persona: string
  openingLine: string
  guardrails: string[]
  criticalFailRules: string[]
  rubricWeights: RubricWeights
  policyRefs: string[]
}

export interface LearnBlock {
  headline: string
  body: string
  keyPoints: string[]
  guidedHints: string[]
  citations: string[]
}

export interface ExplainerItem {
  topic: string
  title: string
  techTerm: string
  plainTalk: string
  customerLine: string
}

export interface WatchLink {
  title: string
  url: string
  videoId: string
  source: string
  why: string
  topics?: string[]
}

export interface FaqItem {
  kind: 'faq' | 'objection'
  question: string
  answer: string
  sayThis?: string | null
}

export interface CourseLesson {
  id: string
  title: string
  durationMinutes: number
  repModes: RepMode[]
  learn: LearnBlock
  visualExplorer?: VisualExplorer | null
  podcastBrief: PodcastBrief
  flashcards: FlashcardItem[]
  test: LessonTest
  practice: PracticeConfig
  explainers?: ExplainerItem[]
  watchLinks?: WatchLink[]
  faqs?: FaqItem[]
}

export interface CourseModule {
  id: string
  code: string
  title: string
  objective: string
  skillTags: string[]
  lessons: CourseLesson[]
}

export interface SpacedReinforcementItem {
  id: string
  lessonId: string
  flashcardIds: string[]
  offsetDays: number
  dueAt: string
  kind: 'plus_1_2d' | 'plus_7d' | 'plus_14_21d'
}

export interface VehicleTrim {
  id?: string
  name: string
  msrp?: number | null
  priorMsrp?: number | null
  powertrain?: string | null
  mpg?: string | null
  priorMpg?: string | null
  seating?: string | null
  wheels?: string | null
  priorWheels?: string | null
  screen?: string | null
  priorScreen?: string | null
  notes?: string | null
  features?: string[]
  notIncluded?: string[]
  sayThis?: string | null
  yearChanges?: string[]
}

export interface YearCompareChange {
  title: string
  detail: string
  appliesTo?: string | null
}

export interface YearCompare {
  currentYear: number
  priorYear: number
  verifiedAt?: string | null
  sourceUrls?: string[]
  lineupChanges: YearCompareChange[]
}

export interface CourseBlueprint {
  id: string
  tenantId: string
  vehicleQuery: string
  modelYear?: number | null
  make?: string | null
  model?: string | null
  status: BlueprintStatus
  policyVaultVersion: string
  groundingSources: GroundingSource[]
  modules: CourseModule[]
  spacedReinforcement: SpacedReinforcementItem[]
  disclosure?: string | null
  trims?: VehicleTrim[]
  yearCompare?: YearCompare | null
  watchLinks?: WatchLink[]
}

export const DEFAULT_RUBRIC_WEIGHTS: RubricWeights = {
  factAccuracy: 30,
  benefitMapping: 25,
  suitability: 20,
  clarity: 15,
  objectionHandling: 10,
}
