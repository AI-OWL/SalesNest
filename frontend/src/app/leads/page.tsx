'use client'

/**
 * Leads Management Page
 *
 * Gmail-style leads table with right-side panel for scouting reports and calls
 */

import { useEffect, useCallback } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import {
  LeadsTable,
  ScoutingReportPanel,
  CSVImportModal,
  CallInterface,
} from '@/features/leads/components'
import { useLeadsStore } from '@/store/leadsStore'
import { useAuthStore } from '@/store/authStore'
import { Lead } from '@/types'
import { cn } from '@/lib/utils'

export default function LeadsPage() {
  const { getToken } = useAuthStore()

  const {
    selectedLead,
    scoutingReport,
    loadingReport,
    reportError,
    isPanelOpen,
    isCallActive,
    isImportModalOpen,
    researchProgress,
    selectLead,
    fetchScoutingReport,
    runResearch,
    importLeads,
    closePanel,
    startCall,
    endCall,
    closeImportModal,
  } = useLeadsStore()

  // Handle lead click - open panel and fetch report
  const handleLeadClick = useCallback(async (lead: Lead) => {
    const token = await getToken()
    if (token) {
      selectLead(lead, token)
    }
  }, [getToken, selectLead])

  // Handle research start
  const handleResearch = useCallback(async (lead: Lead) => {
    // For now, just select the lead and open the panel
    // The panel will show the "Start Research" button
    const token = await getToken()
    if (token) {
      selectLead(lead, token)
    }
    // In a real implementation, this would trigger the research API
    // and show progress in the panel
  }, [getToken, selectLead])

  // Handle call start from table
  const handleCall = useCallback(async (lead: Lead) => {
    const token = await getToken()
    if (token) {
      selectLead(lead, token)
      startCall()
    }
  }, [getToken, selectLead, startCall])

  // Handle start call from panel
  const handleStartCallFromPanel = useCallback(() => {
    startCall()
  }, [startCall])

  // Handle end call
  const handleEndCall = useCallback(() => {
    endCall()
  }, [endCall])

  // Handle close panel
  const handleClosePanel = useCallback(() => {
    closePanel()
  }, [closePanel])

  // Handle start research from panel
  const handleStartResearch = useCallback(async () => {
    if (!selectedLead) return

    const token = await getToken()
    if (!token) return

    // Use the store's runResearch which handles SSE streaming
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

          {/* Right Panel - Scouting Report / Call */}
          {isPanelOpen && selectedLead && (
            <>
              {/* Backdrop for mobile */}
              <div
                className="fixed inset-0 bg-black/20 z-40 md:hidden"
                onClick={handleClosePanel}
              />

              {/* Panel */}
              {isCallActive ? (
                <div className="fixed top-0 right-0 h-full w-full md:w-[500px] lg:w-[600px] bg-background border-l border-border shadow-elevated z-50 flex flex-col">
                  {/* Split view: Call on top, Report scrollable below */}
                  <div className="flex-1 flex flex-col overflow-hidden">
                    {/* Call Interface - Fixed height */}
                    <div className="h-[400px] flex-shrink-0 border-b border-border">
                      <CallInterface
                        lead={selectedLead}
                        report={scoutingReport}
                        onEndCall={handleEndCall}
                      />
                    </div>

                    {/* Scouting Report - Scrollable */}
                    {scoutingReport && (
                      <div className="flex-1 overflow-auto">
                        <div className="p-4">
                          <h3 className="font-semibold text-foreground mb-4">
                            Quick Reference
                          </h3>

                          {/* Communication Tips */}
                          {scoutingReport.communication_tips.length > 0 && (
                            <div className="space-y-2 mb-4">
                              <p className="text-sm font-medium text-muted-foreground">
                                Communication Tips
                              </p>
                              <ul className="space-y-1">
                                {scoutingReport.communication_tips.map((tip, idx) => (
                                  <li key={idx} className="text-sm text-foreground flex items-start gap-2">
                                    <span className="text-primary">•</span>
                                    {tip}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Ice Breakers */}
                          {scoutingReport.conversation.ice_breakers.length > 0 && (
                            <div className="space-y-2 mb-4">
                              <p className="text-sm font-medium text-muted-foreground">
                                Ice Breakers
                              </p>
                              <ul className="space-y-1">
                                {scoutingReport.conversation.ice_breakers.map((item, idx) => (
                                  <li key={idx} className="text-sm text-foreground flex items-start gap-2">
                                    <span className="text-success">•</span>
                                    {item}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Topics to Avoid */}
                          {scoutingReport.conversation.topics_to_avoid.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-sm font-medium text-muted-foreground">
                                Topics to Avoid
                              </p>
                              <ul className="space-y-1">
                                {scoutingReport.conversation.topics_to_avoid.map((item, idx) => (
                                  <li key={idx} className="text-sm text-foreground flex items-start gap-2">
                                    <span className="text-destructive">•</span>
                                    {item}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <ScoutingReportPanel
                  lead={selectedLead}
                  report={scoutingReport}
                  loading={loadingReport}
                  error={reportError}
                  isCallActive={isCallActive}
                  researchProgress={researchProgress}
                  onClose={handleClosePanel}
                  onStartResearch={handleStartResearch}
                  onStartCall={handleStartCallFromPanel}
                />
              )}
            </>
          )}

          {/* CSV Import Modal */}
          <CSVImportModal
            isOpen={isImportModalOpen}
            onClose={closeImportModal}
            onImport={handleImport}
          />
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
