'use client'

/**
 * Leads Management Page
 *
 * Gmail-style leads table with right-side panel for scouting reports
 * and floating draggable window for voice calls
 */

import { useEffect, useCallback, useState } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import {
  LeadsTable,
  ScoutingReportPanel,
  CSVImportModal,
  PersonaSelector,
  FloatingCallWindow,
  GradingResultsModal,
} from '@/features/leads/components'
import { useLeadsStore } from '@/store/leadsStore'
import { useVoiceSessionStore } from '@/store/voiceSessionStore'
import { useAuthStore } from '@/store/authStore'
import { getAuthToken } from '@/lib/api'
import { Lead, Persona } from '@/types'
import { cn } from '@/lib/utils'

export default function LeadsPage() {
  const { getToken, user } = useAuthStore()
  const [authToken, setAuthToken] = useState<string | null>(null)

  // Fetch auth token on mount and keep it updated
  useEffect(() => {
    const fetchToken = async () => {
      const token = await getAuthToken()
      setAuthToken(token)
    }
    fetchToken()
  }, [user]) // Re-fetch when user changes

  const {
    selectedLead,
    scoutingReport,
    practiceGrades,
    loadingReport,
    reportError,
    isPanelOpen,
    isCallActive,
    isImportModalOpen,
    isPersonaSelectorOpen,
    callSession,
    grading,
    researchProgress,
    selectLead,
    runResearch,
    importLeads,
    closePanel,
    openPersonaSelector,
    closePersonaSelector,
    startCallWithPersona,
    endCallAndGrade,
    closeGradingModal,
    retryGrading,
    closeImportModal,
  } = useLeadsStore()

  const { connect } = useVoiceSessionStore()

  // Connect to WebSocket when session is created
  useEffect(() => {
    const connectToSession = async () => {
      if (callSession.sessionId && !callSession.isCreating) {
        const token = await getToken()
        if (token) {
          connect(callSession.sessionId, token)
        }
      }
    }
    connectToSession()
  }, [callSession.sessionId, callSession.isCreating, getToken, connect])

  // Handle lead click - open panel and fetch report
  const handleLeadClick = useCallback(async (lead: Lead) => {
    const token = await getToken()
    if (token) {
      selectLead(lead, token)
    }
  }, [getToken, selectLead])

  // Handle research start from table
  const handleResearch = useCallback(async (lead: Lead) => {
    const token = await getToken()
    if (token) {
      selectLead(lead, token)
    }
  }, [getToken, selectLead])

  // Handle call start from table - select lead and open persona selector
  const handleCall = useCallback(async (lead: Lead) => {
    const token = await getToken()
    if (token) {
      await selectLead(lead, token)
      openPersonaSelector()
    }
  }, [getToken, selectLead, openPersonaSelector])

  // Handle start call from panel - open persona selector
  const handleStartCallFromPanel = useCallback(() => {
    openPersonaSelector()
  }, [openPersonaSelector])

  // Handle persona selection - create session and start call
  const handleSelectPersona = useCallback(async (persona: Persona) => {
    if (!user?.id) return

    const token = await getToken()
    if (token) {
      await startCallWithPersona(persona, user.id, token)
    }
  }, [user?.id, getToken, startCallWithPersona])

  // Handle end call - triggers grading
  const handleEndCall = useCallback(async () => {
    const token = await getToken()
    if (token) {
      endCallAndGrade(token)
    }
  }, [getToken, endCallAndGrade])

  // Handle close grading modal
  const handleCloseGradingModal = useCallback(() => {
    closeGradingModal()
  }, [closeGradingModal])

  // Handle retry grading
  const handleRetryGrading = useCallback(async () => {
    const token = await getToken()
    if (token) {
      retryGrading(token)
    }
  }, [getToken, retryGrading])

  // Handle close panel
  const handleClosePanel = useCallback(() => {
    closePanel()
  }, [closePanel])

  // Handle start research from panel
  const handleStartResearch = useCallback(async () => {
    if (!selectedLead) return

    const token = await getToken()
    if (!token) return

    await runResearch(selectedLead.id, token)
  }, [selectedLead, getToken, runResearch])

  // Handle CSV import
  const handleImport = useCallback(async (leads: any[]) => {
    const token = await getToken()
    if (token) {
      return importLeads(leads, token)
    }
    return { created: 0, failed: leads.length }
  }, [getToken, importLeads])

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="h-[calc(100vh-64px)] flex overflow-hidden">
          {/* Main Content - Leads Table */}
          <div
            className={cn(
              'flex-1 transition-all duration-300 ease-out',
              isPanelOpen ? 'mr-[500px] lg:mr-[600px]' : ''
            )}
          >
            <div className="h-full p-6">
              <LeadsTable
                onLeadClick={handleLeadClick}
                onResearch={handleResearch}
                onCall={handleCall}
              />
            </div>
          </div>

          {/* Right Panel - Scouting Report */}
          {isPanelOpen && selectedLead && (
            <>
              {/* Backdrop for mobile */}
              <div
                className="fixed inset-0 bg-black/20 z-40 md:hidden"
                onClick={handleClosePanel}
              />

              {/* Scouting Report Panel - always visible when panel is open */}
              <ScoutingReportPanel
                lead={selectedLead}
                report={scoutingReport}
                loading={loadingReport}
                error={reportError}
                isCallActive={isCallActive}
                researchProgress={researchProgress}
                practiceGrades={practiceGrades}
                token={authToken || ''}
                onClose={handleClosePanel}
                onStartResearch={handleStartResearch}
                onStartCall={handleStartCallFromPanel}
              />
            </>
          )}

          {/* Persona Selector Drawer */}
          <PersonaSelector
            isOpen={isPersonaSelectorOpen}
            leadName={selectedLead?.full_name || ''}
            token={authToken || ''}
            onClose={closePersonaSelector}
            onSelectPersona={handleSelectPersona}
          />

          {/* Floating Call Window */}
          {isCallActive && selectedLead && callSession.persona && callSession.sessionId && (
            <FloatingCallWindow
              lead={selectedLead}
              persona={callSession.persona}
              report={scoutingReport}
              sessionId={callSession.sessionId}
              onClose={handleEndCall}
            />
          )}

          {/* CSV Import Modal */}
          <CSVImportModal
            isOpen={isImportModalOpen}
            onClose={closeImportModal}
            onImport={handleImport}
          />

          {/* Grading Results Modal */}
          <GradingResultsModal
            isOpen={grading.isModalOpen}
            isLoading={grading.isGrading}
            error={grading.error}
            scores={grading.scores}
            personaName={callSession.persona?.name || 'AI Persona'}
            leadName={selectedLead?.full_name || 'Lead'}
            onClose={handleCloseGradingModal}
            onRetry={handleRetryGrading}
          />
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
