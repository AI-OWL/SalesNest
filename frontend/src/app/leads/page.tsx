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
  ArrowLeft,
  Phone,
  Link as LinkIcon,
  ChevronRight,
  X,
  Edit2,
  Sparkles
} from 'lucide-react'

// --- 1. SKELETON COMPONENT ---
const LeadCardSkeleton = () => (
  <div className="bg-card rounded-2xl p-6 border border-border h-[380px] relative overflow-hidden">
    <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white to-transparent opacity-50"></div>
    <div className="flex justify-between items-start mb-6">
      <div className="h-12 w-12 bg-muted rounded-full animate-pulse"></div>
      <div className="h-6 w-20 bg-muted rounded-full animate-pulse"></div>
    </div>
    <div className="space-y-4 mb-8">
      <div className="h-6 bg-muted rounded w-3/4 animate-pulse"></div>
      <div className="h-4 bg-muted rounded w-1/2 animate-pulse"></div>
      <div className="space-y-3 mt-6">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-4 w-4 bg-muted rounded animate-pulse"></div>
            <div className="h-4 bg-muted rounded w-full animate-pulse"></div>
          </div>
        ))}
      </div>
    </div>
    <div className="h-12 bg-muted rounded-full w-full animate-pulse mt-auto"></div>
    <style jsx>{`
      @keyframes shimmer {
        100% { transform: translateX(100%); }
      }
    `}</style>
  </div>
)

// --- 2. EDIT MODAL COMPONENT ---
interface EditModalProps {
  lead: Lead;
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, data: any) => Promise<void>;
}

