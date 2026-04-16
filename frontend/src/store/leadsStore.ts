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
  Persona,
  DetailedSessionScore,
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
import { createTrainingSession, scoreSession, getPracticeGrades, type PracticeGrade } from '@/features/training/api'
import { getLeadResearchUserMessage } from '@/features/leads/researchUserMessages'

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
  message: string | null
  progress: number // 0-100
}

interface CallSession {
  sessionId: string | null
  persona: Persona | null
  isCreating: boolean
  error: string | null
}

interface GradingState {
  isGrading: boolean
  isModalOpen: boolean
  scores: DetailedSessionScore | null
  error: string | null
}

interface LeadsState {
  // Data
  leads: Lead[]
  selectedLead: Lead | null
  scoutingReport: ScoutingReport | null
  practiceGrades: PracticeGrade[]
  selectedLeadIds: string[]

  // Loading states
  loading: boolean
  loadingReport: boolean
  importing: boolean

  // Research state
  researchProgress: ResearchProgress
  /** Which lead is currently receiving the streaming research session (panel + row UX). */
  researchingLeadId: string | null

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
  isPersonaSelectorOpen: boolean

  // Call session
  callSession: CallSession

  // Grading state
  grading: GradingState

  // Actions
  fetchLeads: (token: string) => Promise<void>
  selectLead: (lead: Lead | null, token: string) => Promise<void>
  fetchScoutingReport: (leadId: string, token: string) => Promise<void>
  fetchPracticeGrades: (leadId: string, token: string) => Promise<void>
  runResearch: (
    leadId: string,
    token: string,
    mode?: 'light' | 'deep',
    opts?: { forceRefresh?: boolean }
  ) => Promise<void>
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
  openPersonaSelector: () => void
  closePersonaSelector: () => void
  startCallWithPersona: (persona: Persona, userId: string, token: string) => Promise<void>
  endCall: () => void
  endCallAndGrade: (token: string) => Promise<void>
  closeGradingModal: () => void
  retryGrading: (token: string) => Promise<void>
  openImportModal: () => void
  closeImportModal: () => void
  clearError: () => void
  reset: () => void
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
  message: null,
  progress: 0,
}

const defaultCallSession: CallSession = {
  sessionId: null,
  persona: null,
  isCreating: false,
  error: null,
}

const defaultGrading: GradingState = {
  isGrading: false,
  isModalOpen: false,
  scores: null,
  error: null,
}

