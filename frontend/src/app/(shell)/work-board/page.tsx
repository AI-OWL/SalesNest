'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { PageHeader } from '@/components/ui/PageHeader'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { WORKSPACE_KPI_ICON_SHELL, REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import {
  Loader2,
  ListChecks,
  Clock,
  AlertTriangle,
  UserX,
  CheckCircle2,
  Search,
  LayoutGrid,
  Users as UsersIcon,
  List as ListIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useAssignableReps } from '@/features/team/hooks/useAssignableReps'
import { CreateTaskDialog } from '@/features/work-board/CreateTaskDialog'
import { WorkBoardColumn } from '@/features/work-board/WorkBoardColumn'
import { STATUS_META, STATUS_ORDER } from '@/features/work-board/statusMeta'
import {
  createWorkBoardItem,
  getWorkBoardSummary,
  listWorkBoardItems,
  updateWorkBoardItem,
  type CreateWorkBoardItemPayload,
  type WorkBoardItem,
  type WorkBoardStatus,
} from '@/features/work-board/api'

const ITEMS_QUERY_KEY = ['work-board-items']
const SUMMARY_QUERY_KEY = ['work-board-summary']
const UNASSIGNED = '__unassigned__'
const EVERYONE = '__everyone__'

const COLUMNS: { status: WorkBoardStatus; label: string }[] = STATUS_ORDER.map((status) => ({
  status,
  label: STATUS_META[status].label,
}))

type BoardView = 'board' | 'people' | 'list'

