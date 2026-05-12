import { fetchCompanyDna, fetchModuleSuggestions } from '@/lib/api/companyDna'
import { queryStale } from '@/lib/reactQuery/queryDefaults'
import type { CompanyDnaWire, ModuleSuggestion } from '@/types/companyDna'

export const companyDnaQueryKeys = {
  all: ['company-dna'] as const,
  /** Single workspace DNA payload — shared by the DNA page and workspace cards. */
  workspace: ['company-dna', 'workspace'] as const,
  suggestions: ['company-dna', 'suggestions'] as const,
}

export const companyDnaStaleMs = queryStale.reference

export async function loadCompanyDnaWire(): Promise<CompanyDnaWire> {
  const r = await fetchCompanyDna()
  if (r.error || !r.data) throw new Error(r.error || 'Failed to load Company DNA')
  return r.data
}

/** Module ideas + readiness (same source as Company DNA dashboard) — server derives blockers from health scores. */
export async function loadModuleSuggestions(): Promise<ModuleSuggestion[]> {
  const r = await fetchModuleSuggestions()
  if (r.error || !r.data) throw new Error(r.error || 'Failed to load module suggestions')
  return r.data
}
