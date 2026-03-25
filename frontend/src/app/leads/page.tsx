'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/store/authStore'
import { useLeadsStore } from '@/store/leadsStore'
import { LeadsTable, ScoutingReportPanel, EditLeadModal, DeleteLeadModal, AddLeadModal } from '@/features/leads/components'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import type { Lead, LeadCreate } from '@/types'
import {
  Search,
  Plus,
  ArrowLeft,
} from 'lucide-react'

type StatusFilter = 'all' | 'completed' | 'pending' | 'failed'

export default function LeadsPage() {
  const router = useRouter()
  const { getToken } = useAuthStore()
  const [currentToken, setCurrentToken] = useState('')

  // Leads store - used for panel/report interactions
  const {
    selectedLead,
    scoutingReport,
    loadingReport,
    reportError,
    researchProgress,
    practiceGrades,
    isCallActive,
    selectLead: storeSelectLead,
    runResearch: storeRunResearch,
    closePanel,
  } = useLeadsStore()

  // Page-level state for leads list
  const [leads, setLeads] = useState<Lead[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([])
  const [leadsPage, setLeadsPage] = useState(1)
  const LEADS_PER_PAGE = 12

  // Research mode
  const [researchMode, setResearchMode] = useState<'light' | 'deep'>('light')

  // Modal states
  const [isAddLeadOpen, setIsAddLeadOpen] = useState(false)
  const [editingLead, setEditingLead] = useState<Lead | null>(null)
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
  const hasLoadedRef = useRef(false)

  const loadLeads = useCallback(async () => {
    try {
      setLoading(true)
      const token = await getToken()
      if (!token) {
        setError('Not authenticated')
        return
      }
      const response = await fetch(`${apiUrl}/api/intelligence/leads?per_page=100&page=1`, {
        headers: { 'Authorization': `Bearer ${token}` },
      })
      if (!response.ok) throw new Error('Failed to load leads')
      const data = await response.json()
      setLeads(data.leads || [])
    } catch (err: any) {
      console.error('Error loading leads:', err)
      setError(err.message || 'Failed to load leads')
    } finally {
      setLoading(false)
    }
  }, [apiUrl, getToken])

  const refreshPendingLeads = useCallback(async (leadIds: string[]) => {
    try {
      const token = await getToken()
      if (!token) return
      const promises = leadIds.map(id =>
        fetch(`${apiUrl}/api/intelligence/leads/${id}`, {
          headers: { 'Authorization': `Bearer ${token}` },
        }).then(r => (r.ok ? r.json() : null))
      )
      const updatedLeads = await Promise.all(promises)

      setLeads(prev =>
        prev.map(lead => {
          const updated = updatedLeads.find((u: any) => u?.id === lead.id)
          return updated || lead
        })
      )
    } catch (err) {
      console.error('Error refreshing pending leads:', err)
    }
  }, [apiUrl, getToken])

  useEffect(() => {
    if (hasLoadedRef.current) return
    hasLoadedRef.current = true
    void loadLeads()
    // Cache token for panel child components
    getToken().then(t => { if (t) setCurrentToken(t) })
  }, [loadLeads, getToken])

  // Smart polling for pending/in_progress leads
  useEffect(() => {
    const pendingLeads = leads.filter(lead => {
      const status = lead.enrichment_status as string
      return status === 'pending' || status === 'in_progress' || status === 'processing'
    })

    if (pendingLeads.length === 0) return

    const interval = setInterval(() => {
      void refreshPendingLeads(pendingLeads.map(l => l.id))
    }, 5000)

    return () => clearInterval(interval)
  }, [leads, refreshPendingLeads])

  // --- Row click → open side panel ---
  const handleLeadClick = useCallback(async (lead: Lead) => {
    const token = await getToken()
    if (token) {
      await storeSelectLead(lead, token)
    }
  }, [getToken, storeSelectLead])

  const handleClosePanel = useCallback(() => {
    closePanel()
    // Also clear selectedLead in store
    getToken().then(token => {
      if (token) storeSelectLead(null, token)
    })
  }, [closePanel, getToken, storeSelectLead])

  // --- Research ---
  const handleResearch = async (lead: Lead) => {
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')

      const response = await fetch(`${apiUrl}/api/intelligence/leads/${lead.id}/research`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mode: researchMode, force_refresh: true }),
      })

      if (!response.ok) throw new Error('Failed to start research')

      setLeads(prev =>
        prev.map(l => (l.id === lead.id ? { ...l, enrichment_status: 'pending' as any } : l))
      )
    } catch (err: any) {
      alert(err.message || 'Failed to start research')
    }
  }

  // --- Panel research (uses store streaming) ---
  const handlePanelResearch = useCallback(async () => {
    if (!selectedLead) return
    const token = await getToken()
    if (token) {
      await storeRunResearch(selectedLead.id, token, researchMode)
    }
  }, [selectedLead, getToken, storeRunResearch, researchMode])

  // --- Panel call ---
  const handleStartCall = useCallback(() => {
    if (!selectedLead) return
    router.push(`/training/preparation?leadId=${selectedLead.id}&mode=lead`)
  }, [selectedLead, router])

  // --- Delete ---
  const executeDeleteLead = async () => {
    if (!leadToDelete) return
    setIsDeleting(true)
    try {
      const token = await getToken()
      const response = await fetch(`${apiUrl}/api/intelligence/leads/${leadToDelete.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      })
      if (!response.ok) throw new Error('Failed to delete lead')

      setLeads(prev => prev.filter(l => l.id !== leadToDelete.id))
      // If the deleted lead was selected in panel, close it
      if (selectedLead?.id === leadToDelete.id) {
        handleClosePanel()
      }
      setLeadToDelete(null)
    } catch (err: any) {
      alert(err.message || 'Failed to delete lead')
    } finally {
      setIsDeleting(false)
    }
  }

  // --- Edit (optimistic) ---
  const handleUpdateLead = async (leadId: string, updates: any) => {
    setLeads(prev => prev.map(l => (l.id === leadId ? { ...l, ...updates } : l)))
    getToken().then(token => {
      fetch(`${apiUrl}/api/intelligence/leads/${leadId}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updates),
      }).then(response => {
        if (!response.ok) console.error('Background save failed')
      })
    })
    return Promise.resolve()
  }

  // --- Add Lead ---
  const handleAddLead = async (leadData: LeadCreate) => {
    const token = await getToken()
    if (!token) throw new Error('Not authenticated')

    const response = await fetch(`${apiUrl}/api/intelligence/leads`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(leadData),
    })
    if (!response.ok) throw new Error('Failed to create lead')

    const newLead: Lead = await response.json()
    setLeads(prev => [newLead, ...prev])
    await storeSelectLead(newLead, token)
  }

  // --- Selection ---
  const toggleLeadSelection = (leadId: string) => {
    setSelectedLeadIds(prev =>
      prev.includes(leadId) ? prev.filter(id => id !== leadId) : [...prev, leadId]
    )
  }
  const clearSelection = () => setSelectedLeadIds([])

  // --- Filtering ---
  const filteredLeads = leads.filter(lead => {
    if ((lead.source as string) === 'ai_practice') return false
    const status = lead.enrichment_status as string
    const matchesStatus = activeTab === 'all' || status === activeTab
    const matchesSearch =
      !searchQuery ||
      lead.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.company_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.job_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.email?.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesStatus && matchesSearch
  })

  const leadsTotalPages = Math.max(1, Math.ceil(filteredLeads.length / LEADS_PER_PAGE))
  const paginatedLeads = useMemo(() => {
    const start = (leadsPage - 1) * LEADS_PER_PAGE
    return filteredLeads.slice(start, start + LEADS_PER_PAGE)
  }, [filteredLeads, leadsPage])

  useEffect(() => {
    setLeadsPage(1)
  }, [activeTab, searchQuery])

  useEffect(() => {
    if (leadsPage > leadsTotalPages) setLeadsPage(leadsTotalPages)
  }, [leadsPage, leadsTotalPages])

  const selectAllOnPage = () => {
    const pageIds = paginatedLeads.map(l => l.id)
    setSelectedLeadIds(prev => {
      const allOnPage = pageIds.length > 0 && pageIds.every(id => prev.includes(id))
      if (allOnPage) return prev.filter(id => !pageIds.includes(id))
      return [...new Set([...prev, ...pageIds])]
    })
  }

  // --- Counts ---
  const realLeads = leads.filter(l => (l.source as string) !== 'ai_practice')
  const counts = {
    all: realLeads.length,
    completed: realLeads.filter(l => (l.enrichment_status as string) === 'completed').length,
    pending: realLeads.filter(l => (l.enrichment_status as string) === 'pending').length,
    failed: realLeads.filter(l => (l.enrichment_status as string) === 'failed').length,
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex h-screen overflow-hidden">
          {/* Left: Main content */}
          <div className="flex-1 overflow-y-auto bg-muted">
            <div className="p-6 pb-24 max-w-7xl mx-auto space-y-5">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <button
                    onClick={() => router.back()}
                    className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                  <h1 className="text-2xl font-bold text-foreground tracking-tight">
                    Lead Library
                  </h1>
                  <p className="text-muted-foreground mt-1">Select a lead to research and practice</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => router.push('/leads/import')}
                    className="border border-border text-muted-foreground hover:text-foreground hover:bg-muted px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all"
                  >
                    Upload Leads
                  </button>
                  <button
                    onClick={() => setIsAddLeadOpen(true)}
                    className="bg-primary text-primary-foreground hover:bg-primary-hover px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all shadow-btn-3d"
                  >
                    <Plus className="w-4 h-4" />
                    New Lead
                  </button>
                </div>
              </div>

              {/* Search & Filter */}
              <div className="bg-card rounded-2xl p-2 pl-4 pr-2 flex flex-col md:flex-row items-center gap-4 shadow-sm border border-border">
                <Search className="w-4 h-4 text-muted-foreground" />
                <input
                  placeholder="Search leads..."
                  className="flex-1 bg-transparent border-none outline-none text-sm h-10"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />

                <div className="w-px h-5 bg-border" />

                <div className="flex items-center gap-2 bg-muted p-1 rounded-xl">
                  {(['all', 'completed', 'pending', 'failed'] as StatusFilter[]).map(tab => {
                    const label = tab === 'completed' ? 'Ready' : tab
                    const count = counts[tab]
                    return (
                      <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-4 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                          activeTab === tab
                            ? 'bg-primary text-white shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {label}{!loading && ` (${count})`}
                      </button>
                    )
                  })}
                </div>

                <div className="w-px h-5 bg-border" />

                {/* Research Mode Toggle */}
                <div className="flex items-center gap-1 bg-muted p-1 rounded-xl">
                  <button
                    onClick={() => setResearchMode('light')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      researchMode === 'light'
                        ? 'bg-accent text-accent-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Light
                  </button>
                  <button
                    onClick={() => setResearchMode('deep')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      researchMode === 'deep'
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Deep
                  </button>
                </div>
              </div>

              {/* Leads Table */}
              {error ? (
                <div className="text-center py-12">
                  <p className="text-red-500 font-medium">{error}</p>
                  <Button onClick={loadLeads} className="mt-4">Retry</Button>
                </div>
              ) : (
                <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                  <LeadsTable
                    leads={paginatedLeads}
                    loading={loading}
                    error={null}
                    selectedLeadIds={selectedLeadIds}
                    onLeadClick={handleLeadClick}
                    onResearch={handleResearch}
                    onViewReport={handleLeadClick}
                    onEdit={lead => setEditingLead(lead)}
                    onDelete={lead => setLeadToDelete(lead)}
                    onToggleSelect={toggleLeadSelection}
                    onSelectAll={selectAllOnPage}
                    onClearSelection={clearSelection}
                  />
                  <DataTablePagination
                    currentPage={leadsPage}
                    totalPages={leadsTotalPages}
                    totalItems={filteredLeads.length}
                    itemsPerPage={LEADS_PER_PAGE}
                    onPageChange={setLeadsPage}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right: Scouting Report Panel */}
          {selectedLead && (
            <div className="w-[420px] border-l border-border shrink-0 overflow-hidden">
              <ScoutingReportPanel
                lead={selectedLead}
                report={scoutingReport}
                loading={loadingReport}
                error={reportError}
                isCallActive={isCallActive}
                researchProgress={researchProgress}
                practiceGrades={practiceGrades}
                token={currentToken}
                onClose={handleClosePanel}
                onStartResearch={handlePanelResearch}
                onStartCall={handleStartCall}
              />
            </div>
          )}
        </div>

        {/* Modal Layers */}
        {editingLead && (
          <EditLeadModal
            lead={editingLead}
            isOpen={!!editingLead}
            onClose={() => setEditingLead(null)}
            onSave={handleUpdateLead}
          />
        )}

        <DeleteLeadModal
          lead={leadToDelete}
          isOpen={!!leadToDelete}
          onClose={() => setLeadToDelete(null)}
          onConfirm={executeDeleteLead}
          isDeleting={isDeleting}
        />

        <AddLeadModal
          isOpen={isAddLeadOpen}
          onClose={() => setIsAddLeadOpen(false)}
          onSuccess={handleAddLead}
        />
      </AppShell>
    </ProtectedRoute>
  )
}