function initials(name?: string | null): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export default function WorkBoardPage() {
  const { user, getToken, isAdmin } = useAuthStore()
  const admin = isAdmin()
  const queryClient = useQueryClient()
  const { reps } = useAssignableReps()
  const [movingId, setMovingId] = useState<string | null>(null)
  const [view, setView] = useState<BoardView>('board')
  const [search, setSearch] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState<string>(EVERYONE)
  const [focusedPersonId, setFocusedPersonId] = useState<string | null>(null)

  const handlePersonClick = useCallback((personId: string) => {
    setFocusedPersonId(personId)
    setView('people')
  }, [])

  const itemsQuery = useQuery({
    queryKey: ITEMS_QUERY_KEY,
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return listWorkBoardItems({ token })
    },
    staleTime: 30_000,
  })

  const summaryQuery = useQuery({
    queryKey: SUMMARY_QUERY_KEY,
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return getWorkBoardSummary({ token })
    },
    staleTime: 30_000,
  })

  const items = useMemo(() => itemsQuery.data?.items ?? [], [itemsQuery.data])

  const assigneeOptions = useMemo(() => {
    const byId = new Map<string, string>()
    for (const item of items) {
      if (item.assignee) byId.set(item.assignee.id, item.assignee.full_name || item.assignee.email || 'Teammate')
    }
    return Array.from(byId.entries()).map(([id, label]) => ({ id, label }))
  }, [items])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (q) {
        const haystack = `${item.title} ${item.description ?? ''}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (assigneeFilter === EVERYONE) return true
      if (assigneeFilter === UNASSIGNED) return !item.assignee
      return item.assignee?.id === assigneeFilter
    })
  }, [items, search, assigneeFilter])

  const byStatus = useMemo(() => {
    const grouped: Record<WorkBoardStatus, WorkBoardItem[]> = {
      todo: [],
      in_progress: [],
      check: [],
      blocked: [],
      done: [],
    }
    for (const item of filteredItems) grouped[item.status].push(item)
    return grouped
  }, [filteredItems])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const handleCreate = useCallback(
    async (payload: CreateWorkBoardItemPayload) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await createWorkBoardItem(payload, { token })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ITEMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: SUMMARY_QUERY_KEY }),
      ])
    },
    [getToken, queryClient],
  )

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event
      if (!over) return
      const nextStatus = over.id as WorkBoardStatus
      const item = items.find((i) => i.id === active.id)
      if (!item || item.status === nextStatus) return

      setMovingId(item.id)
      const previous = queryClient.getQueryData<{ items: WorkBoardItem[] }>(ITEMS_QUERY_KEY)
      queryClient.setQueryData(ITEMS_QUERY_KEY, {
        items: items.map((i) => (i.id === item.id ? { ...i, status: nextStatus } : i)),
      })

      try {
        const token = await getToken()
        if (!token) throw new Error('Not authenticated')
        await updateWorkBoardItem(item.id, { status: nextStatus }, { token })
        await queryClient.invalidateQueries({ queryKey: SUMMARY_QUERY_KEY })
      } catch {
        if (previous) queryClient.setQueryData(ITEMS_QUERY_KEY, previous)
      } finally {
        setMovingId(null)
      }
    },
    [items, queryClient, getToken],
  )

  const summary = summaryQuery.data
  const summaryLoading = summaryQuery.isLoading
  const hasError = itemsQuery.isError || summaryQuery.isError

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader
        overline="Track your work"
        title="Work Board"
        description={
          admin
            ? 'Everything you created, assigned, or need to follow up on — courses, training scenarios, and ad-hoc tasks.'
            : 'Everything assigned to you, plus any tasks you create for yourself.'
        }
        actions={
          <CreateTaskDialog
            isAdmin={admin}
            currentUserId={user?.id ?? ''}
            assignableReps={reps}
            onCreate={handleCreate}
          />
        }
      />

      {hasError ? (
        <p className="rounded-xl border border-[color:color-mix(in_oklab,var(--r)_30%,transparent)] bg-[color:var(--rt)] px-4 py-3 text-sn-sm text-[color:var(--r)]">
          {itemsQuery.error instanceof Error
            ? itemsQuery.error.message
            : summaryQuery.error instanceof Error
              ? summaryQuery.error.message
              : "Couldn't load the Work Board. Try refreshing the page."}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <WorkspaceKpiStatisticCard
          title="Open"
          valueDisplay={String(summary?.open ?? 0)}
          headerIcon={ListChecks}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.blue}
          loading={summaryLoading}
          density="compact"
        />
        <WorkspaceKpiStatisticCard
          title="In progress"
          valueDisplay={String(summary?.in_progress ?? 0)}
          headerIcon={Clock}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.amber}
          loading={summaryLoading}
          density="compact"
        />
        <WorkspaceKpiStatisticCard
          title="Overdue"
          valueDisplay={String(summary?.overdue ?? 0)}
          headerIcon={AlertTriangle}
          headerIconShellClassName={
            (summary?.overdue ?? 0) > 0 ? REP_KPI_ICON_SHELL.red : WORKSPACE_KPI_ICON_SHELL.neutral
          }
          loading={summaryLoading}
          density="compact"
        />
        <WorkspaceKpiStatisticCard
          title="No owner"
          valueDisplay={String(summary?.no_owner ?? 0)}
          headerIcon={UserX}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
          loading={summaryLoading}
          density="compact"
        />
        <WorkspaceKpiStatisticCard
          title="Done this week"
          valueDisplay={String(summary?.done_this_week ?? 0)}
          headerIcon={CheckCircle2}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.emerald}
          loading={summaryLoading}
          density="compact"
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-[260px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks…"
              className="pl-8"
              aria-label="Search work items"
            />
          </div>
          <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="Everyone" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={EVERYONE}>Everyone</SelectItem>
              <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
              {assigneeOptions.map((opt) => (
                <SelectItem key={opt.id} value={opt.id}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Tabs value={view} onValueChange={(v) => setView(v as BoardView)}>
          <TabsList>
            <TabsTrigger value="board" className="gap-1.5">
              <LayoutGrid className="size-3.5" />
              Board
            </TabsTrigger>
            <TabsTrigger value="people" className="gap-1.5">
              <UsersIcon className="size-3.5" />
              People
            </TabsTrigger>
            <TabsTrigger value="list" className="gap-1.5">
              <ListIcon className="size-3.5" />
              List
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {itemsQuery.isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : view === 'board' ? (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="flex flex-col gap-3 overflow-x-auto pb-1 md:flex-row">
            {COLUMNS.map((col) => (
              <WorkBoardColumn
                key={col.status}
                status={col.status}
                label={col.label}
                items={byStatus[col.status]}
                onPersonClick={handlePersonClick}
              />
            ))}
          </div>
        </DndContext>
      ) : view === 'people' ? (
        <PeopleView items={filteredItems} focusedPersonId={focusedPersonId} />
      ) : (
        <ListView items={filteredItems} />
      )}
      {movingId && <span className="sr-only">Updating task…</span>}
    </div>
  )
}

function PeopleView({
  items,
  focusedPersonId,
}: {
  items: WorkBoardItem[]
  focusedPersonId?: string | null
}) {
  const groups = useMemo(() => {
    const byPerson = new Map<
      string,
      { id: string; label: string; items: WorkBoardItem[] }
    >()
    for (const item of items) {
      const key = item.assignee?.id ?? UNASSIGNED
      const label = item.assignee?.full_name || item.assignee?.email || 'Unassigned'
      if (!byPerson.has(key)) byPerson.set(key, { id: key, label, items: [] })
      byPerson.get(key)!.items.push(item)
    }
    return Array.from(byPerson.values()).sort((a, b) => b.items.length - a.items.length)
  }, [items])

  useEffect(() => {
    if (!focusedPersonId) return
    const el = document.getElementById(`wb-person-${focusedPersonId}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [focusedPersonId])

  if (groups.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border py-10 text-center text-sn-sm text-muted-foreground">
        Nothing matches the current filters.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => {
        const total = group.items.length
        const done = group.items.filter((i) => i.status === 'done').length
        const pct = total > 0 ? Math.round((done / total) * 100) : 0
        const statusCounts = STATUS_ORDER.map((status) => ({
          status,
          count: group.items.filter((i) => i.status === status).length,
        })).filter((s) => s.count > 0)

        return (
          <div
            key={group.id}
            id={`wb-person-${group.id}`}
            className={cn(
              'rounded-xl border bg-card p-4 transition-colors',
              focusedPersonId === group.id ? 'border-primary ring-2 ring-primary/30' : 'border-border',
            )}
          >
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <Avatar className="size-8">
                <AvatarFallback className="text-[11px]">{initials(group.label)}</AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sn-sm font-semibold text-foreground">{group.label}</span>
                <span className="text-sn-xs text-muted-foreground">
                  {done} of {total} done
                </span>
              </div>
              <div className="flex items-center gap-2">
                {statusCounts.map(({ status, count }) => (
                  <span
                    key={status}
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-medium',
                      STATUS_META[status].pill,
                    )}
                  >
                    {count} {STATUS_META[status].label}
                  </span>
                ))}
              </div>
            </div>
            <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-success transition-[width]"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex flex-col divide-y divide-border">
              {group.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-sn-sm text-foreground">{item.title}</span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium',
                      STATUS_META[item.status].pill,
                    )}
                  >
                    {STATUS_META[item.status].label}
                  </span>
                  <span className="shrink-0 text-sn-xs text-muted-foreground">
                    {item.due_date
                      ? new Date(item.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                      : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ListView({ items }: { items: WorkBoardItem[] }) {
  const sorted = useMemo(
    () =>
      [...items].sort((a, b) => {
        if (!a.due_date) return 1
        if (!b.due_date) return -1
        return a.due_date.localeCompare(b.due_date)
      }),
    [items],
  )

  if (sorted.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border py-10 text-center text-sn-sm text-muted-foreground">
        Nothing matches the current filters.
      </p>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <table className="w-full border-collapse text-left">
        <thead className="border-b-2 border-border bg-muted/50">
          <tr>
            <th className="px-4 py-2.5 text-sn-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
              Title
            </th>
            <th className="px-4 py-2.5 text-sn-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
              Status
            </th>
            <th className="px-4 py-2.5 text-sn-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
              Assignee
            </th>
            <th className="px-4 py-2.5 text-sn-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
              Due date
            </th>
            <th className="px-4 py-2.5 text-sn-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
              Priority
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((item, idx) => (
            <tr
              key={item.id}
              className={cn(
                'border-b border-border transition-colors last:border-b-0 hover:bg-muted/40',
                idx % 2 === 0 ? 'bg-transparent' : 'bg-muted/15',
              )}
            >
              <td className="max-w-[320px] truncate px-4 py-3 text-sn-sm font-medium text-foreground">
                {item.title}
              </td>
              <td className="px-4 py-3">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-medium',
                    STATUS_META[item.status].pill,
                  )}
                >
                  {STATUS_META[item.status].label}
                </span>
              </td>
              <td className="px-4 py-3 text-sn-sm text-muted-foreground">
                {item.assignee?.full_name || item.assignee?.email || 'No owner'}
              </td>
              <td className="px-4 py-3 text-sn-sm text-muted-foreground">
                {item.due_date
                  ? new Date(item.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                  : '—'}
              </td>
              <td className="px-4 py-3 text-sn-sm capitalize text-muted-foreground">{item.priority}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
