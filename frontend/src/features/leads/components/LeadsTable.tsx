'use client'

import { Lead } from '@/types'
import { Checkbox } from '@/components/ui/checkbox'
import { Loader2, UserPlus } from 'lucide-react'
import { LeadRow } from './LeadRow'

interface LeadsTableProps {
  leads: Lead[]
  loading: boolean
  error: string | null
  selectedLeadIds: string[]
  onLeadClick: (lead: Lead) => void
  onResearch: (lead: Lead) => void
  onViewReport?: (lead: Lead) => void
  onEdit?: (lead: Lead) => void
  onDelete?: (lead: Lead) => void
  onToggleSelect: (leadId: string) => void
  onSelectAll: () => void
  onClearSelection: () => void
}

export function LeadsTable({
  leads,
  loading,
  error,
  selectedLeadIds,
  onLeadClick,
  onResearch,
  onViewReport,
  onEdit,
  onDelete,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
}: LeadsTableProps) {
  const allSelected = leads.length > 0 && leads.every(l => selectedLeadIds.includes(l.id))

  return (
    <div className="flex flex-col h-full">

      {/* Table Header */}
      <div className="grid grid-cols-[40px_minmax(0,1.4fr)_1fr_1fr_112px_88px] gap-4 items-center bg-muted/80 backdrop-blur-sm border-b border-border/80 sticky top-0 z-10 px-[var(--sn-density-cell-px)] py-3">
        <Checkbox
          checked={allSelected}
          onCheckedChange={() => {
            if (allSelected) {
              onClearSelection()
            } else {
              onSelectAll()
            }
          }}
        />
        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Name
        </div>
        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Company
        </div>
        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Job Title
        </div>
        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Status
        </div>
        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider text-right">
          Actions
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
              <UserPlus className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground mb-1">No leads yet</p>
              <p className="text-xs text-muted-foreground">Import a CSV to get started</p>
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
                onSelect={() => onToggleSelect(lead.id)}
                onClick={() => onLeadClick(lead)}
                onEdit={onEdit ? () => onEdit(lead) : undefined}
                onRetry={() => onResearch(lead)}
                onCancel={() => {}}
                onDelete={onDelete ? () => onDelete(lead) : undefined}
                onViewReport={onViewReport}
                onResearch={onResearch}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
