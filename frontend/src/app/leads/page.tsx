'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuthStore } from '@/store/authStore'
import type { Lead } from '@/types'
import {
  Search,
  Plus,
  User,
  Building2,
  Mail,
  MoreVertical,
  RefreshCw,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react'

// Enhanced Skeleton with shimmer effect
const LeadCardSkeleton = () => (
  <div className="bg-white rounded-2xl p-6 border-2 border-gray-100 relative overflow-hidden">
    {/* Shimmer effect */}
    <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white to-transparent opacity-50"></div>
    
    <div className="flex justify-between items-start mb-4">
      <div className="h-6 bg-gray-200 rounded w-24 animate-pulse"></div>
      <div className="h-6 w-6 bg-gray-200 rounded-full animate-pulse"></div>
    </div>
    <div className="space-y-3 mb-6">
      <div className="h-5 bg-gray-200 rounded w-3/4 animate-pulse"></div>
      <div className="h-4 bg-gray-200 rounded w-1/2 animate-pulse"></div>
      <div className="space-y-2 mt-4">
        <div className="h-3 bg-gray-200 rounded w-2/3 animate-pulse"></div>
        <div className="h-3 bg-gray-200 rounded w-3/4 animate-pulse"></div>
      </div>
    </div>
    <div className="h-10 bg-gray-200 rounded-full w-full animate-pulse"></div>
    
    <style jsx>{`
      @keyframes shimmer {
        100% {
          transform: translateX(100%);
        }
      }
    `}</style>
  </div>
)

type StatusFilter = 'all' | 'completed' | 'pending' | 'failed'

export default function LeadsPage() {
  const router = useRouter()
  const { getToken } = useAuthStore()
  
  const [leads, setLeads] = useState<Lead[]>([])
  const [loading, setLoading] = useState(true) 
  const [error, setError] = useState<string | null>(null)
  
  const [activeTab, setActiveTab] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [retryingLeadId, setRetryingLeadId] = useState<string | null>(null)
  
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

  // Prevent double-fetch in dev mode
  const hasLoadedRef = useRef(false)

  useEffect(() => {
    if (hasLoadedRef.current) return
    hasLoadedRef.current = true
    loadLeads()
  }, [])

  // Smart polling - only refresh pending leads
  useEffect(() => {
    const pendingLeads = leads.filter(lead => lead.enrichment_status === 'pending')
    if (pendingLeads.length === 0) return
    
    const interval = setInterval(() => {
      refreshPendingLeads(pendingLeads.map(l => l.id))
    }, 5000)
    
    return () => clearInterval(interval)
  }, [leads])

  const loadLeads = async () => {
    try {
      setLoading(true)
      const token = await getToken()
      if (!token) {
        setError('Not authenticated')
        return
      }

      console.log('📊 Loading leads...')
      const startTime = performance.now()
      
      // Load 50 leads (good balance between speed and quantity)
      const response = await fetch(`${apiUrl}/api/intelligence/leads?per_page=50`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })

      if (!response.ok) throw new Error('Failed to load leads')

      const data = await response.json()
      setLeads(data.leads || [])
      
      const loadTime = performance.now() - startTime
      console.log(`✅ Loaded ${data.leads?.length || 0} leads in ${loadTime.toFixed(0)}ms`)
      
    } catch (err: any) {
      console.error('Error loading leads:', err)
      setError(err.message || 'Failed to load leads')
    } finally {
      setLoading(false)
    }
  }

  const refreshPendingLeads = async (leadIds: string[]) => {
    try {
      const token = await getToken()
      if (!token) return

      // Batch fetch only pending leads
      const promises = leadIds.map(id =>
        fetch(`${apiUrl}/api/intelligence/leads/${id}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }).then(r => r.ok ? r.json() : null)
      )

      const updatedLeads = await Promise.all(promises)
      
      setLeads(prev => prev.map(lead => {
        const updated = updatedLeads.find((u: any) => u?.id === lead.id)
        return updated || lead
      }))
    } catch (err) {
      console.error('Error refreshing pending leads:', err)
    }
  }

  const handleStartTraining = (leadId: string) => {
    router.push(`/training/preparation?leadId=${leadId}&mode=lead`)
  }

  const handleRetryResearch = async (leadId: string) => {
    try {
      setRetryingLeadId(leadId)
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      
      await fetch(`${apiUrl}/api/intelligence/leads/${leadId}/research`, {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ tier: 'standard', force_refresh: true })
      })
      
      // Optimistically update to pending
      setLeads(prev => prev.map(lead => 
        lead.id === leadId 
          ? { ...lead, enrichment_status: 'pending' as const }
          : lead
      ))
    } catch (err: any) {
      alert(err.message || 'Failed to retry research')
    } finally {
      setRetryingLeadId(null)
    }
  }

  const handleDeleteLead = async (leadId: string) => {
    if (!confirm('Are you sure you want to delete this lead?')) return
    
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      
      await fetch(`${apiUrl}/api/intelligence/leads/${leadId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      })
      
      // Optimistically remove from UI
      setLeads(prev => prev.filter(l => l.id !== leadId))
      setOpenMenuId(null)
    } catch (err: any) {
      alert(err.message || 'Failed to delete lead')
    }
  }

  // Client-side filtering (instant!)
  const filteredLeads = leads.filter(lead => {
    const matchesStatus = activeTab === 'all' || lead.enrichment_status === activeTab
    const matchesSearch = !searchQuery ||
      lead.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.company_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.job_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.email?.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesStatus && matchesSearch
  })

  const counts = {
    all: leads.length,
    completed: leads.filter(l => l.enrichment_status === 'completed').length,
    pending: leads.filter(l => l.enrichment_status === 'pending').length,
    failed: leads.filter(l => l.enrichment_status === 'failed').length,
  }

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'completed':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 border border-green-300 flex items-center gap-1 w-fit">
            <CheckCircle2 className="w-3 h-3" />
            READY
          </span>
        )
      case 'pending':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-700 border border-orange-300 flex items-center gap-1 w-fit">
            <RefreshCw className="w-3 h-3 animate-spin" />
            PENDING
          </span>
        )
      case 'failed':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700 border border-red-300 flex items-center gap-1 w-fit">
            <AlertCircle className="w-3 h-3" />
            FAILED
          </span>
        )
      default:
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-700 border border-gray-300 flex items-center gap-1 w-fit">
            <Clock className="w-3 h-3" />
            NEW
          </span>
        )
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-[#F6F0FF] p-8 overflow-auto min-h-screen">
          <div className="max-w-7xl mx-auto">
            
            {/* Header - Renders INSTANTLY */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h1 className="text-3xl font-bold text-[#8B5CF6] uppercase">SELECT LEAD TO TRAIN</h1>
                  <p className="text-gray-600 mt-1">Choose a lead to start your training session</p>
                </div>
                <button
                  onClick={() => router.push('/leads/import')}
                  className="px-6 py-3 rounded-full font-bold text-white bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:from-[#6D28D9] hover:to-[#5B21B6] transition-all shadow-lg hover:shadow-xl flex items-center gap-2"
                >
                  <Plus className="w-5 h-5" />
                  UPLOAD NEW LEADS
                </button>
              </div>

              {/* Status Tabs */}
              <div className="flex gap-2">
                {(['all', 'completed', 'pending', 'failed'] as StatusFilter[]).map((status) => (
                  <button
                    key={status}
                    onClick={() => setActiveTab(status)}
                    className={`px-6 py-2 rounded-full font-bold text-sm transition-all ${
                      activeTab === status
                        ? 'bg-white text-[#8B5CF6] border-2 border-[#8B5CF6] shadow-md'
                        : 'bg-white/50 text-gray-600 border-2 border-transparent hover:bg-white'
                    }`}
                  >
                    {status.toUpperCase()} ({loading ? '...' : counts[status]})
                  </button>
                ))}
              </div>
            </div>

            {/* Search Bar */}
            <div className="mb-6 relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <Input
                placeholder="Search leads by name, company, role, or email..."
                className="pl-12 bg-white border-2 border-gray-200 h-12 rounded-xl focus-visible:ring-[#8B5CF6] focus-visible:border-[#8B5CF6]"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Content Area - Shows skeletons while loading */}
            {error ? (
              <div className="bg-white rounded-2xl p-12 text-center border-2 border-red-200">
                <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-red-600 mb-2">Error Loading Leads</h3>
                <p className="text-red-500 mb-6">{error}</p>
                <Button onClick={loadLeads} className="bg-[#8B5CF6] hover:bg-[#7C3AED]">
                  Retry
                </Button>
              </div>
            ) : loading ? (
              // Skeleton Grid
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[...Array(6)].map((_, i) => (
                  <LeadCardSkeleton key={i} />
                ))}
              </div>
            ) : filteredLeads.length === 0 ? (
              // Empty State
              <div className="bg-white rounded-2xl p-12 text-center border-2 border-gray-200">
                <User className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-gray-400 mb-2">No leads found</h3>
                <p className="text-gray-500 mb-6">
                  {searchQuery ? 'Try adjusting your search' : 'Upload some leads to get started'}
                </p>
                {!searchQuery && (
                  <button
                    onClick={() => router.push('/leads/import')}
                    className="px-6 py-3 rounded-full font-bold text-white bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:from-[#6D28D9] hover:to-[#5B21B6] transition-all shadow-lg"
                  >
                    UPLOAD NEW LEADS
                  </button>
                )}
              </div>
            ) : (
              // Lead Cards Grid
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className={`bg-white rounded-2xl p-6 border-2 transition-all hover:shadow-lg relative ${
                      lead.enrichment_status === 'completed'
                        ? 'border-green-200 hover:border-green-300'
                        : lead.enrichment_status === 'pending'
                        ? 'border-orange-200 hover:border-orange-300'
                        : lead.enrichment_status === 'failed'
                        ? 'border-red-200 hover:border-red-300'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {/* Three-dot menu */}
                    <div className="absolute top-4 right-4">
                      <button
                        onClick={() => setOpenMenuId(openMenuId === lead.id ? null : lead.id)}
                        className="p-1 rounded-full hover:bg-gray-100 transition-colors"
                      >
                        <MoreVertical className="w-5 h-5 text-gray-400" />
                      </button>
                      
                      {openMenuId === lead.id && (
                        <div className="absolute right-0 mt-2 w-40 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-10">
                          <button
                            onClick={() => handleDeleteLead(lead.id)}
                            className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2 text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Status Badge */}
                    <div className="mb-4">
                      {getStatusBadge(lead.enrichment_status)}
                    </div>

                    {/* Lead Info */}
                    <div className="mb-4">
                      <h3 className="font-bold text-lg text-gray-900 mb-1">{lead.full_name}</h3>
                      {lead.job_title && (
                        <p className="text-sm text-gray-600 mb-2">{lead.job_title}</p>
                      )}
                      
                      <div className="space-y-2 text-xs text-gray-600">
                        {lead.company_name && (
                          <div className="flex items-center gap-2">
                            <Building2 className="w-3.5 h-3.5 text-[#8B5CF6]" />
                            <span className="truncate">{lead.company_name}</span>
                          </div>
                        )}
                        {lead.email && (
                          <div className="flex items-center gap-2">
                            <Mail className="w-3.5 h-3.5 text-[#8B5CF6]" />
                            <span className="truncate">{lead.email}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="mt-4">
                      {lead.enrichment_status === 'completed' && (
                        <button
                          onClick={() => handleStartTraining(lead.id)}
                          className="w-full px-4 py-2 rounded-full font-bold text-sm text-white bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:from-[#6D28D9] hover:to-[#5B21B6] transition-all shadow-md hover:shadow-lg"
                        >
                          START TRAINING
                        </button>
                      )}
                      {lead.enrichment_status === 'pending' && (
                        <button
                          disabled
                          className="w-full px-4 py-2 rounded-full font-bold text-sm text-gray-400 bg-gray-100 cursor-not-allowed flex items-center justify-center gap-2"
                        >
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          PROCESSING...
                        </button>
                      )}
                      {lead.enrichment_status === 'failed' && (
                        <button
                          onClick={() => handleRetryResearch(lead.id)}
                          disabled={retryingLeadId === lead.id}
                          className="w-full px-4 py-2 rounded-full font-bold text-sm text-white bg-red-500 hover:bg-red-600 transition-colors disabled:bg-red-300 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-md"
                        >
                          {retryingLeadId === lead.id ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin" />
                              RETRYING...
                            </>
                          ) : (
                            'RETRY RESEARCHING'
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}