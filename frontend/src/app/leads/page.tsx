'use client'

import { useEffect, useState, useCallback } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import {
  Search,
  Filter,
  Upload,
  Plus,
  Plug2,
  Flame,
} from 'lucide-react'

import EmptyLeadsState from '@/features/leads/components/EmptyLeadsState'
import { CSVImportModal } from '@/features/leads/components/CSVImportModal'
import { AddLeadModal } from '@/features/leads/components/Addleadmodal'
import { LeadsTable } from '@/features/leads/components'
import { ScoutingReportPanel } from '@/features/leads/components/ScoutingReportPanel'
import { SelectCallOptionsModal } from '@/features/leads/components/SelectCallOptionsModal'
import { ReadyToPracticeModal } from '@/features/leads/components/ReadyToPracticeModal'
import { CallLoadingModal } from '@/features/leads/components/CallLoadingModal'
import { GradingResultsModal } from '@/features/leads/components/GradingResultsModal'
import { Pagination } from '@/features/leads/components/Pagination'

import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { useLeadsStore } from '@/store/leadsStore'
import { useVoiceSessionStore } from '@/store/voiceSessionStore'

import { Lead, Persona, DetailedSessionScore, LeadCreate } from '@/types'
import { getPersonas } from '@/features/personas/api'
import { createTrainingSession, scoreSession } from '@/features/training/api'
import { createLead, getLeadPracticeGrades, generatePersonaFromLead } from '@/features/leads/api'

