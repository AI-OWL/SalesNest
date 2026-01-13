'use client'

import { useEffect, useCallback } from 'react'
import { Lead } from '@/types'
import { Checkbox } from '@/components/ui/checkbox'
import { Loader2, UserPlus } from 'lucide-react'
import { LeadRow } from './LeadRow'
import { useLeadsStore } from '@/store/leadsStore'
import { useAuthStore } from '@/store/authStore'

interface LeadsTableProps {
  onLeadClick: (lead: Lead) => void
  onResearch: (lead: Lead) => void
  onCall: (lead: Lead) => void
  onViewReport?: (lead: Lead) => void  // NEW: Optional for now
}

export function LeadsTable({ onLeadClick, onResearch, onCall, onViewReport }: LeadsTableProps) {
  const { getToken, session, initialized } = useAuthStore()

  const {
    leads,
    loading,
    error,
    pagination,
    selectedLeadIds,
    deleteLead,
    toggleLeadSelection,
    selectAllLeads,
    clearSelection,
  } = useLeadsStore()

  // Handle delete
  const handleDelete = async (leadId: string) => {
    const token = await getToken()
    if (token) {
      await deleteLead(leadId, token)
    }
  }

  // Check if all visible leads are selected
  const allSelected = leads.length > 0 && leads.every(l => selectedLeadIds.includes(l.id))

  return (
    <div className="flex flex-col h-full">
      
      {/* Table Header */}
      <div className="flex items-center gap-4 px-4 py-3 bg-neutral-50 border-b sticky top-0 z-10">
        <Checkbox
          checked={allSelected}
          onCheckedChange={() => {
            if (allSelected) {
              clearSelection()
            } else {
              selectAllLeads()
            }
          }}
        />
        <div className="flex-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider">
          Name
        </div>
        <div className="hidden md:block flex-1 text-xs font-semibold text-neutral-600 uppercase tracking-wider">
          Company
        </div>
        <div className="w-32 text-xs font-semibold text-neutral-600 uppercase tracking-wider text-right">
          Status
        </div>
      </div>

      {/* Table Body */}
      <div className="flex-1 overflow-auto">
        
        {/* Loading State */}
        {loading && (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto mb-3" />
              <p className="text-muted-foreground">Loading leads...</p>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <p className="text-foreground font-medium mb-2">Failed to load leads</p>
              <p className="text-muted-foreground text-sm">{error}</p>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && leads.length === 0 && (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <UserPlus className="w-12 h-12 text-neutral-400 mx-auto mb-3" />
              <p className="text-sm text-neutral-600 mb-1">No leads yet</p>
              <p className="text-xs text-neutral-500">Import a CSV to get started</p>
            </div>
          </div>
        )}

        {/* Lead Rows */}
        {!loading && !error && leads.length > 0 && (
          <div>
            {leads.map(lead => (
              <LeadRow
                key={lead.id}
                lead={lead}
                isSelected={selectedLeadIds.includes(lead.id)}
                onSelect={() => toggleLeadSelection(lead.id)}
                onClick={() => onLeadClick(lead)}
                onEdit={() => onResearch(lead)}
                onRetry={() => onResearch(lead)}
                onCancel={() => {}}
                onDelete={() => handleDelete(lead.id)}
                onViewReport={onViewReport}
                onResearch={onResearch}  // NEW: Pass onResearch
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}