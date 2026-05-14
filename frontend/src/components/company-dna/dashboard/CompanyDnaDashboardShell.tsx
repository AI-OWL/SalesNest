'use client'

/**
 * CompanyDnaDashboardShell
 *
 * The shell header is now rendered inline inside CompanyDnaPageClient
 * as part of the right rail. This file exports only the types so other
 * imports don't break.
 */
import type { CompanyDnaWire } from '@/types/companyDna'

type DnaSourceTab = 'url' | 'file' | 'crm'

export type ModuleProgressInfo = {
  overallScore: number
  threshold: number
  sourceTotal: number
  needSourcesForIdeas: number
  suggestionReady: number
  suggestionTotal: number
}

export type CompanyDnaDashboardShellProps = {
  dna: CompanyDnaWire | null
  isLoading: boolean
  showBack: boolean
  onBack: () => void
  moduleProgress: ModuleProgressInfo | null
  onRefresh: () => void
  openSourceModal: (tab: DnaSourceTab, opts?: { fileSubview?: 'upload' | 'paste' }) => void
  onOpenRegenerate: () => void
  onOpenProfileReview?: () => void
  playbookReady?: boolean
}

export function CompanyDnaDashboardShell(_props: CompanyDnaDashboardShellProps) {
  return null
}