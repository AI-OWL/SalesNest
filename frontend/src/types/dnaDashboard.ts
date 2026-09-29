import type { CompanyDnaWire, HealthScores } from '@/types/companyDna'

/** Dashboard-specific gap row — drives Critical Gaps + Resolve routing. */
export type DnaGapResolveAction = 'url' | 'file' | 'crm' | 'pricing' | 'icp' | 'objections' | 'competitors'

export interface DnaGapItem {
  id: string
  title: string
  description: string
  priority: 'high' | 'medium' | 'low'
  resolveAction: DnaGapResolveAction
}

export type DnaValidationStatus = 'verified' | 'needs_check' | 'missing'

export interface DnaValidationRow {
  id: string
  label: string
  status: DnaValidationStatus
  detail?: string
}

/** Primary website / doc source shown on the Company Info card. */
export interface DnaSourceSummary {
  label: string
  url: string | null
  kind: 'url' | 'document' | 'crm' | 'none'
}

/**
 * Normalized view for the Company Information dashboard (maps from {@link CompanyDnaWire} or mock).
 */
export interface CompanyProfileView {
  score: number
  companyName: string
  industry: string | null
  profileOverview: string
  keywords: string[]
  primarySource: DnaSourceSummary
  validation: DnaValidationRow[]
  gaps: DnaGapItem[]
  /** Short coach lines (e.g. from admin brief) — kept out of the main gap list for clarity. */
  coachTips: string[]
  healthScores: HealthScores
  /** One-line preview when there is no URL/doc "primary source" yet. */
  intelSummary?: string
  lastUpdatedAt: string
}
