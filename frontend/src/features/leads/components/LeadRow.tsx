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
import { leadRowInsight } from '@/features/leads/leadsLibraryInsights'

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
  onResearch?: (lead: Lead) => void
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
  onResearch,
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
          <Badge variant="outline" className="gap-1.5 text-foreground border-border bg-card">
            <Loader2 className="w-3 h-3 animate-spin" />
            Researching
          </Badge>
        )
      case 'completed':
        return (
          <Badge className="border border-emerald-600/35 bg-emerald-500/12 text-emerald-900 hover:bg-emerald-500/18 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/20">
            Ready
          </Badge>
        )
      case 'failed':
        return (
          <Badge className="border border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/20">
            Failed
          </Badge>
        )
      default:
        return (
          <Badge variant="outline" className="text-muted-foreground border-border bg-card">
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
                className="p-1.5 hover:bg-muted rounded transition-colors"
                title="Cancel research"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            )}
          </>
        )
      case 'completed':
        return (
          <>
            {onViewReport && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onViewReport(lead)
                }}
                className="p-1.5 hover:bg-emerald-500/15 rounded transition-colors"
                title="View scouting report"
              >
                <Eye className="w-4 h-4 text-emerald-400" />
              </button>
            )}
            {onEdit && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit()
                }}
                className="p-1.5 hover:bg-muted rounded transition-colors"
                title="Edit lead"
              >
                <Pencil className="w-4 h-4 text-muted-foreground" />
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
                className="p-1.5 hover:bg-muted rounded transition-colors"
                title="Retry research"
              >
                <RefreshCw className="w-4 h-4 text-muted-foreground" />
              </button>
            )}
          </>
        )
      default:
        return (
          <>
            {onResearch && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onResearch(lead)
                }}
                className="p-1.5 hover:bg-primary/15 rounded transition-colors"
                title="Start research"
              >
                <Play className="w-4 h-4 text-sky-400" />
              </button>
            )}
            {onEdit && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit()
                }}
                className="p-1.5 hover:bg-muted rounded transition-colors"
                title="Edit lead"
              >
                <Pencil className="w-4 h-4 text-muted-foreground" />
              </button>
            )}
          </>
        )
    }
  }

  return (
    <div
      className={cn(
        'grid grid-cols-[40px_minmax(0,1.4fr)_1fr_1fr_112px_88px] gap-4 items-center border-b border-border/80 transition-colors px-[var(--sn-density-cell-px)] py-3',
        'cursor-pointer hover:bg-muted/60',
        isSelected && 'bg-primary/5 ring-1 ring-inset ring-primary/15'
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
        className="w-4 h-4 rounded border-border"
      />

      {/* NAME */}
      <div className="flex items-center gap-3">
        <Avatar className="w-10 h-10 bg-cyan-700">
          <AvatarFallback className="bg-cyan-700 text-white font-semibold text-sm">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="font-semibold text-foreground truncate">{lead.full_name}</div>
          {lead.email && (
            <div className="text-xs text-muted-foreground truncate">{lead.email}</div>
          )}
          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-violet-800/90 dark:text-violet-300/90">
            {leadRowInsight(lead)}
          </p>
        </div>
      </div>

      {/* COMPANY */}
      <div className="min-w-0">
        {lead.company_name ? (
          <div className="font-medium text-foreground truncate">{lead.company_name}</div>
        ) : (
          <div className="text-sm text-muted-foreground">-</div>
        )}
      </div>

      {/* JOB TITLE */}
      <div className="min-w-0">
        {lead.job_title ? (
          <div className="text-sm text-foreground truncate">{lead.job_title}</div>
        ) : (
          <div className="text-sm text-muted-foreground">-</div>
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
            className="p-1.5 hover:bg-muted rounded transition-colors"
            title="Delete lead"
          >
            <Trash2 className="w-4 h-4 text-muted-foreground" />
          </button>
        )}
      </div>
    </div>
  )
}