export default function LeadsPage() {
  const { user, getToken } = useAuthStore()
  const { summary, initialized, initialize } = useGamificationStore()
  const {
    leads,
    selectedLead,
    scoutingReport,
    loadingReport,
    reportError,
    researchProgress,
    fetchLeads,
    selectLead,
    runResearch,
    closePanel,
    importLeads,
    loading: leadsLoading,
    error: leadsError,
    pagination,
    setPage,
  } = useLeadsStore()

  const { connect, disconnect, endSession } = useVoiceSessionStore()

  const [showScoutingPanel, setShowScoutingPanel] = useState(false)
  
  // Practice grades state
  const [practiceGrades, setPracticeGrades] = useState<any[]>([])
  const [loadingPracticeGrades, setLoadingPracticeGrades] = useState(false)
  
  // Token state for scouting panel
  const [currentToken, setCurrentToken] = useState<string>('')

  // CSV modal
  const [isCSVModalOpen, setIsCSVModalOpen] = useState(false)
  
  // Add Lead modal
  const [isAddLeadModalOpen, setIsAddLeadModalOpen] = useState(false)

  // Call modals
  const [isCallOptionsOpen, setIsCallOptionsOpen] = useState(false)
  const [isReadyModalOpen, setIsReadyModalOpen] = useState(false)
  const [isCallLoadingOpen, setIsCallLoadingOpen] = useState(false)
  const [isGradingOpen, setIsGradingOpen] = useState(false)

  // Call state
  const [personas, setPersonas] = useState<Persona[]>([])
  const [selectedPersona, setSelectedPersona] = useState<Persona | null>(null)
  const [selectedDifficulty, setSelectedDifficulty] = useState('')
  const [selectedGender, setSelectedGender] = useState('')
  const [sessionId, setSessionId] = useState<string | null>(null)

  const [gradingScores, setGradingScores] =
    useState<DetailedSessionScore | null>(null)
  const [gradingLoading, setGradingLoading] = useState(false)
  const [gradingError, setGradingError] = useState<string | null>(null)

  /* ---------------- INIT ---------------- */

  useEffect(() => {
    if (user && !initialized) {
      // Initialize gamification but don't block UI if it fails
      initialize().catch(err => {
        console.warn('[LeadsPage] Gamification init failed, continuing anyway:', err)
      })
    }
  }, [user, initialized, initialize])

  useEffect(() => {
    const load = async () => {
      const token = await getToken()
      if (token) {
        console.log('[LeadsPage] Fetching leads with token:', token.substring(0, 20) + '...')
        try {
          await fetchLeads(token)
          console.log('[LeadsPage] Leads fetched successfully')
        } catch (err) {
          console.error('[LeadsPage] Failed to fetch leads:', err)
        }
      } else {
        console.error('[LeadsPage] No token available')
      }
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Only run once on mount

  useEffect(() => {
    setShowScoutingPanel(!!selectedLead)
  }, [selectedLead])

  useEffect(() => {
    const loadPersonas = async () => {
      const token = await getToken()
      if (!token) return
      const data = await getPersonas({ token })
      setPersonas(data)
    }
    loadPersonas()
  }, [getToken])

  // NEW: Fetch practice grades when lead is selected
  useEffect(() => {
    const loadPracticeGrades = async () => {
      if (!selectedLead) {
        setPracticeGrades([])
        return
      }

      try {
        setLoadingPracticeGrades(true)
        const token = await getToken()
        if (!token) return
        
        setCurrentToken(token) // Store token for scouting panel

        console.log('[LeadsPage] Fetching practice grades for lead:', selectedLead.id)
        const grades = await getLeadPracticeGrades(selectedLead.id, { token })
        console.log('[LeadsPage] Practice grades fetched:', grades.length)
        setPracticeGrades(grades || [])
      } catch (err) {
        console.error('[LeadsPage] Failed to fetch practice grades:', err)
        setPracticeGrades([])
      } finally {
        setLoadingPracticeGrades(false)
      }
    }

    loadPracticeGrades()
  }, [selectedLead, getToken])

  /* ---------------- HANDLERS ---------------- */

  const handleClosePanel = useCallback(() => {
    setShowScoutingPanel(false)
    closePanel()
  }, [closePanel])

  const handlePageChange = useCallback(async (newPage: number) => {
    setPage(newPage)
    const token = await getToken()
    if (token) {
      await fetchLeads(token)
    }
  }, [setPage, getToken, fetchLeads])

  const handleLeadClick = useCallback(
    async (lead: Lead) => {
      const token = await getToken()
      if (token) await selectLead(lead, token)
    },
    [getToken, selectLead]
  )

  const handleResearch = useCallback(
    async (lead: Lead) => {
      const token = await getToken()
      if (!token) return
      await selectLead(lead, token)
      await runResearch(lead.id, token)
    },
    [getToken, selectLead, runResearch]
  )

  const handleCall = useCallback(
    async (lead: Lead) => {
      const token = await getToken()
      if (!token) return
      await selectLead(lead, token)
      setIsCallOptionsOpen(true)
    },
    [getToken, selectLead]
  )

  // NEW: Handle view report button click
  const handleViewReport = useCallback(
    async (lead: Lead) => {
      const token = await getToken()
      if (token) {
        await selectLead(lead, token)
        // Panel will open automatically via useEffect
      }
    },
    [getToken, selectLead]
  )

  // NEW: Generate persona from lead
  const handleGeneratePersona = async () => {
    if (!selectedLead) return

    try {
      const token = await getToken()
      if (!token) return

      console.log('[LeadsPage] Generating persona for lead:', selectedLead.id)
      const persona = await generatePersonaFromLead(selectedLead.id, {
        token,
        useScoutingReport: true,
        llmProvider: 'openai'
      })

      console.log('[LeadsPage] Persona generated:', persona.personality_type_16, persona.persona_cluster)
      
      // You could show a success message or update UI here
      alert(`Generated ${persona.name} (${persona.personality_type_16} - ${persona.persona_cluster})`)
      
      // Optionally refresh personas list
      const updatedPersonas = await getPersonas({ token })
      setPersonas(updatedPersonas)
    } catch (err) {
      console.error('[LeadsPage] Failed to generate persona:', err)
      alert('Failed to generate persona. Please try again.')
    }
  }

  /* ---------------- CSV IMPORT ---------------- */

  const handleCSVImport = async (leadsData: LeadCreate[]) => {
    const token = await getToken()
    if (!token) return { created: 0, failed: leadsData.length }
    return await importLeads(leadsData, token)
  }

  /* ---------------- ADD LEAD ---------------- */

  const handleAddLead = async (leadData: LeadCreate) => {
    const token = await getToken()
    if (!token) throw new Error('No authentication token')

    // Call API to add lead using existing createLead function
    await createLead(leadData, { token })

    // Refresh leads list
    await fetchLeads(token)
  }

  /* ---------------- CALL FLOW ---------------- */

  const handleStartCall = (difficulty: string, personalityType: string) => {
    setSelectedDifficulty(difficulty)
    setSelectedGender(personalityType) // Now stores personality type instead of gender
    setIsCallOptionsOpen(false)

    // Find persona by personality type
    const persona = personas.find(p => 
      p.personality_type_16 === personalityType
    ) || personas[0]

    setSelectedPersona(persona)
    setIsReadyModalOpen(true)
  }

  const handleStartRecording = async () => {
    if (!user || !selectedPersona || !selectedLead) return
    const token = await getToken()
    if (!token) return

    setIsReadyModalOpen(false)
    setIsCallLoadingOpen(true)

    const session = await createTrainingSession(
      {
        user_id: user.id,
        persona_id: selectedPersona.id,
        session_type: 'voice',
        lead_id: selectedLead.id,
      },
      { token }
    )

    setSessionId(session.id)
    connect(session.id, token)
  }

  const handleEndCall = async () => {
    disconnect()
    setIsCallLoadingOpen(false)
    setIsGradingOpen(true)
    setGradingLoading(true)

    if (!sessionId) return

    const token = await getToken()
    if (!token) return

    try {
      const scores = await scoreSession(sessionId, { token })
      setGradingScores(scores)
      setGradingLoading(false)
    } catch (err: any) {
      setGradingError(err.message || 'Failed to analyze call')
      setGradingLoading(false)
    }
  }

  /* ---------------- RENDER ---------------- */

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-4 flex flex-col h-full gap-4">

          {/* HEADER */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">Leads & Training</h1>
              <p className="text-sm text-muted-foreground">
                Practice with AI personas at different difficulty levels
              </p>
            </div>

            <div className="flex gap-3">
              <StatCard label="Total Practice Sessions" value={summary?.total_sessions?.toString() ?? '0'} />
              <StatCard label="Avg Score" value={summary?.average_score ? `${Math.round(summary.average_score)}/100` : '0/100'} />
              <StatCard label="Rank" value={summary?.rank ? `#${summary.rank}` : '-'} />
              <StatCard
                label="Day Streak"
                value={summary?.streak_current ? `${summary.streak_current} days` : '0 days'}
                icon={<Flame className="w-4 h-4 text-rose-500" />}
              />
            </div>
          </div>

          {/* MAIN CARD */}
          <Card className="flex flex-1 overflow-hidden">
            
            {/* LEFT SIDE */}
            <div className="flex flex-col flex-1 min-w-0">

              {/* SEARCH BAR */}
              <div className="p-4 border-b flex-shrink-0">
                <div className="flex gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" />
                    <Input placeholder="Search..." className="pl-10" />
                  </div>
                  <Button variant="ghost" size="icon">
                    <Filter />
                  </Button>
                </div>
              </div>

              {/* TABLE AREA - SCROLLABLE */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                {leadsLoading ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <div className="w-12 h-12 border-4 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                      <p className="text-neutral-600">Loading leads...</p>
                    </div>
                  </div>
                ) : leadsError ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <span className="text-red-500 text-2xl">!</span>
                      </div>
                      <p className="text-neutral-900 font-semibold mb-2">Failed to load leads</p>
                      <p className="text-neutral-600 text-sm mb-4">{leadsError}</p>
                      <Button onClick={async () => {
                        const token = await getToken()
                        if (token) fetchLeads(token)
                      }}>
                        Try Again
                      </Button>
                    </div>
                  </div>
                ) : leads.length === 0 ? (
                  <EmptyLeadsState
                    onImportCSV={() => setIsCSVModalOpen(true)}
                    onAddLead={() => setIsAddLeadModalOpen(true)}
                    onConnectCRM={() => {}}
                  />
                ) : (
                  <>
                    <LeadsTable
                      onLeadClick={handleLeadClick}
                      onResearch={handleResearch}
                      onCall={handleCall}
                      onViewReport={handleViewReport}
                    />
                    
                    {/* Pagination */}
                    {pagination.total > pagination.perPage && (
                      <Pagination
                        currentPage={pagination.page}
                        totalPages={Math.ceil(pagination.total / pagination.perPage)}
                        totalItems={pagination.total}
                        itemsPerPage={pagination.perPage}
                        onPageChange={handlePageChange}
                      />
                    )}
                  </>
                )}
              </div>

              {/* FOOTER BUTTONS - ONLY SHOW WHEN LEADS EXIST */}
              {leads.length > 0 && (
                <div className="p-4 border-t flex-shrink-0 flex justify-end gap-3 bg-white">
                  <Button variant="outline" onClick={() => setIsCSVModalOpen(true)}>
                    <Upload className="w-4 h-4 mr-2" />
                    Import CSV
                  </Button>
                  <Button variant="outline" onClick={() => setIsAddLeadModalOpen(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add
                  </Button>
                  <Button className="bg-neutral-900 text-white">
                    <Plug2 className="w-4 h-4 mr-2" />
                    Connect CRM
                  </Button>
                </div>
              )}
            </div>

            {/* RIGHT SIDE - SCOUTING PANEL */}
            {showScoutingPanel && selectedLead && (
              <div className="w-[420px] border-l flex-shrink-0">
                <ScoutingReportPanel
                  lead={selectedLead}
                  report={scoutingReport}
                  loading={loadingReport}
                  error={reportError}
                  isCallActive={isCallLoadingOpen}
                  researchProgress={researchProgress}
                  practiceGrades={practiceGrades}
                  token={currentToken}
                  onClose={handleClosePanel}
                  onStartResearch={() => handleResearch(selectedLead)}
                  onStartCall={() => setIsCallOptionsOpen(true)}
                />
              </div>
            )}
          </Card>
        </div>

        {/* MODALS */}
        <CSVImportModal
          isOpen={isCSVModalOpen}
          onClose={() => setIsCSVModalOpen(false)}
          onImport={handleCSVImport}
        />

        <AddLeadModal
          isOpen={isAddLeadModalOpen}
          onClose={() => setIsAddLeadModalOpen(false)}
          onSuccess={handleAddLead}
        />

        <SelectCallOptionsModal
          isOpen={isCallOptionsOpen}
          onClose={() => setIsCallOptionsOpen(false)}
          onStartCall={handleStartCall}
        />

        <ReadyToPracticeModal
          isOpen={isReadyModalOpen}
          leadName={selectedLead?.full_name || ''}
          leadRole={selectedLead?.job_title || ''}
          leadCompany={selectedLead?.company_name || ''}
          onClose={() => setIsReadyModalOpen(false)}
          onStartRecording={handleStartRecording}
        />

        <CallLoadingModal
          isOpen={isCallLoadingOpen}
          leadName={selectedLead?.full_name || ''}
          leadRole={selectedLead?.job_title || ''}
          leadCompany={selectedLead?.company_name || ''}
          onClose={handleEndCall}
        />

        <GradingResultsModal
          isOpen={isGradingOpen}
          isLoading={gradingLoading}
          error={gradingError}
          scores={gradingScores}
          personaName={selectedPersona?.name || ''}
          leadName={selectedLead?.full_name || ''}
          onClose={() => setIsGradingOpen(false)}
          onRetry={() => {}}
        />
      </AppShell>
    </ProtectedRoute>
  )
}

/* ---------------- STAT CARD ---------------- */

function StatCard({
  label,
  value,
  icon,
}: {
  label: string
  value: string
  icon?: React.ReactNode
}) {
  return (
    <div className="rounded-lg border bg-white px-4 py-2 min-w-[140px]">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="font-bold text-base">{value}</div>
    </div>
  )
}