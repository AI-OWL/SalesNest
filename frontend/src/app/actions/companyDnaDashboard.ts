'use server'

import { MOCK_COMPANY_PROFILE_VIEW } from '@/lib/dnaDashboard/mockCompanyProfile'
import type { CompanyProfileView } from '@/types/dnaDashboard'

/**
 * Simulated dashboard payload (~500ms) for loading-state QA or demos.
 * Production UI uses {@link buildCompanyProfileView} + TanStack Query on the client.
 */
export async function getCompanyDnaDashboardMock(): Promise<CompanyProfileView> {
  await new Promise((r) => setTimeout(r, 500))
  return { ...MOCK_COMPANY_PROFILE_VIEW, lastUpdatedAt: new Date().toISOString() }
}
