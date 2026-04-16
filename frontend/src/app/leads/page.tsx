'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/store/authStore'
import { useLeadsStore } from '@/store/leadsStore'
import {
  LeadsTable,
  ScoutingReportPanel,
  EditLeadModal,
  DeleteLeadModal,
  BulkDeleteLeadsModal,
  AddLeadModal,
} from '@/features/leads/components'
import { deleteLeadsBulk } from '@/features/leads/api'
import { buildLeadsLibraryInsights } from '@/features/leads/leadsLibraryInsights'
import type { Lead, LeadCreate } from '@/types'
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton'
import {
  Search,
  Plus,
  Trash2,
  Sparkles,
  Target,
  FlaskConical,
  AlertTriangle,
} from 'lucide-react'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type StatusFilter = 'all' | 'completed' | 'pending' | 'failed'

function isResearchPipelineStatus(status: string) {
  return status === 'pending' || status === 'in_progress' || status === 'processing'
}

const LEADS_PER_PAGE = 12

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
    researchingLeadId,
    closePanel,
  } = useLeadsStore()

  // Page-level state for leads list
  const [leads, setLeads] = useState<Lead[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([])
  const [listPage, setListPage] = useState(1)

  // Research mode
  const [researchMode, setResearchMode] = useState<'light' | 'deep'>('light')

  // Modal states
  const [isAddLeadOpen, setIsAddLeadOpen] = useState(false)
  const [editingLead, setEditingLead] = useState<Lead | null>(null)
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [isBulkDeleting, setIsBulkDeleting] = useState(false)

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
      const response = await fetch(`${apiUrl}/api/intelligence/leads?per_page=50`, {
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
  }, [getToken, apiUrl])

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
  }, [getToken, apiUrl])

  useEffect(() => {
    if (hasLoadedRef.current) return
    hasLoadedRef.current = true
    loadLeads()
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
      refreshPendingLeads(pendingLeads.map(l => l.id))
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

  // --- Research (single lead: streams SSE via store; does not re-run completed reports unless forced) ---
  const handleResearch = async (lead: Lead) => {
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')

      const forceRefresh =
        lead.enrichment_status === 'completed' ||
        lead.enrichment_status === 'failed'

      await storeRunResearch(lead.id, token, researchMode, { forceRefresh })
      await loadLeads()
    } catch (err: any) {
      alert(err.message || 'Failed to start research')
    }
  }

  // --- Panel research (uses store streaming) ---
  const handlePanelResearch = useCallback(async () => {
    if (!selectedLead) return
    const token = await getToken()
    if (!token) return
    const forceRefresh =
      selectedLead.enrichment_status === 'completed' ||
      selectedLead.has_scouting_report === true
    await storeRunResearch(selectedLead.id, token, researchMode, { forceRefresh })
    await loadLeads()
  }, [selectedLead, getToken, storeRunResearch, researchMode, loadLeads])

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
      setSelectedLeadIds(prev => prev.filter(id => id !== leadToDelete.id))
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

  const executeBulkDeleteLeads = async () => {
    if (selectedLeadIds.length === 0) return
    setIsBulkDeleting(true)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      const { deleted, failed, deletedIds } = await deleteLeadsBulk(selectedLeadIds, { token })
      const idSet = new Set(deletedIds)
      setLeads(prev => prev.filter(l => !idSet.has(l.id)))
      setSelectedLeadIds(prev => prev.filter(id => !idSet.has(id)))
      if (selectedLead && idSet.has(selectedLead.id)) {
        handleClosePanel()
      }
      setBulkDeleteOpen(false)
      if (failed > 0) {
        alert(
          `Removed ${deleted} lead${deleted === 1 ? '' : 's'}. ${failed} could not be deleted — try again or refresh the list.`,
        )
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Bulk delete failed')
    } finally {
      setIsBulkDeleting(false)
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

  const realLeads = useMemo(
    () => leads.filter(lead => (lead.source as string) !== 'ai_practice'),
    [leads],
  )

  const libraryInsights = useMemo(() => buildLeadsLibraryInsights(leads), [leads])

  const topPickLead = useMemo(() => {
    const ready = realLeads.filter(l => l.enrichment_status === 'completed')
    if (ready.length === 0) return null
    return [...ready].sort((a, b) => {
      const ta = new Date(a.updated_at || a.created_at).getTime()
      const tb = new Date(b.updated_at || b.created_at).getTime()
      return tb - ta
    })[0]
  }, [realLeads])

  // --- Filtering ---
  const filteredLeads = useMemo(
    () =>
      realLeads.filter(lead => {
        const status = lead.enrichment_status as string
        const matchesStatus =
          activeTab === 'all'
            ? true
            : activeTab === 'pending'
              ? isResearchPipelineStatus(status)
              : status === activeTab
        const matchesSearch =
          !searchQuery ||
          lead.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          lead.company_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          lead.job_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          lead.email?.toLowerCase().includes(searchQuery.toLowerCase())
        return matchesStatus && matchesSearch
      }),
    [realLeads, activeTab, searchQuery],
  )

  const leadsTotalPages = Math.max(1, Math.ceil(filteredLeads.length / LEADS_PER_PAGE))
  const paginatedLeads = useMemo(() => {
    const start = (listPage - 1) * LEADS_PER_PAGE
    return filteredLeads.slice(start, start + LEADS_PER_PAGE)
  }, [filteredLeads, listPage])

  useEffect(() => {
    setListPage(1)
  }, [activeTab, searchQuery])

  useEffect(() => {
    if (listPage > leadsTotalPages) setListPage(leadsTotalPages)
  }, [listPage, leadsTotalPages])

  // --- Selection (after pagination so "select all" applies to current page) ---
  const toggleLeadSelection = (leadId: string) => {
    setSelectedLeadIds(prev =>
      prev.includes(leadId) ? prev.filter(id => id !== leadId) : [...prev, leadId]
    )
  }
  const selectAllLeads = () => setSelectedLeadIds(paginatedLeads.map(l => l.id))
  const clearSelection = () => {
    setSelectedLeadIds([])
    setBulkDeleteOpen(false)
  }

  // --- Counts ---
  const counts = useMemo(
    () => ({
      all: realLeads.length,
      completed: realLeads.filter(l => (l.enrichment_status as string) === 'completed').length,
      pending: realLeads.filter(l => isResearchPipelineStatus(l.enrichment_status as string)).length,
      failed: realLeads.filter(l => (l.enrichment_status as string) === 'failed').length,
    }),
    [realLeads],
  )

  const handleInsightPrimary = useCallback(() => {
    if (libraryInsights.readyCount > 0 && topPickLead) {
      void handleLeadClick(topPickLead)
      return
    }
    if (libraryInsights.pipelineCount > 0) {
      setActiveTab('pending')
      return
    }
    if (libraryInsights.failedCount > 0) {
      setActiveTab('failed')
      return
    }
    if (realLeads.length === 0) {
      setIsAddLeadOpen(true)
      return
    }
    setActiveTab('all')
  }, [
    libraryInsights.readyCount,
    libraryInsights.pipelineCount,
    libraryInsights.failedCount,
    topPickLead,
    realLeads.length,
    handleLeadClick,
  ])

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex h-screen min-h-0 overflow-hidden bg-background">
          {/* Left: Main content */}
          <div className="relative flex-1 overflow-y-auto">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[min(420px,55vh)] bg-gradient-to-b from-primary/15 via-fuchsia-500/8 to-transparent"
              aria-hidden
            />
            <div className="relative mx-auto max-w-[min(100%,92rem)] w-full min-w-0 px-4 sm:px-6 lg:px-8 pt-8 pb-24 sm:pt-10 sm:pb-28 space-y-6">
              {/* Header */}
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex items-start gap-4 min-w-0">
                  <TrainingFlowBackButton href="/training" ariaLabel="Back to Practice Hub" />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="sn-page-title text-foreground">
                        Lead Library
                      </h1>
                      <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
                        <Sparkles className="h-3 w-3" />
                        AI-guided
                      </span>
                    </div>
                    <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
                      We surface scouting intel, personality fit, and the next best practice move — so you spend
                      time rehearsing, not guessing who to call or what to say first.
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => router.push('/leads/import')}
                    className="border border-border text-muted-foreground hover:text-foreground hover:bg-muted px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all"
                  >
                    Upload Leads
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddLeadOpen(true)}
                    className="bg-primary text-primary-foreground hover:bg-primary-hover px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all shadow-btn-3d"
                  >
                    <Plus className="w-4 h-4" />
                    New Lead
                  </button>
                </div>
              </div>

              {/* Intelligence hero */}
              <Card variant="glass" className="overflow-hidden border-border/60 shadow-elevated">
                <CardHeader className="space-y-4 pb-2 sm:flex sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
                  <div className="space-y-1.5">
                    <CardTitle className="text-lg sm:text-xl">Practice intelligence</CardTitle>
                    <CardDescription className="max-w-2xl text-sm leading-relaxed">
                      Live read on your library: what is ready to practice, what is still researching, and the fastest
                      path to your next scored call.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-xl gap-1.5 shadow-btn-3d"
                      onClick={handleInsightPrimary}
                    >
                      <Target className="h-4 w-4" />
                      {libraryInsights.primaryCta}
                    </Button>
                    {libraryInsights.pipelineCount > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl"
                        onClick={() => setActiveTab('pending')}
                      >
                        <FlaskConical className="h-4 w-4" />
                        View in research
                      </Button>
                    )}
                    {libraryInsights.failedCount > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl border-red-500/35 text-red-200 hover:bg-red-500/10"
                        onClick={() => setActiveTab('failed')}
                      >
                        <AlertTriangle className="h-4 w-4" />
                        Fix failed ({libraryInsights.failedCount})
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-5 pt-0">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-border/60 bg-background/40 p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Research coverage
                      </p>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-3xl font-bold tabular-nums text-foreground">
                          {libraryInsights.readinessPercent}%
                        </span>
                        <span className="text-xs text-muted-foreground">ready vs. total</span>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-primary to-fuchsia-500 transition-[width] duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, libraryInsights.readinessPercent))}%` }}
                        />
                      </div>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-background/40 p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Ready to practice
                      </p>
                      <p className="mt-2 text-3xl font-bold tabular-nums text-emerald-300">
                        {libraryInsights.readyCount}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Full scouting reports — open a row for playbook & Start Call.
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-background/40 p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        In the lab
                      </p>
                      <p className="mt-2 text-3xl font-bold tabular-nums text-sky-300">
                        {libraryInsights.pipelineCount}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Pending or actively researching — check back or nudge with Light/Deep.
                      </p>
                    </div>
                  </div>
                  {libraryInsights.bullets.length > 0 && (
                    <ul className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                      {libraryInsights.bullets.map((b, i) => (
                        <li key={i} className="flex gap-2">
                          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary/80" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {topPickLead && libraryInsights.readyCount > 0 && (
                    <p className="text-xs text-violet-200/90">
                      <span className="font-semibold text-violet-100">Suggested next session: </span>
                      {topPickLead.full_name}
                      {topPickLead.company_name ? ` · ${topPickLead.company_name}` : ''}
                      {topPickLead.job_title ? ` · ${topPickLead.job_title}` : ''}
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Search & Filter */}
              <div className="bg-card/90 backdrop-blur-sm rounded-2xl p-2 pl-4 pr-2 flex flex-col md:flex-row items-center gap-4 shadow-sm border border-border/80">
                <Search className="w-4 h-4 text-muted-foreground" />
                <input
                  placeholder="Search leads..."
                  className="flex-1 bg-transparent border-none outline-none text-sm h-10"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />

                <div className="w-px h-5 bg-border" />

                <div className="flex flex-wrap items-center gap-2 bg-muted/80 p-1 rounded-xl">
                  {(['all', 'completed', 'pending', 'failed'] as StatusFilter[]).map(tab => {
                    const label =
                      tab === 'completed' ? 'Ready' : tab === 'pending' ? 'Pending' : tab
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
                <div className="flex items-center gap-1 bg-muted/80 p-1 rounded-xl shrink-0">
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
                <div className="bg-card/90 backdrop-blur-sm rounded-2xl border border-border/80 shadow-elevated overflow-hidden not-italic">
                  {selectedLeadIds.length > 0 && (
                    <div
                      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-4 py-3 border-b border-border bg-primary/5"
                      role="region"
                      aria-label="Bulk actions for selected leads"
                    >
                      <p className="text-sm font-medium text-foreground">
                        <span className="font-bold text-primary tabular-nums">
                          {selectedLeadIds.length}
                        </span>{' '}
                        lead{selectedLeadIds.length === 1 ? '' : 's'} selected
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-xl"
                          onClick={clearSelection}
                        >
                          Clear selection
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          className="rounded-xl gap-1.5"
                          onClick={() => setBulkDeleteOpen(true)}
                        >
                          <Trash2 className="w-4 h-4" />
                          Delete selected
                        </Button>
                      </div>
                    </div>
                  )}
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
                    onSelectAll={selectAllLeads}
                    onClearSelection={clearSelection}
                  />
                  {!loading && (
                    <DataTablePagination
                      currentPage={listPage}
                      totalPages={leadsTotalPages}
                      totalItems={filteredLeads.length}
                      itemsPerPage={LEADS_PER_PAGE}
                      onPageChange={setListPage}
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Scouting Report Panel */}
          {selectedLead && (
            <div className="w-[min(100vw,460px)] min-w-[min(100%,380px)] border-l border-border/60 bg-card/30 backdrop-blur-sm shrink-0 overflow-hidden flex flex-col">
              <ScoutingReportPanel
                lead={selectedLead}
                report={scoutingReport}
                loading={loadingReport}
                error={reportError}
                isCallActive={isCallActive}
                researchProgress={researchProgress}
                researchingLeadId={researchingLeadId}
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

        <BulkDeleteLeadsModal
          count={selectedLeadIds.length}
          isOpen={bulkDeleteOpen}
          onClose={() => !isBulkDeleting && setBulkDeleteOpen(false)}
          onConfirm={executeBulkDeleteLeads}
          isDeleting={isBulkDeleting}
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
