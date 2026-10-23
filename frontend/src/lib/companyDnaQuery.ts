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

/** Shared React Query options — one cache entry for sidebar, DNA page, and prefetch. */
export function companyDnaWorkspaceQueryOptions() {
  return {
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
    refetchOnMount: false as const,
    refetchOnWindowFocus: false,
    refetchInterval: (query: { state: { data?: CompanyDnaWire | undefined } }) =>
      query.state.data?.crm_refresh_status === 'pending' ? 5_000 : false,
  }
}

export function companyDnaSuggestionsQueryOptions(enabled = true) {
  return {
    queryKey: companyDnaQueryKeys.suggestions,
    queryFn: async (): Promise<ModuleSuggestion[]> => {
      try {
        return await loadModuleSuggestions()
      } catch {
        return []
      }
    },
    enabled,
    staleTime: companyDnaStaleMs,
    refetchOnMount: false as const,
    refetchOnWindowFocus: false,
  }
}

export async function loadCompanyDnaWire(): Promise<CompanyDnaWire> {
  const r = await fetchCompanyDna()
  if (r.error || !r.data) throw new Error(r.error || 'Failed to load Company Information')
  return r.data
}

/** Module ideas + readiness (same source as Company Information dashboard) — server derives blockers from health scores. */
export async function loadModuleSuggestions(): Promise<ModuleSuggestion[]> {
  const r = await fetchModuleSuggestions()
  if (r.error || !r.data) throw new Error(r.error || 'Failed to load module suggestions')
  return r.data
}
