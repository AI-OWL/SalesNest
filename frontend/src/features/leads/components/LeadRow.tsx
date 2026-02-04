'use client'

/**
 * LeadRow Component
 * 
 * Single row in the leads table with status badges and action icons
 */

import { Lead } from '@/types'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Loader2, Pencil, Trash2, RefreshCw, X, Eye, Play } from 'lucide-react'
import { cn } from '@/lib/utils'

interface LeadRowProps {
  lead: Lead
  isSelected: boolean
  onSelect: (checked: boolean) => void
  onClick: () => void
  onEdit?: () => void
  onDelete?: () => void
  onRetry?: () => void
  onCancel?: () => void
  onViewReport?: (lead: Lead) => void
  onResearch?: (lead: Lead) => void  // NEW: For starting research
}

export function LeadRow({
  lead,
  isSelected,
  onSelect,
  onClick,
  onEdit,
  onDelete,
  onRetry,
  onCancel,
  onViewReport,
  onResearch,  // NEW
}: LeadRowProps) {
  const initials = lead.full_name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const getStatusBadge = () => {
    switch (lead.enrichment_status) {
      case 'in_progress':
        return (
          <Badge variant="outline" className="gap-1.5 text-neutral-700 border-neutral-300 bg-white">
            <Loader2 className="w-3 h-3 animate-spin" />
            Researching
          </Badge>
        )
      case 'completed':
        return (
          <Badge className="bg-green-100 text-green-700 hover:bg-green-100 border border-green-300">
            Ready
          </Badge>
        )
      case 'failed':
        return (
          <Badge className="bg-red-100 text-red-700 hover:bg-red-100 border border-red-300">
            Failed
          </Badge>
        )
      default:
        return (
          <Badge variant="outline" className="text-neutral-500 border-neutral-300 bg-white">
            Pending
          </Badge>
        )
    }
  }

  const getActionIcons = () => {
    switch (lead.enrichment_status) {
      case 'in_progress':
        return (
          <>
            {onCancel && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onCancel()
                }}
                className="p-1.5 hover:bg-neutral-100 rounded transition-colors"
                title="Cancel research"
              >
                <X className="w-4 h-4 text-neutral-600" />
              </button>
            )}
          </>
        )
      case 'completed':
        return (
          <>
            {/* NEW: View Report Button */}
            {onViewReport && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onViewReport(lead)
                }}
                className="p-1.5 hover:bg-green-50 rounded transition-colors"
                title="View scouting report"
              >
                <Eye className="w-4 h-4 text-green-700" />
              </button>
            )}
            {onEdit && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit()
                }}
                className="p-1.5 hover:bg-neutral-100 rounded transition-colors"
                title="Edit lead"
              >
                <Pencil className="w-4 h-4 text-neutral-600" />
              </button>
            )}
          </>
        )
      case 'failed':
        return (
          <>
            {onRetry && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onRetry()
                }}
                className="p-1.5 hover:bg-neutral-100 rounded transition-colors"
                title="Retry research"
              >
                <RefreshCw className="w-4 h-4 text-neutral-600" />
              </button>
            )}
          </>
        )
      default:
        return (
          <>
            {/* NEW: Research Button for Pending Status */}
            {onResearch && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onResearch(lead)
                }}
                className="p-1.5 hover:bg-blue-50 rounded transition-colors"
                title="Start research"
              >
                <Play className="w-4 h-4 text-blue-600" />
              </button>
            )}
            {onEdit && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit()
                }}
                className="p-1.5 hover:bg-neutral-100 rounded transition-colors"
                title="Edit lead"
              >
                <Pencil className="w-4 h-4 text-neutral-600" />
              </button>
            )}
          </>
        )
    }
  }

  return (
    <div
      className={cn(
        'grid grid-cols-[40px_1fr_1fr_200px_80px] gap-4 items-center px-4 py-3 border-b hover:bg-neutral-50 cursor-pointer transition-colors',
        isSelected && 'bg-neutral-50'
      )}
      onClick={onClick}
    >
      {/* CHECKBOX */}
      <input
        type="checkbox"
        checked={isSelected}
        onChange={(e) => {
          e.stopPropagation()
          onSelect(e.target.checked)
        }}
        className="w-4 h-4 rounded border-neutral-300"
      />

      {/* NAME */}
      <div className="flex items-center gap-3">
        <Avatar className="w-10 h-10 bg-crm-accent">
          <AvatarFallback className="bg-crm-accent text-white font-semibold text-sm">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="font-medium text-neutral-900 truncate">{lead.full_name}</div>
          {lead.email && (
            <div className="text-sm text-neutral-500 truncate">{lead.email}</div>
          )}
        </div>
      </div>

      {/* COMPANY */}
      <div className="min-w-0">
        {lead.company_name && (
          <div className="font-medium text-neutral-900 truncate">{lead.company_name}</div>
        )}
        {lead.job_title && (
          <div className="text-sm text-neutral-500 truncate">{lead.job_title}</div>
        )}
        {!lead.company_name && !lead.job_title && (
          <div className="text-sm text-neutral-400">-</div>
        )}
      </div>

      {/* STATUS */}
      <div>{getStatusBadge()}</div>

      {/* ACTIONS */}
      <div className="flex items-center gap-1 justify-end">
        {getActionIcons()}
        {onDelete && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              onDelete()
            }}
            className="p-1.5 hover:bg-neutral-100 rounded transition-colors"
            title="Delete lead"
          >
            <Trash2 className="w-4 h-4 text-neutral-600" />
          </button>
        )}
      </div>
    </div>
  )
}