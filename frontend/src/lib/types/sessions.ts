export type SessionStatus = 'completed' | 'in_progress' | 'needs_review'
export type MomentType = 'strength' | 'improve'
export type InsightType = 'strength' | 'improve'

export interface SkillScores {
  pitchFlow: number
  objections: number
  discovery: number
  closing: number
  competitor: number
}

export interface SessionMoment {
  id: string
  type: MomentType
  text: string
  timestamp: string
}

export interface AIInsight {
  id: string
  type: InsightType
  text: string
}

export interface SessionRep {
  id: string
  name: string
  initials: string
  avatarColor: string
}

export interface Session {
  id: string
  rep: SessionRep
  moduleTitle: string
  moduleId: string
  score: number
  scoreDelta: number
  trendData: number[]
  durationMins: number
  /** ISO 8601 , serializable from RSC */
  completedAt: string
  status: SessionStatus
  skills: SkillScores
  aiInsights: AIInsight[]
  keyMoments: SessionMoment[]
}

export interface SessionsPageMetrics {
  totalSessions: number
  totalThisWeek: number
  avgScore: number | null
  avgScoreDelta: number | null
  avgDurationMins: number | null
  /** Distinct reps with at least one scored session &lt; 60 this calendar week */
  needsCoaching: number
  /** Distinct reps represented in `sessions` (for metric card copy) */
  repCount: number
}

export interface SessionsPageData {
  metrics: SessionsPageMetrics
  sessions: Session[]
}
