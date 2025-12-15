/**
 * Leads Store
 *
 * Manages leads state, scouting reports, and panel interactions
 */

import { create } from 'zustand'
import type {
  Lead,
  LeadCreate,
  ScoutingReport,
  EnrichmentStatus,
} from '@/types'
import {
  getLeads,
  getLead,
  createLead,
  createLeadsBulk,
  deleteLead,
  deleteLeadsBulk,
  getScoutingReport,
  startResearch,
  type ResearchProgressEvent,
} from '@/features/leads/api'

interface LeadsFilters {
  search: string
  status: EnrichmentStatus | 'all'
  sortBy: 'name' | 'company' | 'created_at'
  sortOrder: 'asc' | 'desc'
}

interface Pagination {
  page: number
  perPage: number
  total: number
}

interface ResearchProgress {
  isResearching: boolean
  currentAgent: string | null
  message: string | null
  progress: number // 0-100
}

interface LeadsState {
  // Data
  leads: Lead[]
  selectedLead: Lead | null
  scoutingReport: ScoutingReport | null
  selectedLeadIds: string[]

  // Loading states
  loading: boolean
  loadingReport: boolean
  importing: boolean

  // Research state
  researchProgress: ResearchProgress

  // Error states
  error: string | null
  reportError: string | null

  // Filters & Pagination
  filters: LeadsFilters
  pagination: Pagination

  // UI State
  isPanelOpen: boolean
  isCallActive: boolean
  isImportModalOpen: boolean

  // Actions
  fetchLeads: (token: string) => Promise<void>
  selectLead: (lead: Lead | null, token: string) => Promise<void>
  fetchScoutingReport: (leadId: string, token: string) => Promise<void>
  runResearch: (leadId: string, token: string) => Promise<void>
  createLead: (data: LeadCreate, token: string) => Promise<Lead>
  importLeads: (leads: LeadCreate[], token: string) => Promise<{ created: number; failed: number }>
  deleteLead: (leadId: string, token: string) => Promise<void>
  deleteSelectedLeads: (token: string) => Promise<void>
  toggleLeadSelection: (leadId: string) => void
  selectAllLeads: () => void
  clearSelection: () => void
  setFilters: (filters: Partial<LeadsFilters>) => void
  setPage: (page: number) => void
  setPerPage: (perPage: number) => void
  openPanel: () => void
  closePanel: () => void
  startCall: () => void
  endCall: () => void
  openImportModal: () => void
  closeImportModal: () => void
  clearError: () => void
}

const defaultFilters: LeadsFilters = {
  search: '',
  status: 'all',
  sortBy: 'created_at',
  sortOrder: 'desc',
}

const defaultPagination: Pagination = {
  page: 1,
  perPage: 20,
  total: 0,
}

const defaultResearchProgress: ResearchProgress = {
  isResearching: false,
  currentAgent: null,
  message: null,
  progress: 0,
}

