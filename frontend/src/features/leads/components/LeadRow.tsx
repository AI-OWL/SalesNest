'use client'

/**
 * LeadRow Component
 *
 * Individual row in the leads table with gamified styling
 */

import { Lead, DISCType } from '@/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Search,
  Phone,
  Trash2,
  MoreHorizontal,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface LeadRowProps {
  lead: Lead
  isSelected: boolean
  onSelect: () => void
  onClick: () => void
  onResearch: () => void
  onCall: () => void
  onDelete: () => void
}

// DISC type colors
const discColors: Record<DISCType, { bg: string; text: string; label: string }> = {
  D: { bg: 'bg-red-500', text: 'text-white', label: 'Dominant' },
  I: { bg: 'bg-amber-500', text: 'text-white', label: 'Influential' },
  S: { bg: 'bg-green-500', text: 'text-white', label: 'Steady' },
  C: { bg: 'bg-blue-500', text: 'text-white', label: 'Conscientious' },
}

// Status badge variants
const statusVariants = {
  pending: 'outline',
  in_progress: 'accent',
  completed: 'success',
  failed: 'destructive',
} as const

const statusLabels = {
  pending: 'Pending',
  in_progress: 'Researching',
  completed: 'Ready',
  failed: 'Failed',
}

export function LeadRow({
  lead,
  isSelected,
  onSelect,
  onClick,
  onResearch,
  onCall,
  onDelete,
}: LeadRowProps) {
  // Get initials for avatar
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  // Get avatar background based on DISC type or default
  const getAvatarBg = () => {
    if (lead.has_scouting_report) {
      // We don't have DISC type in the lead model, would need to fetch report
      // For now, use a gradient
      return 'bg-gradient-primary'
    }
    return 'bg-surface'
  }

  return (
    <div
      className={cn(
        'group flex items-center gap-4 p-4 border-b border-border',
        'hover:bg-surface/50 cursor-pointer transition-all duration-200',
        'hover:shadow-sm',
        isSelected && 'bg-primary/5 border-primary/20'
      )}
    >
      {/* Checkbox */}
      <div className="flex-shrink-0" onClick={e => e.stopPropagation()}>
        <Checkbox
          checked={isSelected}
          onCheckedChange={onSelect}
          className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
        />
      </div>

      {/* Avatar + Name/Email */}
      <div
        className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
        onClick={onClick}
      >
        <Avatar className={cn('w-10 h-10 border-2 border-border', getAvatarBg())}>
          <AvatarFallback className={cn('text-sm font-bold', getAvatarBg(), 'text-white')}>
            {getInitials(lead.full_name)}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <p className="font-semibold text-foreground truncate">
            {lead.full_name}
          </p>
          {lead.email && (
            <p className="text-sm text-muted-foreground truncate">
              {lead.email}
            </p>
          )}
        </div>
      </div>

      {/* Company + Job Title */}
      <div
        className="hidden md:block flex-1 min-w-0 cursor-pointer"
        onClick={onClick}
      >
        {lead.company_name && (
          <p className="font-medium text-foreground truncate">
            {lead.company_name}
          </p>
        )}
        {lead.job_title && (
          <p className="text-sm text-muted-foreground truncate">
            {lead.job_title}
          </p>
        )}
      </div>

      {/* Status Badge */}
      <div className="flex-shrink-0">
        <Badge
          variant={statusVariants[lead.enrichment_status]}
          size="sm"
          className={cn(
            lead.enrichment_status === 'in_progress' && 'animate-pulse'
          )}
        >
          {lead.enrichment_status === 'in_progress' && (
            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
          )}
          {statusLabels[lead.enrichment_status]}
        </Badge>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {!lead.has_scouting_report && lead.enrichment_status !== 'in_progress' && (
          <Button
            variant="outline"
            size="sm"
            onClick={e => {
              e.stopPropagation()
              onResearch()
            }}
            className="gap-1"
          >
            <Search className="w-3 h-3" />
            <span className="hidden lg:inline">Research</span>
          </Button>
        )}

        {lead.has_scouting_report && (
          <Button
            variant="gradient"
            size="sm"
            onClick={e => {
              e.stopPropagation()
              onCall()
            }}
            className="gap-1"
          >
            <Phone className="w-3 h-3" />
            <span className="hidden lg:inline">Call</span>
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          onClick={e => {
            e.stopPropagation()
            onDelete()
          }}
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}