const EditLeadModal = ({ lead, isOpen, onClose, onSave }: EditModalProps) => {
  const [formData, setFormData] = useState({
    fullName: lead.full_name || '',
    companyName: lead.company_name || '',
    jobTitle: lead.job_title || '',
    email: lead.email || '',
    phone: (lead as any).phone || '',
    linkedinUrl: lead.linkedin_url || ''
  });
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    
    const nameParts = formData.fullName.trim().split(' ');
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(' ') || '';

    try {
      await onSave(lead.id, {
        first_name: firstName,
        last_name: lastName,
        company_name: formData.companyName,
        job_title: formData.jobTitle,
        email: formData.email,
        phone: formData.phone,
        linkedin_url: formData.linkedinUrl
      });
      onClose();
    } catch (error) {
      console.error(error);
      alert('Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-card rounded-2xl w-full max-w-2xl shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="px-8 py-6 border-b border-border flex justify-between items-center">
          <h2 className="text-xl font-bold text-foreground">EDIT LEAD DETAILS</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-muted-foreground">
            <X className="w-6 h-6" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Full Name</label>
              <Input 
                value={formData.fullName}
                onChange={e => setFormData({...formData, fullName: e.target.value})}
                className="h-11 border-border focus:border-primary focus:ring-primary"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Company</label>
              <Input 
                value={formData.companyName}
                onChange={e => setFormData({...formData, companyName: e.target.value})}
                className="h-11 border-border focus:border-primary focus:ring-primary"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Role</label>
              <Input 
                value={formData.jobTitle}
                onChange={e => setFormData({...formData, jobTitle: e.target.value})}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Email</label>
              <Input 
                value={formData.email}
                onChange={e => setFormData({...formData, email: e.target.value})}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Phone</label>
              <Input 
                value={formData.phone}
                onChange={e => setFormData({...formData, phone: e.target.value})}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">LinkedIn URL</label>
              <Input 
                value={formData.linkedinUrl}
                onChange={e => setFormData({...formData, linkedinUrl: e.target.value})}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-full font-bold text-muted-foreground hover:bg-muted transition-colors"
              disabled={isSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-8 py-2.5 rounded-full font-bold text-white bg-primary hover:bg-primary-hover transition-colors shadow-lg shadow-soft flex items-center gap-2"
            >
              {isSaving ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /> Saving...</>
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// --- 3. DELETE MODAL COMPONENT ---
interface DeleteModalProps {
  lead: Lead | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isDeleting: boolean;
}

const DeleteLeadModal = ({ lead, isOpen, onClose, onConfirm, isDeleting }: DeleteModalProps) => {
  if (!isOpen || !lead) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-card rounded-2xl w-full max-w-md shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-border flex justify-between items-center">
          <h2 className="text-lg font-bold text-foreground">DELETE LEAD</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-muted-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">
          <p className="text-muted-foreground mb-4 text-sm">
            Are you sure you want to delete this lead?<br/>
            This action <span className="font-bold text-foreground">cannot be undone</span>.
          </p>
          <div className="bg-red-50 border border-red-100 rounded-xl p-4 mb-6">
            <div className="space-y-1">
              <p className="text-sm text-foreground">
                <span className="font-semibold text-muted-foreground w-20 inline-block">Name:</span> 
                <span className="font-bold">{lead.full_name}</span>
              </p>
              <p className="text-sm text-foreground">
                <span className="font-semibold text-muted-foreground w-20 inline-block">Company:</span> 
                <span className="font-bold">{lead.company_name}</span>
              </p>
            </div>
          </div>
          <div className="flex gap-3 justify-end">
            <button
              onClick={onClose}
              disabled={isDeleting}
              className="px-5 py-2.5 rounded-full font-bold text-sm text-muted-foreground bg-muted hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={isDeleting}
              className="px-5 py-2.5 rounded-full font-bold text-sm text-white bg-red-500 hover:bg-red-600 shadow-lg shadow-red-200 transition-all flex items-center gap-2"
            >
              {isDeleting ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /> Deleting...</>
              ) : (
                'Delete Lead'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

type StatusFilter = 'all' | 'completed' | 'pending' | 'failed'

// --- 4. MAIN PAGE ---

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
  
  // Modal States
  const [editingLead, setEditingLead] = useState<Lead | null>(null)
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
  const hasLoadedRef = useRef(false)

  useEffect(() => {
    if (hasLoadedRef.current) return
    hasLoadedRef.current = true
    loadLeads()
  }, [])

  // Smart polling - refreshes leads that are 'pending' or 'in_progress'
  useEffect(() => {
    const pendingLeads = leads.filter(lead => {
        const status = lead.enrichment_status as string;
        return status === 'pending' || status === 'in_progress' || status === 'processing';
    })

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
      const response = await fetch(`${apiUrl}/api/intelligence/leads?per_page=50`, {
        headers: { 'Authorization': `Bearer ${token}` }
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
  }

  const refreshPendingLeads = async (leadIds: string[]) => {
    try {
      const token = await getToken()
      if (!token) return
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

  // --- START RESEARCH LOGIC ---
  const handleResearch = async (leadId: string) => {
    try {
      setRetryingLeadId(leadId) // This triggers the "Researching..." state
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      
      const response = await fetch(`${apiUrl}/api/intelligence/leads/${leadId}/research`, {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ tier: 'standard', force_refresh: true })
      })

      if (!response.ok) throw new Error('Failed to start research')
      
      // Optimistically update
      setLeads(prev => prev.map(lead => 
        lead.id === leadId 
          ? { ...lead, enrichment_status: 'pending' as any } 
          : lead
      ))
    } catch (err: any) {
      alert(err.message || 'Failed to start research')
    } finally {
      setRetryingLeadId(null)
    }
  }

  // --- DELETE LOGIC ---
  const confirmDeleteLead = (lead: Lead) => {
    setLeadToDelete(lead)
    setOpenMenuId(null)
  }

  const executeDeleteLead = async () => {
    if (!leadToDelete) return
    setIsDeleting(true)
    try {
      const token = await getToken()
      const response = await fetch(`${apiUrl}/api/intelligence/leads/${leadToDelete.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      })
      if (!response.ok) throw new Error('Failed to delete lead')
      
      setLeads(prev => prev.filter(l => l.id !== leadToDelete.id))
      setLeadToDelete(null)
    } catch (err: any) {
      alert(err.message || 'Failed to delete lead')
    } finally {
      setIsDeleting(false)
    }
  }

  // --- EDIT LOGIC (OPTIMISTIC) ---
  const handleUpdateLead = async (leadId: string, updates: any) => {
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, ...updates } : l))
    getToken().then(token => {
      fetch(`${apiUrl}/api/intelligence/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      }).then(response => {
        if (!response.ok) console.error("Background save failed")
      })
    })
    return Promise.resolve()
  }

  // --- FILTERING ---
  const filteredLeads = leads.filter(lead => {
    if ((lead.source as string) === 'ai_practice') {
      return false
    }
    const status = lead.enrichment_status as string;
    const matchesStatus = activeTab === 'all' || status === activeTab
    const matchesSearch = !searchQuery ||
      lead.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.company_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.job_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.email?.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesStatus && matchesSearch
  })

  // --- COUNTS ---
  const realLeads = leads.filter(l => (l.source as string) !== 'ai_practice');
  const counts = {
    all: realLeads.length,
    completed: realLeads.filter(l => (l.enrichment_status as string) === 'completed').length,
    pending: realLeads.filter(l => (l.enrichment_status as string) === 'pending').length,
    failed: realLeads.filter(l => (l.enrichment_status as string) === 'failed').length,
  }

  const getStatusBadge = (status?: string) => {
    switch (status as string) {
      case 'completed':
        return (
          <div className="flex items-center gap-1 bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs font-bold border border-green-200">
            <CheckCircle2 className="w-3 h-3" />
            READY
          </div>
        )
      case 'pending':
        return (
          <div className="flex items-center gap-1 bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-xs font-bold border border-orange-200">
            <RefreshCw className="w-3 h-3 animate-spin" />
            PENDING
          </div>
        )
      case 'failed':
        return (
          <div className="flex items-center gap-1 bg-red-100 text-red-700 px-3 py-1 rounded-full text-xs font-bold border border-red-200">
            <AlertCircle className="w-3 h-3" />
            FAILED
          </div>
        )
      default:
        return (
          <div className="flex items-center gap-1 bg-muted text-foreground px-3 py-1 rounded-full text-xs font-bold border border-border">
            <Clock className="w-3 h-3" />
            NEW
          </div>
        )
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-muted p-6 h-screen overflow-y-auto pb-24">
          <div className="max-w-7xl mx-auto space-y-8">
            
            {/* Header */}
            <div>
              <div className="flex items-center gap-4 mb-2">
                <button 
                  onClick={() => router.back()}
                  className="p-2 rounded-full hover:bg-card/50 transition-colors"
                >
                  <ArrowLeft className="w-8 h-8 text-primary" />
                </button>
                <h1 className="text-3xl font-bold text-primary uppercase tracking-wide">
                  SELECT LEAD TO TRAIN
                </h1>
              </div>
              <p className="text-muted-foreground ml-16">Choose a lead to practice</p>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-primary/5 rounded-xl p-5 border border-primary/20 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-muted-foreground">Total Leads</p>
                  <p className="text-3xl font-bold text-primary mt-1">{loading ? '-' : counts.all}</p>
                </div>
                <User className="w-8 h-8 text-primary" />
              </div>

              <div className="bg-green-50 rounded-xl p-5 border border-green-200 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-muted-foreground">Ready</p>
                  <p className="text-3xl font-bold text-green-600 mt-1">{loading ? '-' : counts.completed}</p>
                </div>
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              </div>

              <div className="bg-orange-50 rounded-xl p-5 border border-orange-200 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-muted-foreground">Pending</p>
                  <p className="text-3xl font-bold text-orange-500 mt-1">{loading ? '-' : counts.pending}</p>
                </div>
                <Clock className="w-8 h-8 text-orange-500" />
              </div>

              <div className="bg-red-50 rounded-xl p-5 border border-red-200 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-muted-foreground">Failed</p>
                  <p className="text-3xl font-bold text-red-500 mt-1">{loading ? '-' : counts.failed}</p>
                </div>
                <AlertCircle className="w-8 h-8 text-red-500" />
              </div>
            </div>

            {/* Search & Filter */}
            <div className="bg-card rounded-2xl p-2 pl-4 pr-2 flex flex-col md:flex-row items-center gap-4 shadow-sm border border-border">
              <Search className="w-5 h-5 text-muted-foreground" />
              <input
                placeholder="Search..."
                className="flex-1 bg-transparent border-none outline-none text-sm h-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              
              <div className="flex items-center gap-2 bg-muted p-1 rounded-xl">
                {(['all', 'completed', 'pending', 'failed'] as StatusFilter[]).map((tab) => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-4 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                            activeTab === tab
                            ? 'bg-primary text-white shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        {tab === 'completed' ? 'Ready' : tab}
                    </button>
                ))}
              </div>

              <button
                onClick={() => router.push('/leads/import')}
                className="bg-card border border-border hover:bg-muted text-foreground px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Upload New Leads
              </button>
            </div>

            {/* Lead Grid */}
            {error ? (
              <div className="text-center py-12">
                <p className="text-red-500 font-medium">{error}</p>
                <Button onClick={loadLeads} className="mt-4">Retry</Button>
              </div>
            ) : loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[...Array(6)].map((_, i) => <LeadCardSkeleton key={i} />)}
              </div>
            ) : filteredLeads.length === 0 ? (
              <div className="text-center py-20 bg-card rounded-3xl border border-dashed border-border-strong">
                <User className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-xl font-bold text-muted-foreground">No leads found</h3>
                <p className="text-muted-foreground">Upload leads or adjust your filters to get started.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pb-20">
                {filteredLeads.map((lead) => {
                  
                  // CHECK IF THIS LEAD IS RESEARCHING
                  const isResearching = retryingLeadId === lead.id;

                  return (
                  <div
                    key={lead.id}
                    className="bg-card rounded-[20px] p-6 border border-primary shadow-sm hover:shadow-md transition-all flex flex-col h-full relative group"
                  >
                    {/* Card Header */}
                    <div className="flex justify-between items-start mb-4">
                      {/* Avatar */}
                      <div className="h-14 w-14 rounded-full bg-primary flex items-center justify-center text-white text-xl font-bold shrink-0">
                        {lead.first_name?.[0]}{lead.last_name?.[0]}
                      </div>
                      
                      <div className="flex flex-col items-end gap-2">
                        {getStatusBadge(lead.enrichment_status)}
                        
                        <div className="relative">
                            <button 
                                onClick={() => setOpenMenuId(openMenuId === lead.id ? null : lead.id)}
                                className="text-muted-foreground hover:text-primary"
                            >
                                <MoreVertical className="w-5 h-5" />
                            </button>
                            {openMenuId === lead.id && (
                                <div className="absolute right-0 top-6 w-40 bg-card rounded-lg shadow-xl border border-border py-1 z-10 overflow-hidden">
                                    <button
                                        onClick={() => {
                                          setEditingLead(lead)
                                          setOpenMenuId(null)
                                        }}
                                        className="w-full px-4 py-2.5 text-left text-sm text-foreground hover:bg-primary/10 hover:text-primary flex items-center gap-2 transition-colors font-medium"
                                    >
                                        <Edit2 className="w-4 h-4" /> Edit Details
                                    </button>
                                    
                                    <div className="h-px bg-muted my-1"></div>

                                    <button
                                        onClick={() => confirmDeleteLead(lead)}
                                        className="w-full px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors font-medium"
                                    >
                                        <Trash2 className="w-4 h-4" /> Delete Lead
                                    </button>
                                </div>
                            )}
                        </div>
                      </div>
                    </div>

                    {/* Name & Title */}
                    <div className="mb-6">
                      <h3 className="text-xl font-bold text-foreground leading-tight mb-1">{lead.full_name}</h3>
                      <p className="text-sm text-muted-foreground">{lead.job_title || 'Unknown Title'}</p>
                    </div>

                    {/* Details List */}
                    <div className="space-y-3 mb-8 flex-1">
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <Building2 className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">{lead.company_name || 'Unknown Company'}</span>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <Mail className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">{lead.email || 'No email provided'}</span>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <Phone className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">{(lead as any).phone || '(555) 222-3333'}</span> 
                      </div>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <LinkIcon className="w-4 h-4 text-primary shrink-0" />
                        <a href={lead.linkedin_url || '#'} target="_blank" className="truncate hover:text-primary underline decoration-border-strong">
                            {lead.linkedin_url ? 'LinkedIn Profile' : 'No LinkedIn URL'}
                        </a>
                      </div>
                    </div>

                    {/* Action Button Area */}
                    <div className="mt-auto h-[48px] relative">
                      
                      {/* CASE 1: COMPLETED */}
                      {(lead.enrichment_status as string) === 'completed' && (
                        <button
                          onClick={() => handleStartTraining(lead.id)}
                          className="w-full h-full rounded-full border-2 border-primary text-primary font-bold text-sm hover:bg-primary hover:text-white transition-all flex items-center justify-center gap-2 group/btn"
                        >
                          START TRAINING
                          <ChevronRight className="w-4 h-4 transition-transform group-hover/btn:translate-x-1" />
                        </button>
                      )}
                      
                      {/* CASE 2: PENDING / NEW (Swap on Hover) */}
                      {(!lead.enrichment_status || 
                        (lead.enrichment_status as string) === 'pending' || 
                        (lead.enrichment_status as string) === 'in_progress' || 
                        (lead.enrichment_status as string) === 'new') && (
                        <>
                          {/* Default View: Pending Badge (Hidden if Researching) */}
                          <div 
                            className={`absolute inset-0 flex items-center justify-center gap-2 bg-orange-50 text-orange-600 font-bold text-sm rounded-full border border-orange-100 transition-all duration-300 pointer-events-none 
                            ${isResearching ? 'opacity-0 scale-95' : 'opacity-100 group-hover:opacity-0 scale-100 group-hover:scale-95'}`}
                          >
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            PENDING RESEARCH...
                          </div>

                          {/* Hover View: Start Research Button (Visible if Researching) */}
                          <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleResearch(lead.id);
                            }}
                            disabled={retryingLeadId === lead.id}
                            className={`absolute inset-0 w-full h-full flex items-center justify-center gap-2 bg-primary text-white font-bold text-sm rounded-full transition-all duration-300 shadow-md hover:shadow-lg hover:bg-primary-hover
                            ${isResearching ? 'opacity-100 scale-100' : 'opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100'}`}
                          >
                             {retryingLeadId === lead.id ? (
                              <>
                                <RefreshCw className="w-4 h-4 animate-spin" /> RESEARCHING...
                              </>
                             ) : (
                              <>
                                <Sparkles className="w-4 h-4 fill-white text-white" /> START RESEARCH
                              </>
                             )}
                          </button>
                        </>
                      )}

                      {/* CASE 3: FAILED */}
                      {(lead.enrichment_status as string) === 'failed' && (
                        <button
                          onClick={() => handleResearch(lead.id)}
                          disabled={retryingLeadId === lead.id}
                          className="w-full h-full rounded-full border-2 border-red-500 text-red-500 font-bold text-sm hover:bg-red-50 transition-all flex items-center justify-center gap-2"
                        >
                          {retryingLeadId === lead.id ? (
                            <>
                                <RefreshCw className="w-4 h-4 animate-spin" /> RETRYING...
                            </>
                          ) : (
                            <>
                                <RefreshCw className="w-4 h-4" /> RETRY RESEARCHING
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* MODAL LAYERS */}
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
      </AppShell>
    </ProtectedRoute>
  )
}