'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { useAuthStore } from '@/store/authStore'
import { useLeadsStore } from '@/store/leadsStore'
import { LeadCreate } from '@/types'
import {
  ArrowLeft,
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

  // Load data
  useEffect(() => {
    const csvDataStr = sessionStorage.getItem('csvData')
    if (!csvDataStr) {
      router.push('/leads/import')
      return
    }

    try {
      const csvData: ParsedCSV = JSON.parse(csvDataStr)
      const leadsData: LeadRow[] = csvData.rows.map((row, index) => ({
        id: `lead-${index}`,
        name: row[0] || 'Unknown Name',
        company: row[1] || '',
        role: row[2] || '',
        email: row[3] || '',
        phone: row[4] || '',
        linkedin: row[5] || '',
        selected: false,
      }))
      setLeads(leadsData)
    } catch (err) {
      console.error('Failed to parse CSV data', err)
      router.push('/leads/import')
    }
  }, [router])

  // Poll for research completion
  useEffect(() => {
    if (!pollingActive || !showResearchModal) return

    const pollInterval = setInterval(async () => {
      try {
        const token = await getToken()
        if (!token) return

        console.log('📊 Polling for status update...')
        await fetchLeads(token)
        
        // Get fresh leads from store
        const currentLeads = useLeadsStore.getState().leads
        console.log('📦 Total leads in store:', currentLeads.length)
        console.log('📧 Looking for emails:', importedEmails)

        // Check if all imported leads are done (completed or failed)
        const matchedLeads = currentLeads.filter(bl => 
          bl.email && importedEmails.includes(bl.email)
        )
        
        console.log('✅ Matched leads:', matchedLeads.length, matchedLeads.map(l => ({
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

        console.log('🎯 All emails ready?', allEmailsReady)

        if (allEmailsReady && matchedLeads.length > 0) {
          console.log('✅ All leads processed!')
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

      // Prepare leads for import
      const leadsToImport: LeadCreate[] = selectedLeads.map(lead => {
        const nameParts = lead.name.trim().split(/\s+/)
        const firstName = nameParts[0] || ''
        const lastName = nameParts.slice(1).join(' ') || ''

        return {
          first_name: firstName,
          last_name: lastName,
          email: lead.email || undefined,
          phone: lead.phone || undefined,
          company_name: lead.company || undefined,
          job_title: lead.role || undefined,
          linkedin_url: lead.linkedin || undefined,
        }
      })

      console.log('🚀 Importing leads...')
      const result = await importLeads(leadsToImport, token)
      console.log('✅ Import result:', result)

      // Save emails for tracking
      const emails = selectedLeads.map(l => l.email).filter(Boolean)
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
      
      console.log('🔬 Starting research for', newlyCreatedLeads.length, 'leads')
      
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
      console.error('❌ Import failed:', err)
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

  const filteredLeads = leads.filter(lead =>
    lead.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    lead.company.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const selectedCount = leads.filter(l => l.selected).length
  const allSelected = leads.length > 0 && leads.every(l => l.selected)

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex-1 overflow-hidden bg-[#F6F0FF] p-6 flex flex-col h-screen relative">
          
          {/* --- RESEARCH MODAL --- */}
          {showResearchModal && (
            <div className="absolute inset-0 z-[100] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-[24px] shadow-2xl p-8 max-w-[480px] w-full flex flex-col items-center animate-in zoom-in-95 duration-300">
                
                {importError ? (
                  // Error State
                  <>
                    <div className="mb-6">
                      <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
                        <AlertCircle className="w-8 h-8 text-red-600" />
                      </div>
                    </div>

                    <h2 className="text-xl font-bold text-red-600 uppercase mb-2 tracking-wide">
                      IMPORT FAILED
                    </h2>
                    <p className="text-sm text-gray-600 mb-6 text-center max-w-[90%]">
                      {importError}
                    </p>

                    <div className="flex gap-3 w-full">
                      <button
                        onClick={handleCancel}
                        className="flex-1 px-6 py-3 rounded-lg font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
                      >
                        CANCEL
                      </button>
                      <button
                        onClick={handleRetry}
                        className="flex-1 px-6 py-3 rounded-lg font-bold text-white bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:from-[#6D28D9] hover:to-[#5B21B6] transition-all"
                      >
                        RETRY
                      </button>
                    </div>
                  </>
                ) : isProcessing ? (
                  // Uploading State
                  <>
                    <div className="mb-6 relative">
                      <div className="w-16 h-16 border-[5px] border-[#F3E8FF] rounded-full"></div>
                      <div className="w-16 h-16 border-[5px] border-[#8B5CF6] border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
                    </div>

                    <h2 className="text-xl font-bold text-[#8B5CF6] uppercase mb-2 tracking-wide">
                      UPLOADING LEADS
                    </h2>
                    <p className="text-sm text-gray-500 mb-4 text-center">
                      Sending {selectedCount} leads to the server...
                    </p>
                  </>
                ) : (
                  // Research in Progress State
                  <>
                    <div className="mb-6 relative">
                      <div className="w-16 h-16 border-[5px] border-[#F3E8FF] rounded-full"></div>
                      <div className="w-16 h-16 border-[5px] border-[#8B5CF6] border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
                    </div>

                    <h2 className="text-xl font-bold text-[#8B5CF6] uppercase mb-2 tracking-wide">
                      AI RESEARCH IN PROGRESS
                    </h2>
                    <p className="text-sm text-gray-500 mb-6 text-center max-w-[85%]">
                      Our AI is researching companies, analyzing LinkedIn profiles, and creating personalized training scenarios...
                    </p>

                    {/* Progress Stats */}
                    <div className="w-full bg-gray-50 rounded-xl p-4 mb-6">
                      <div className="grid grid-cols-3 gap-4 text-center">
                        <div>
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <Loader2 className="w-4 h-4 text-orange-500 animate-spin" />
                            <span className="text-2xl font-bold text-orange-600">{statusCounts.pending}</span>
                          </div>
                          <p className="text-xs text-gray-600 font-medium">Researching</p>
                        </div>
                        <div>
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <Check className="w-4 h-4 text-green-500" />
                            <span className="text-2xl font-bold text-green-600">{statusCounts.completed}</span>
                          </div>
                          <p className="text-xs text-gray-600 font-medium">Ready</p>
                        </div>
                        <div>
                          <div className="flex items-center justify-center gap-2 mb-1">
                            <AlertCircle className="w-4 h-4 text-red-500" />
                            <span className="text-2xl font-bold text-red-600">{statusCounts.failed}</span>
                          </div>
                          <p className="text-xs text-gray-600 font-medium">Failed</p>
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full mb-4">
                      <div className="flex justify-between text-xs font-bold mb-2">
                        <span className="text-gray-600">Progress</span>
                        <span className="text-[#8B5CF6]">
                          {statusCounts.completed + statusCounts.failed}/{statusCounts.total}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] transition-all duration-500"
                          style={{ 
                            width: `${statusCounts.total > 0 
                              ? ((statusCounts.completed + statusCounts.failed) / statusCounts.total) * 100 
                              : 0}%` 
                          }}
                        ></div>
                      </div>
                    </div>

                    <p className="text-xs text-gray-400 text-center">
                      This typically takes 30-60 seconds per lead
                    </p>
                    <p className="text-xs text-gray-400 text-center mt-2">
                      You can close this and check the Leads page - research continues in the background
                    </p>
                  </>
                )}

              </div>
            </div>
          )}

          <div className="max-w-6xl mx-auto w-full h-full flex flex-col">
            
            {/* Header */}
            <div className="mb-4 flex-shrink-0">
              <div className="flex items-center gap-4 mb-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => router.push('/leads/import')}
                  className="rounded-full w-10 h-10 bg-[#8B5CF6] text-white hover:bg-[#7C3AED]"
                >
                  <ArrowLeft className="w-5 h-5" />
                </Button>
                <div className="flex flex-col">
                  <h1 className="text-2xl font-bold text-[#8B5CF6] uppercase leading-none">
                    SELECT LEADS
                  </h1>
                  <p className="text-gray-500 text-sm font-medium mt-1">
                    Choose leads to import for training
                  </p>
                </div>
              </div>
            </div>

            {/* Main Card */}
            <div className="bg-white rounded-xl border border-[#8B5CF6] p-6 shadow-sm flex-1 flex flex-col min-h-0 relative z-10">
              
              {/* Toolbar */}
              <div className="flex items-center justify-between gap-4 mb-4 flex-shrink-0">
                <div className="relative flex-1 max-w-3xl">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input 
                    placeholder="Search..." 
                    className="pl-10 bg-gray-50 border-gray-200 h-10 rounded-lg focus-visible:ring-[#8B5CF6]"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <Button 
                  onClick={handleSelectAll}
                  variant="outline"
                  className="border-gray-300 text-gray-700 hover:bg-gray-50 bg-white px-6 h-10 rounded-lg font-medium"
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
                        ? 'bg-[#F3E8FF]/40 border-[#8B5CF6]' 
                        : 'bg-[#F8F9FA] border-transparent'
                      }
                    `}
                  >
                    <div className="pt-1">
                      <Checkbox 
                        checked={lead.selected}
                        onCheckedChange={() => handleToggleLead(lead.id)}
                        className="w-5 h-5 border-gray-400 data-[state=checked]:bg-[#8B5CF6] data-[state=checked]:border-[#8B5CF6]"
                      />
                    </div>

                    <div className="w-10 h-10 rounded-full bg-[#8B5CF6] flex items-center justify-center text-white flex-shrink-0 mt-0.5">
                      <User className="w-5 h-5" />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-bold text-gray-900 text-base leading-tight">{lead.name}</h3>
                          <p className="text-xs text-gray-500 font-medium">{lead.role || 'No Role Provided'}</p>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <button className="text-gray-400 hover:text-[#8B5CF6] transition-colors">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => handleDeleteLead(lead.id)}
                            className="text-gray-400 hover:text-red-500 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 text-[11px] text-gray-600 flex-wrap mt-1">
                        {lead.company && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Building2 className="w-3.5 h-3.5 text-[#8B5CF6]" />
                            <span className="truncate max-w-[150px]">{lead.company}</span>
                          </div>
                        )}
                        {lead.email && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Mail className="w-3.5 h-3.5 text-[#8B5CF6]" />
                            <span className="truncate max-w-[180px]">{lead.email}</span>
                          </div>
                        )}
                        {lead.phone && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Phone className="w-3.5 h-3.5 text-[#8B5CF6]" />
                            <span>{lead.phone}</span>
                          </div>
                        )}
                        {lead.linkedin && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Linkedin className="w-3.5 h-3.5 text-[#8B5CF6]" />
                            <span className="truncate max-w-[200px] hover:underline cursor-pointer">{lead.linkedin}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {filteredLeads.length === 0 && (
                  <div className="text-center py-10 text-gray-400 text-sm">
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
                    border-[3px] text-xl font-bold py-3 px-24 rounded-full flex items-center gap-3 shadow-[0_8px_30px_rgb(0,0,0,0.12)] transition-all transform
                    ${selectedCount > 0 && !isProcessing && !pollingActive
                      ? 'bg-white border-[#8B5CF6] text-gray-900 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]' 
                      : 'bg-white border-gray-200 text-gray-300 cursor-not-allowed'
                    }
                  `}
                >
                  CONTINUE WITH {selectedCount} LEADS <ChevronRight className="w-6 h-6" />
                </button>
              </div>

            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}