export const useLeadsStore = create<LeadsState>((set, get) => ({
  // Initial state
  leads: [],
  selectedLead: null,
  scoutingReport: null,
  practiceGrades: [],
  selectedLeadIds: [],
  loading: false,
  loadingReport: false,
  importing: false,
  researchProgress: defaultResearchProgress,
  researchingLeadId: null,
  error: null,
  reportError: null,
  filters: defaultFilters,
  pagination: defaultPagination,
  isPanelOpen: false,
  isCallActive: false,
  isImportModalOpen: false,
  isPersonaSelectorOpen: false,
  callSession: defaultCallSession,
  grading: defaultGrading,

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

  // Select a lead and fetch its scouting report and practice grades
  selectLead: async (lead: Lead | null, token: string) => {
    set({
      selectedLead: lead,
      scoutingReport: null,
      practiceGrades: [],
      reportError: null,
      isPanelOpen: lead !== null,
    })

    if (lead) {
      // Fetch both in parallel
      const promises: Promise<void>[] = [
        get().fetchPracticeGrades(lead.id, token),
      ]
      if (lead.has_scouting_report) {
        promises.push(get().fetchScoutingReport(lead.id, token))
      }
      await Promise.all(promises)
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

  // Fetch practice grades for a lead
  fetchPracticeGrades: async (leadId: string, token: string) => {
    try {
      const grades = await getPracticeGrades(leadId, { token })
      set({ practiceGrades: grades })
    } catch (error) {
      console.error('Failed to fetch practice grades:', error)
      set({ practiceGrades: [] })
    }
  },

  // Run research on a lead with progress streaming
  runResearch: async (leadId: string, token: string, mode?: 'light' | 'deep', opts?: { forceRefresh?: boolean }) => {
    const forceRefresh = Boolean(opts?.forceRefresh)
    console.log('[LeadsStore] runResearch called with leadId:', leadId, 'mode:', mode || 'light', 'forceRefresh:', forceRefresh)

    set({
      researchingLeadId: leadId,
      researchProgress: {
        isResearching: true,
        message: getLeadResearchUserMessage(0),
        progress: 0,
      },
      reportError: null,
    })

    let agentsCompleted = 0
    let totalAgents = 0

    try {
      console.log('[LeadsStore] Calling startResearch...')
      await startResearch(leadId, {
        token,
        mode: mode || 'light',
        forceRefresh,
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
              message: getLeadResearchUserMessage(progress),
              progress,
            },
          })
        },
        onComplete: async () => {
          console.log('[LeadsStore] onComplete called!')
          set({
            researchingLeadId: null,
            researchProgress: {
              isResearching: false,
              message: 'Research complete — your scouting report is ready.',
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
            researchingLeadId: null,
            researchProgress: defaultResearchProgress,
            reportError: errorMsg,
          })
        },
      })
    } catch (error) {
      set({
        researchingLeadId: null,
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

    const { deletedIds } = await deleteLeadsBulk(selectedLeadIds, { token })

    const { leads, selectedLead } = get()
    const idSet = new Set(deletedIds)
    set({
      leads: leads.filter(l => !idSet.has(l.id)),
      selectedLeadIds: selectedLeadIds.filter(id => !idSet.has(id)),
      selectedLead: selectedLead && idSet.has(selectedLead.id) ? null : selectedLead,
      isPanelOpen:
        selectedLead && idSet.has(selectedLead.id) ? false : get().isPanelOpen,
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
  closePanel: () => set({ isPanelOpen: false, isCallActive: false, isPersonaSelectorOpen: false }),

  // Persona selector controls
  openPersonaSelector: () => set({ isPersonaSelectorOpen: true }),
  closePersonaSelector: () => set({ isPersonaSelectorOpen: false }),

  // Start a call with selected persona
  startCallWithPersona: async (persona: Persona, userId: string, token: string) => {
    const { selectedLead } = get()
    if (!selectedLead) return

    set({
      isPersonaSelectorOpen: false,
      callSession: {
        ...defaultCallSession,
        persona,
        isCreating: true,
      },
    })

    try {
      // Create training session via API with lead_id for practice tracking
      const session = await createTrainingSession({
        user_id: userId,
        persona_id: persona.id,
        session_type: 'voice',
        lead_id: selectedLead.id,
      }, { token })

      set({
        isCallActive: true,
        callSession: {
          sessionId: session.id,
          persona,
          isCreating: false,
          error: null,
        },
      })
    } catch (error) {
      set({
        callSession: {
          sessionId: null,
          persona: null,
          isCreating: false,
          error: error instanceof Error ? error.message : 'Failed to create session',
        },
      })
    }
  },

  // End the call (simple close without grading)
  endCall: () => set({
    isCallActive: false,
    callSession: defaultCallSession,
  }),

  // End call and trigger AI grading
  endCallAndGrade: async (token: string) => {
    const { callSession } = get()
    const sessionId = callSession.sessionId

    // End the call first
    set({
      isCallActive: false,
      grading: {
        isGrading: true,
        isModalOpen: true,
        scores: null,
        error: null,
      },
    })

    if (!sessionId) {
      set({
        callSession: defaultCallSession,
        grading: {
          isGrading: false,
          isModalOpen: true,
          scores: null,
          error: 'No session to grade',
        },
      })
      return
    }

    try {
      // Wait for backend to finish saving transcript/audio
      // The backend needs time to disconnect from OpenAI, save transcript, and save audio
      await new Promise(resolve => setTimeout(resolve, 2500))

      // Score the session
      const scores = await scoreSession(sessionId, { token })

      // Refresh practice grades for the lead
      const { selectedLead } = get()
      if (selectedLead) {
        get().fetchPracticeGrades(selectedLead.id, token)
      }

      set({
        callSession: defaultCallSession,
        grading: {
          isGrading: false,
          isModalOpen: true,
          scores,
          error: null,
        },
      })
    } catch (error) {
      set({
        callSession: defaultCallSession,
        grading: {
          isGrading: false,
          isModalOpen: true,
          scores: null,
          error: error instanceof Error ? error.message : 'Failed to grade session',
        },
      })
    }
  },

  // Close grading modal
  closeGradingModal: () => set({
    grading: defaultGrading,
    callSession: defaultCallSession,
  }),

  // Retry grading if it failed
  retryGrading: async (token: string) => {
    const { callSession } = get()
    const sessionId = callSession.sessionId

    if (!sessionId) return

    set({
      grading: {
        ...get().grading,
        isGrading: true,
        error: null,
      },
    })

    try {
      const scores = await scoreSession(sessionId, { token })

      set({
        grading: {
          isGrading: false,
          isModalOpen: true,
          scores,
          error: null,
        },
      })
    } catch (error) {
      set({
        grading: {
          isGrading: false,
          isModalOpen: true,
          scores: null,
          error: error instanceof Error ? error.message : 'Failed to grade session',
        },
      })
    }
  },

  // Import modal controls
  openImportModal: () => set({ isImportModalOpen: true }),
  closeImportModal: () => set({ isImportModalOpen: false }),

  // Clear error
  clearError: () => set({ error: null, reportError: null }),

  reset: () => {
    set({
      leads: [],
      selectedLead: null,
      scoutingReport: null,
      practiceGrades: [],
      selectedLeadIds: [],
      loading: false,
      loadingReport: false,
      importing: false,
      researchProgress: defaultResearchProgress,
      researchingLeadId: null,
      error: null,
      reportError: null,
      filters: defaultFilters,
      pagination: defaultPagination,
      isPanelOpen: false,
      isCallActive: false,
      isImportModalOpen: false,
      isPersonaSelectorOpen: false,
      callSession: defaultCallSession,
      grading: defaultGrading,
    })
  },
}))