export const useLeadsStore = create<LeadsState>((set, get) => ({
  // Initial state
  leads: [],
  selectedLead: null,
  scoutingReport: null,
  selectedLeadIds: [],
  loading: false,
  loadingReport: false,
  importing: false,
  researchProgress: defaultResearchProgress,
  error: null,
  reportError: null,
  filters: defaultFilters,
  pagination: defaultPagination,
  isPanelOpen: false,
  isCallActive: false,
  isImportModalOpen: false,

  // Fetch leads with current filters
  fetchLeads: async (token: string) => {
    const { filters, pagination } = get()

    set({ loading: true, error: null })

    try {
      const response = await getLeads({
        token,
        page: pagination.page,
        perPage: pagination.perPage,
        status: filters.status === 'all' ? undefined : filters.status,
      })

      // Apply client-side search filter
      let filteredLeads = response.leads
      if (filters.search) {
        const search = filters.search.toLowerCase()
        filteredLeads = filteredLeads.filter(lead =>
          lead.full_name.toLowerCase().includes(search) ||
          lead.email?.toLowerCase().includes(search) ||
          lead.company_name?.toLowerCase().includes(search)
        )
      }

      // Apply client-side sorting
      filteredLeads.sort((a, b) => {
        let comparison = 0
        switch (filters.sortBy) {
          case 'name':
            comparison = a.full_name.localeCompare(b.full_name)
            break
          case 'company':
            comparison = (a.company_name || '').localeCompare(b.company_name || '')
            break
          case 'created_at':
            comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            break
        }
        return filters.sortOrder === 'asc' ? comparison : -comparison
      })

      set({
        leads: filteredLeads,
        pagination: {
          ...pagination,
          total: response.total,
        },
        loading: false,
      })
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch leads',
        loading: false,
      })
    }
  },

  // Select a lead and fetch its scouting report
  selectLead: async (lead: Lead | null, token: string) => {
    set({
      selectedLead: lead,
      scoutingReport: null,
      reportError: null,
      isPanelOpen: lead !== null,
    })

    if (lead && lead.has_scouting_report) {
      await get().fetchScoutingReport(lead.id, token)
    }
  },

  // Fetch scouting report for a lead
  fetchScoutingReport: async (leadId: string, token: string) => {
    set({ loadingReport: true, reportError: null })

    try {
      const report = await getScoutingReport(leadId, { token })
      set({ scoutingReport: report, loadingReport: false })
    } catch (error) {
      set({
        reportError: error instanceof Error ? error.message : 'Failed to fetch report',
        loadingReport: false,
      })
    }
  },

  // Run research on a lead with progress streaming
  runResearch: async (leadId: string, token: string) => {
    set({
      researchProgress: {
        isResearching: true,
        currentAgent: null,
        message: 'Starting research...',
        progress: 0,
      },
      reportError: null,
    })

    let agentsCompleted = 0
    let totalAgents = 0

    try {
      await startResearch(leadId, {
        token,
        onProgress: (event: ResearchProgressEvent) => {
          console.log('[LeadsStore] onProgress called:', event.type, event.message)

          // Track agents for progress calculation
          if (event.type === 'plan' && event.data?.agents) {
            totalAgents = (event.data.agents as unknown[]).length
            console.log('[LeadsStore] Plan received, total agents:', totalAgents)
          }
          if (event.type === 'agent_complete') {
            agentsCompleted++
            console.log('[LeadsStore] Agent complete, count:', agentsCompleted)
          }

          // Calculate progress percentage
          const progress = totalAgents > 0
            ? Math.round((agentsCompleted / totalAgents) * 100)
            : 0

          console.log('[LeadsStore] Updating progress:', progress)
          set({
            researchProgress: {
              isResearching: true,
              currentAgent: event.agent || null,
              message: event.message || null,
              progress,
            },
          })
        },
        onComplete: async () => {
          console.log('[LeadsStore] onComplete called!')
          set({
            researchProgress: {
              isResearching: false,
              currentAgent: null,
              message: 'Research complete!',
              progress: 100,
            },
          })

          // Fetch the completed scouting report
          await get().fetchScoutingReport(leadId, token)

          // Update the lead in the list to show has_scouting_report
          const { leads, selectedLead } = get()
          const updatedLeads = leads.map(lead =>
            lead.id === leadId
              ? { ...lead, has_scouting_report: true, enrichment_status: 'completed' as const }
              : lead
          )
          set({
            leads: updatedLeads,
            selectedLead: selectedLead?.id === leadId
              ? { ...selectedLead, has_scouting_report: true, enrichment_status: 'completed' as const }
              : selectedLead,
          })

          // Clear progress after a moment
          setTimeout(() => {
            set({ researchProgress: defaultResearchProgress })
          }, 3000)
        },
        onError: (errorMsg: string) => {
          console.log('[LeadsStore] onError called:', errorMsg)
          set({
            researchProgress: defaultResearchProgress,
            reportError: errorMsg,
          })
        },
      })
    } catch (error) {
      set({
        researchProgress: defaultResearchProgress,
        reportError: error instanceof Error ? error.message : 'Research failed',
      })
    }
  },

  // Create a new lead
  createLead: async (data: LeadCreate, token: string) => {
    const newLead = await createLead(data, { token })
    const { leads } = get()
    set({ leads: [newLead, ...leads] })
    return newLead
  },

  // Import leads from CSV
  importLeads: async (leadsData: LeadCreate[], token: string) => {
    set({ importing: true, error: null })

    try {
      const result = await createLeadsBulk(leadsData, { token })

      // Refresh leads list after import
      await get().fetchLeads(token)

      set({ importing: false, isImportModalOpen: false })
      return result
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to import leads',
        importing: false,
      })
      return { created: 0, failed: leadsData.length }
    }
  },

  // Delete a single lead
  deleteLead: async (leadId: string, token: string) => {
    await deleteLead(leadId, { token })

    const { leads, selectedLead } = get()
    set({
      leads: leads.filter(l => l.id !== leadId),
      selectedLead: selectedLead?.id === leadId ? null : selectedLead,
      isPanelOpen: selectedLead?.id === leadId ? false : get().isPanelOpen,
    })
  },

  // Delete all selected leads
  deleteSelectedLeads: async (token: string) => {
    const { selectedLeadIds } = get()

    if (selectedLeadIds.length === 0) return

    await deleteLeadsBulk(selectedLeadIds, { token })

    const { leads, selectedLead } = get()
    set({
      leads: leads.filter(l => !selectedLeadIds.includes(l.id)),
      selectedLeadIds: [],
      selectedLead: selectedLeadIds.includes(selectedLead?.id || '') ? null : selectedLead,
      isPanelOpen: selectedLeadIds.includes(selectedLead?.id || '') ? false : get().isPanelOpen,
    })
  },

  // Toggle lead selection for bulk actions
  toggleLeadSelection: (leadId: string) => {
    const { selectedLeadIds } = get()
    if (selectedLeadIds.includes(leadId)) {
      set({ selectedLeadIds: selectedLeadIds.filter(id => id !== leadId) })
    } else {
      set({ selectedLeadIds: [...selectedLeadIds, leadId] })
    }
  },

  // Select all leads
  selectAllLeads: () => {
    const { leads } = get()
    set({ selectedLeadIds: leads.map(l => l.id) })
  },

  // Clear selection
  clearSelection: () => {
    set({ selectedLeadIds: [] })
  },

  // Update filters
  setFilters: (newFilters: Partial<LeadsFilters>) => {
    set(state => ({
      filters: { ...state.filters, ...newFilters },
      pagination: { ...state.pagination, page: 1 }, // Reset to first page on filter change
    }))
  },

  // Set current page
  setPage: (page: number) => {
    set(state => ({
      pagination: { ...state.pagination, page },
    }))
  },

  // Set items per page
  setPerPage: (perPage: number) => {
    set(state => ({
      pagination: { ...state.pagination, perPage, page: 1 },
    }))
  },

  // Panel controls
  openPanel: () => set({ isPanelOpen: true }),
  closePanel: () => set({ isPanelOpen: false, isCallActive: false }),

  // Call controls
  startCall: () => set({ isCallActive: true }),
  endCall: () => set({ isCallActive: false }),

  // Import modal controls
  openImportModal: () => set({ isImportModalOpen: true }),
  closeImportModal: () => set({ isImportModalOpen: false }),

  // Clear error
  clearError: () => set({ error: null, reportError: null }),
}))
