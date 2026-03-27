'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { useAuthStore } from '@/store/authStore'
import { useLeadsStore } from '@/store/leadsStore'
import { LeadCreate } from '@/types'
import {
  validateParsedLeadCsv,
  getLeadCsvColumnMapping,
  buildLeadFromCsvRow,
  rowPassesCsvImportValidation,
} from '@/features/leads/csvLeadImportValidation'
import {
  Search,
  User,
  Building2,
  Mail,
  Phone,
  Linkedin,
  Pencil,
  Trash2,
  ChevronRight,
  Check,
  AlertCircle,
  Loader2,
  Clock
} from 'lucide-react'

interface ParsedCSV {
  headers: string[]
  rows: string[][]
}

interface LeadRow {
  id: string
  name: string
  role: string
  company: string
  email: string
  phone: string
  linkedin: string
  selected: boolean
}

export default function SelectLeadsPage() {
  const router = useRouter()
  const { getToken } = useAuthStore()
  const { importLeads, fetchLeads, leads: backendLeads } = useLeadsStore()
  
  const [leads, setLeads] = useState<LeadRow[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  
  // --- MODAL STATE ---
  const [showResearchModal, setShowResearchModal] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importedEmails, setImportedEmails] = useState<string[]>([])
  const [pollingActive, setPollingActive] = useState(false)

  // Load data (header-based mapping; same rules as import page)
  useEffect(() => {
    const csvDataStr = sessionStorage.getItem('csvData')
    if (!csvDataStr) {
      router.push('/leads/import')
      return
    }

    try {
      const csvData: ParsedCSV = JSON.parse(csvDataStr)
      const validation = validateParsedLeadCsv(csvData)
      if (!validation.ok) {
        sessionStorage.setItem('csvImportFlashError', validation.error)
        sessionStorage.removeItem('csvData')
        sessionStorage.removeItem('csvFileName')
        router.replace('/leads/import')
        return
      }

      const { mapping } = validation
      const leadsData: LeadRow[] = csvData.rows.map((row, index) => {
        const lead = buildLeadFromCsvRow(row, csvData.headers, mapping)
        const name =
          [lead.first_name, lead.last_name].filter(Boolean).join(' ').trim() || '—'
        return {
          id: `lead-${index}`,
          name,
          company: lead.company_name || '',
          role: lead.job_title || '',
          email: lead.email || '',
          phone: lead.phone || '',
          linkedin: lead.linkedin_url || '',
          selected: false,
        }
      })
      setLeads(leadsData)
    } catch (err) {
      console.error('Failed to parse CSV data', err)
      sessionStorage.setItem('csvImportFlashError', 'Could not read your CSV. Try uploading again.')
      router.replace('/leads/import')
    }
  }, [router])

  // Poll for research completion
  useEffect(() => {
    if (!pollingActive || !showResearchModal) return

    const pollInterval = setInterval(async () => {
      try {
        const token = await getToken()
        if (!token) return

        
        await fetchLeads(token)
        
        // Get fresh leads from store
        const currentLeads = useLeadsStore.getState().leads
        

        // Check if all imported leads are done (completed or failed)
        const matchedLeads = currentLeads.filter(bl => 
          bl.email && importedEmails.includes(bl.email)
        )
        
        console.log(' Matched leads:', matchedLeads.length, matchedLeads.map(l => ({
          id: l.id,
          email: l.email,
          status: l.enrichment_status
        })))

        // Check if ANY of the matched leads are done researching
        // This handles duplicates - as long as at least one per email is ready, we're good
        const allEmailsReady = importedEmails.every(email => {
          const leadsWithEmail = matchedLeads.filter(l => l.email === email)
          return leadsWithEmail.some(l => 
            l.enrichment_status === 'completed' || l.enrichment_status === 'failed'
          )
        })

        

        if (allEmailsReady && matchedLeads.length > 0) {
          
          setPollingActive(false)
          
          // Wait a moment to show completion, then redirect
          setTimeout(() => {
            setShowResearchModal(false)
            router.push('/leads')
          }, 1500)
        }
      } catch (err) {
        console.error('Error polling:', err)
      }
    }, 3000) // Poll every 3 seconds

    return () => clearInterval(pollInterval)
  }, [pollingActive, showResearchModal, importedEmails, fetchLeads, getToken, router])

  const handleSelectAll = () => {
    const allSelected = leads.every(lead => lead.selected)
    setLeads(leads.map(lead => ({ ...lead, selected: !allSelected })))
  }

  const handleToggleLead = (id: string) => {
    setLeads(leads.map(lead => 
      lead.id === id ? { ...lead, selected: !lead.selected } : lead
    ))
  }

  const handleDeleteLead = (id: string) => {
    setLeads(leads.filter(lead => lead.id !== id))
  }

  const handleContinue = async () => {
    const selectedLeads = leads.filter(l => l.selected)
    if (selectedLeads.length === 0) return

    setShowResearchModal(true)
    setIsProcessing(true)
    setImportError(null)

    try {
      const token = await getToken()
      if (!token) throw new Error('No authentication token')

      const csvDataStr = sessionStorage.getItem('csvData')
      if (!csvDataStr) throw new Error('CSV session expired. Go back and upload your file again.')

      const csvData: ParsedCSV = JSON.parse(csvDataStr)
      const mapping = getLeadCsvColumnMapping(csvData.headers)

      const leadsToImport: LeadCreate[] = selectedLeads
        .map(leadRow => {
          const index = Number(leadRow.id.replace(/^lead-/, ''))
          const row = csvData.rows[index]
          if (!row) return null
          const lead = buildLeadFromCsvRow(row, csvData.headers, mapping)
          if (!rowPassesCsvImportValidation(lead)) return null
          return lead
        })
        .filter((l): l is LeadCreate => l != null)

      if (leadsToImport.length === 0) {
        throw new Error(
          'None of the selected rows meet requirements (valid email, name, company, and optional field formats). Fix your CSV or select different rows.'
        )
      }

      const result = await importLeads(leadsToImport, token)
      

      // Save emails for tracking (only rows actually sent to the API)
      const emails = leadsToImport.map(l => l.email).filter(Boolean) as string[]
      setImportedEmails(emails)
      sessionStorage.setItem('recentImportEmails', JSON.stringify(emails))

      // Wait a moment for backend to create leads
      await new Promise(r => setTimeout(r, 2000))
      
      // Fetch leads to get their IDs
      await fetchLeads(token)
      
      // Get the newly created lead IDs
      const currentLeads = useLeadsStore.getState().leads
      const newlyCreatedLeads = currentLeads.filter(bl => 
        bl.email && emails.includes(bl.email)
      )
      
      
      
      // Trigger research for each lead
      const { runResearch } = useLeadsStore.getState()
      for (const lead of newlyCreatedLeads) {
        try {
          console.log('🔬 Starting research for lead:', lead.id, lead.email)
          // Don't await - let them run in parallel
          runResearch(lead.id, token).catch(err => {
            console.error('Research failed for', lead.id, err)
          })
        } catch (err) {
          console.error('Failed to start research for', lead.id, err)
        }
      }

      // Start polling for completion
      setIsProcessing(false)
      setPollingActive(true)

      // Clear CSV data
      sessionStorage.removeItem('csvData')
      sessionStorage.removeItem('csvFileName')

    } catch (err: any) {
      console.error(' Import failed:', err)
      setImportError(err.message || 'Failed to import leads')
      setIsProcessing(false)
      setPollingActive(false)
    }
  }

  const handleCancel = () => {
    setShowResearchModal(false)
    setImportError(null)
    setIsProcessing(false)
    setPollingActive(false)
  }

  const handleRetry = () => {
    setImportError(null)
    handleContinue()
  }

  // Get status counts for modal
  const getStatusCounts = () => {
    if (!pollingActive || importedEmails.length === 0) {
      return { total: 0, pending: 0, completed: 0, failed: 0 }
    }

    // Get fresh leads from store
    const currentLeads = useLeadsStore.getState().leads
    const matchedLeads = currentLeads.filter(bl => 
      bl.email && importedEmails.includes(bl.email)
    )

    // For each unique email, count its best status (prefer completed > failed > pending)
    const emailStatuses = importedEmails.map(email => {
      const leadsWithEmail = matchedLeads.filter(l => l.email === email)
      if (leadsWithEmail.length === 0) return 'pending'
      
      // If any is completed, count as completed
      if (leadsWithEmail.some(l => l.enrichment_status === 'completed')) return 'completed'
      // If any is failed, count as failed
      if (leadsWithEmail.some(l => l.enrichment_status === 'failed')) return 'failed'
      // Otherwise pending
      return 'pending'
    })

    return {
      total: importedEmails.length,
      pending: emailStatuses.filter(s => s === 'pending').length,
      completed: emailStatuses.filter(s => s === 'completed').length,
      failed: emailStatuses.filter(s => s === 'failed').length,
    }
  }

  const statusCounts = getStatusCounts()

  const filteredLeads = leads.filter(lead => {
    const q = searchQuery.toLowerCase()
    return (
      lead.name.toLowerCase().includes(q) ||
      lead.company.toLowerCase().includes(q) ||
      lead.email.toLowerCase().includes(q)
    )
  })

  const selectedCount = leads.filter(l => l.selected).length
  const allSelected = leads.length > 0 && leads.every(l => l.selected)

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex-1 overflow-hidden bg-muted p-6 flex flex-col h-screen relative">
          
          {/* --- RESEARCH MODAL --- */}
          {showResearchModal && (
            <div className="absolute inset-0 z-[100] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-card rounded-[24px] shadow-2xl p-8 max-w-[480px] w-full flex flex-col items-center animate-in zoom-in-95 duration-300">
                
                {importError ? (
                  // Error State
                  <>
                    <div className="mb-6">
                      <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center">
                        <AlertCircle className="w-8 h-8 text-destructive" />
                      </div>
                    </div>

                    <h2 className="text-xl font-bold text-destructive mb-2">
                      Import failed
                    </h2>
                    <p className="text-sm text-muted-foreground mb-6 text-center max-w-[90%]">
                      {importError}
                    </p>

                    <div className="flex gap-3 w-full">
                      <button
                        onClick={handleCancel}
                        className="flex-1 px-6 py-3 rounded-xl font-bold text-foreground bg-muted hover:bg-muted/80 border border-border transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleRetry}
                        className="flex-1 px-6 py-3 rounded-xl font-bold text-primary-foreground bg-primary hover:bg-primary-hover transition-all shadow-btn-3d"
                      >
                        Retry
                      </button>
                    </div>
                  </>
                ) : isProcessing ? (
                  // Uploading State
                  <>
                    <div className="mb-6 relative">
                      <div className="w-16 h-16 border-[5px] border-primary/10 rounded-full"></div>
                      <div className="w-16 h-16 border-[5px] border-primary border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
                    </div>

                    <h2 className="text-xl font-bold text-foreground mb-2">
                      Uploading leads
                    </h2>
                    <p className="text-sm text-muted-foreground mb-4 text-center">
                      Sending {selectedCount} leads to the server...
                    </p>
                  </>
                ) : (
                  // Research in Progress State
                  <>
                    <div className="mb-6 relative">
                      <div className="w-16 h-16 border-[5px] border-primary/10 rounded-full"></div>
                      <div className="w-16 h-16 border-[5px] border-primary border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
                    </div>

                    <h2 className="text-xl font-bold text-foreground mb-2">
                      AI research in progress
                    </h2>
                    <p className="text-sm text-muted-foreground mb-6 text-center max-w-[85%]">
                      Our AI is researching companies, analyzing LinkedIn profiles, and creating personalized training scenarios...
                    </p>

                    {/* Progress Stats */}
                    <div className="w-full bg-muted rounded-xl p-4 mb-6">
                      <div className="grid grid-cols-3 gap-4 text-center">
                        <div>
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <Loader2 className="w-4 h-4 text-warning animate-spin" />
                            <span className="text-2xl font-bold text-warning">{statusCounts.pending}</span>
                          </div>
                          <p className="text-xs text-muted-foreground font-medium">Researching</p>
                        </div>
                        <div>
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <Check className="w-4 h-4 text-success" />
                            <span className="text-2xl font-bold text-success">{statusCounts.completed}</span>
                          </div>
                          <p className="text-xs text-muted-foreground font-medium">Ready</p>
                        </div>
                        <div>
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <AlertCircle className="w-4 h-4 text-destructive" />
                            <span className="text-2xl font-bold text-destructive">{statusCounts.failed}</span>
                          </div>
                          <p className="text-xs text-muted-foreground font-medium">Failed</p>
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full mb-4">
                      <div className="flex justify-between text-xs font-bold mb-2">
                        <span className="text-muted-foreground">Progress</span>
                        <span className="text-primary">
                          {statusCounts.completed + statusCounts.failed}/{statusCounts.total}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all duration-500 rounded-full"
                          style={{
                            width: `${statusCounts.total > 0
                              ? ((statusCounts.completed + statusCounts.failed) / statusCounts.total) * 100
                              : 0}%`
                          }}
                        ></div>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground text-center">
                      This typically takes 30-60 seconds per lead
                    </p>
                    <p className="text-xs text-muted-foreground text-center mt-2">
                      You can close this and check the Leads page — research continues in the background
                    </p>
                  </>
                )}

              </div>
            </div>
          )}

          <div className="max-w-6xl mx-auto w-full h-full flex flex-col">
            
            {/* Header */}
            <div className="mb-4 flex-shrink-0">
              <div className="flex items-center gap-4">
                <TrainingFlowBackButton href="/leads/import" ariaLabel="Back to Import Leads" />
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold text-foreground tracking-tight">
                    Select Leads
                  </h1>
                  <p className="text-muted-foreground text-sm mt-1">
                    Choose leads to import for training
                  </p>
                </div>
              </div>
            </div>

            {/* Main Card */}
            <div className="bg-card rounded-xl border border-border p-6 shadow-sm flex-1 flex flex-col min-h-0 relative z-10">
              
              {/* Toolbar */}
              <div className="flex items-center justify-between gap-4 mb-4 flex-shrink-0">
                <div className="relative flex-1 max-w-3xl">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input 
                    placeholder="Search..." 
                    className="pl-10 bg-muted border-border h-10 rounded-lg focus-visible:ring-primary"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <Button 
                  onClick={handleSelectAll}
                  variant="outline"
                  className="border-border-strong text-foreground hover:bg-muted bg-card px-6 h-10 rounded-lg font-medium"
                >
                  {allSelected ? 'Deselect All' : 'Select All'}
                </Button>
              </div>

              {/* Leads List */}
              <div className="flex-1 overflow-y-auto pr-2 space-y-3">
                {filteredLeads.map((lead) => (
                  <div 
                    key={lead.id}
                    className={`
                      rounded-xl p-4 flex items-start gap-4 transition-all group border-2 relative
                      ${lead.selected 
                        ? 'bg-primary/10 border-primary' 
                        : 'bg-muted border-transparent'
                      }
                    `}
                  >
                    <div className="pt-1">
                      <Checkbox 
                        checked={lead.selected}
                        onCheckedChange={() => handleToggleLead(lead.id)}
                        className="w-5 h-5 border-border-strong data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                      />
                    </div>

                    <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-white flex-shrink-0 mt-0.5">
                      <User className="w-5 h-5" />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-bold text-foreground text-base leading-tight">{lead.name}</h3>
                          <p className="text-xs text-muted-foreground font-medium">{lead.role || 'No Role Provided'}</p>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <button className="text-muted-foreground hover:text-primary transition-colors">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => handleDeleteLead(lead.id)}
                            className="text-muted-foreground hover:text-red-500 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 text-[11px] text-muted-foreground flex-wrap mt-1">
                        {lead.company && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Building2 className="w-3.5 h-3.5 text-primary" />
                            <span className="truncate max-w-[150px]">{lead.company}</span>
                          </div>
                        )}
                        {lead.email && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Mail className="w-3.5 h-3.5 text-primary" />
                            <span className="truncate max-w-[180px]">{lead.email}</span>
                          </div>
                        )}
                        {lead.phone && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Phone className="w-3.5 h-3.5 text-primary" />
                            <span>{lead.phone}</span>
                          </div>
                        )}
                        {lead.linkedin && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Linkedin className="w-3.5 h-3.5 text-primary" />
                            <span className="truncate max-w-[200px] hover:underline cursor-pointer">{lead.linkedin}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {filteredLeads.length === 0 && (
                  <div className="text-center py-10 text-muted-foreground text-sm">
                    No leads found matching "{searchQuery}"
                  </div>
                )}
              </div>

              {/* Footer Button */}
              <div className="flex justify-center mt-6 flex-shrink-0">
                <button
                  onClick={handleContinue}
                  disabled={selectedCount === 0 || isProcessing || pollingActive}
                  className={`
                    text-sm font-bold py-3 px-12 rounded-xl flex items-center gap-2 transition-all
                    ${selectedCount > 0 && !isProcessing && !pollingActive
                      ? 'bg-primary text-primary-foreground hover:bg-primary-hover shadow-btn-3d'
                      : 'bg-muted text-muted-foreground border border-border cursor-not-allowed'
                    }
                  `}
                >
                  Continue with {selectedCount} leads <ChevronRight className="w-4 h-4" />
                </button>
              </div>

            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}