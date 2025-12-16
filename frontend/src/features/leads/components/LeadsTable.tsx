'use client'

/**
 * LeadsTable Component
 *
 * Gmail-style table with search, filters, sorting, and bulk actions
 */

import { useEffect, useCallback } from 'react'
import { Lead, EnrichmentStatus } from '@/types'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Search,
  Filter,
  SortAsc,
  SortDesc,
  Trash2,
  Download,
  Upload,
  Users,
  ChevronLeft,
  ChevronRight,
  Loader2,
  UserPlus,
  Sparkles,
} from 'lucide-react'
import { LeadRow } from './LeadRow'
import { useLeadsStore } from '@/store/leadsStore'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

interface LeadsTableProps {
  onLeadClick: (lead: Lead) => void
  onResearch: (lead: Lead) => void
  onCall: (lead: Lead) => void
}

export function LeadsTable({ onLeadClick, onResearch, onCall }: LeadsTableProps) {
  const { getToken, session, initialized } = useAuthStore()

  const {
    leads,
    loading,
    error,
    filters,
    pagination,
    selectedLeadIds,
    fetchLeads,
    deleteLead,
    deleteSelectedLeads,
    toggleLeadSelection,
    selectAllLeads,
    clearSelection,
    setFilters,
    setPage,
    setPerPage,
    openImportModal,
  } = useLeadsStore()

  // Fetch leads on mount and when filters/pagination change
  // Wait for auth to be initialized and session to exist
  useEffect(() => {
    if (!initialized || !session) return

    const loadLeads = async () => {
      const token = await getToken()
      if (token) {
        fetchLeads(token)
      }
    }
    loadLeads()
  }, [initialized, session, filters, pagination.page, pagination.perPage, getToken, fetchLeads])

  // Handle search with debounce
  const handleSearch = useCallback((value: string) => {
    setFilters({ search: value })
  }, [setFilters])

  // Handle delete
  const handleDelete = async (leadId: string) => {
    const token = await getToken()
    if (token) {
      await deleteLead(leadId, token)
    }
  }

  // Handle bulk delete
  const handleBulkDelete = async () => {
    const token = await getToken()
    if (token && selectedLeadIds.length > 0) {
      await deleteSelectedLeads(token)
    }
  }

  // Check if all visible leads are selected
  const allSelected = leads.length > 0 && leads.every(l => selectedLeadIds.includes(l.id))
  const someSelected = selectedLeadIds.length > 0

  // Calculate pagination
  const totalPages = Math.ceil(pagination.total / pagination.perPage)
  const startItem = (pagination.page - 1) * pagination.perPage + 1
  const endItem = Math.min(pagination.page * pagination.perPage, pagination.total)

  return (
    <Card className="flex flex-col h-full">
      {/* Header with Search & Filters */}
      <CardHeader className="border-b border-border pb-4">
        <div className="flex flex-col gap-4">
          {/* Top Row: Title + Actions */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-primary rounded-xl flex items-center justify-center shadow-glow">
                <Users className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground">Leads</h2>
                <p className="text-sm text-muted-foreground">
                  {pagination.total} total leads
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={openImportModal}
                className="gap-2"
              >
                <Upload className="w-4 h-4" />
                Import CSV
              </Button>
            </div>
          </div>

          {/* Search & Filters Row */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search leads..."
                value={filters.search}
                onChange={e => handleSearch(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Status Filter */}
            <Select
              value={filters.status}
              onValueChange={(value) => setFilters({ status: value as EnrichmentStatus | 'all' })}
            >
              <SelectTrigger className="w-[140px]">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>

            {/* Sort */}
            <Select
              value={filters.sortBy}
              onValueChange={(value) => setFilters({ sortBy: value as 'name' | 'company' | 'created_at' })}
            >
              <SelectTrigger className="w-[140px]">
                {filters.sortOrder === 'asc' ? (
                  <SortAsc className="w-4 h-4 mr-2" />
                ) : (
                  <SortDesc className="w-4 h-4 mr-2" />
                )}
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="created_at">Date Added</SelectItem>
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="company">Company</SelectItem>
              </SelectContent>
            </Select>

            {/* Sort Order Toggle */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setFilters({ sortOrder: filters.sortOrder === 'asc' ? 'desc' : 'asc' })}
            >
              {filters.sortOrder === 'asc' ? (
                <SortAsc className="w-4 h-4" />
              ) : (
                <SortDesc className="w-4 h-4" />
              )}
            </Button>
          </div>

          {/* Bulk Actions Bar */}
          {someSelected && (
            <div className="flex items-center gap-3 p-3 bg-primary/5 rounded-lg border border-primary/20 animate-slide-up">
              <Badge variant="xp" size="sm">
                {selectedLeadIds.length} selected
              </Badge>
              <div className="flex-1" />
              <Button
                variant="outline"
                size="sm"
                onClick={clearSelection}
              >
                Clear
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleBulkDelete}
                className="gap-1"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </Button>
            </div>
          )}
        </div>
      </CardHeader>

      {/* Table Content */}
      <CardContent className="flex-1 overflow-auto p-0">
        {/* Table Header */}
        <div className="flex items-center gap-4 px-4 py-3 border-b border-border bg-muted sticky top-0 z-10">
          <div className="flex-shrink-0">
            <Checkbox
              checked={allSelected}
              onCheckedChange={() => {
                if (allSelected) {
                  clearSelection()
                } else {
                  selectAllLeads()
                }
              }}
              className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
            />
          </div>
          <div className="flex-1 text-sm font-medium text-muted-foreground">
            Name
          </div>
          <div className="hidden md:block flex-1 text-sm font-medium text-muted-foreground">
            Company
          </div>
          <div className="w-24 text-sm font-medium text-muted-foreground text-center">
            Status
          </div>
          <div className="w-32" />
        </div>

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
              <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl">😢</span>
              </div>
              <p className="text-foreground font-medium mb-2">Failed to load leads</p>
              <p className="text-muted-foreground text-sm">{error}</p>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && leads.length === 0 && (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <div className="w-20 h-20 bg-surface rounded-full flex items-center justify-center mx-auto mb-4">
                <UserPlus className="w-10 h-10 text-muted-foreground" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">No leads yet</h3>
              <p className="text-muted-foreground mb-6 max-w-sm">
                Import your leads via CSV to start researching and calling prospects.
              </p>
              <Button
                variant="gradient"
                onClick={openImportModal}
                className="gap-2"
              >
                <Upload className="w-5 h-5" />
                Import CSV
              </Button>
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
                onResearch={() => onResearch(lead)}
                onCall={() => onCall(lead)}
                onDelete={() => handleDelete(lead.id)}
              />
            ))}
          </div>
        )}
      </CardContent>

      {/* Pagination Footer */}
      {!loading && leads.length > 0 && (
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-surface/30">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              Showing {startItem}-{endItem} of {pagination.total}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={String(pagination.perPage)}
              onValueChange={(value) => setPerPage(Number(value))}
            >
              <SelectTrigger className="w-[100px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10 / page</SelectItem>
                <SelectItem value="20">20 / page</SelectItem>
                <SelectItem value="50">50 / page</SelectItem>
                <SelectItem value="100">100 / page</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setPage(pagination.page - 1)}
                disabled={pagination.page <= 1}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="px-3 text-sm text-muted-foreground">
                {pagination.page} / {totalPages || 1}
              </span>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setPage(pagination.page + 1)}
                disabled={pagination.page >= totalPages}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
