'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, X, ExternalLink } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuthStore } from '@/store/authStore'
import type { AssignedRep } from '@/types/module'
import { STATUS_META, STATUS_ORDER } from './statusMeta'
import {
  addWorkBoardAssignee,
  removeWorkBoardAssignee,
  updateWorkBoardItem,
  type WorkBoardItem,
  type WorkBoardPriority,
  type WorkBoardStatus,
} from './api'

const ITEMS_QUERY_KEY = ['work-board-items']
const SUMMARY_QUERY_KEY = ['work-board-summary']

function initials(name?: string | null): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export function WorkBoardItemDetail({
  item,
  open,
  onOpenChange,
  assignableReps,
  canEdit,
}: {
  item: WorkBoardItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  assignableReps: AssignedRep[]
  canEdit: boolean
}) {
  const { getToken } = useAuthStore()
  const queryClient = useQueryClient()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<WorkBoardStatus>('todo')
  const [priority, setPriority] = useState<WorkBoardPriority>('normal')
  const [dueDate, setDueDate] = useState('')
  const [addingId, setAddingId] = useState('')

  useEffect(() => {
    if (!item) return
    setTitle(item.title)
    setDescription(item.description ?? '')
    setStatus(item.status)
    setPriority(item.priority)
    setDueDate(item.due_date ?? '')
    setAddingId('')
  }, [item])

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ITEMS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: SUMMARY_QUERY_KEY }),
    ])

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!item) return
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await updateWorkBoardItem(
        item.id,
        {
          title: title.trim(),
          description: description.trim() || undefined,
          status,
          priority,
          due_date: dueDate || undefined,
        },
        { token },
      )
    },
    onSuccess: invalidate,
  })

  const addAssigneeMutation = useMutation({
    mutationFn: async (profileId: string) => {
      if (!item) return
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return addWorkBoardAssignee(item.id, profileId, { token })
    },
    onSuccess: async () => {
      setAddingId('')
      await invalidate()
    },
  })

  const removeAssigneeMutation = useMutation({
    mutationFn: async (profileId: string) => {
      if (!item) return
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return removeWorkBoardAssignee(item.id, profileId, { token })
    },
    onSuccess: invalidate,
  })

  if (!item) return null

  const createdAt = new Date(item.created_at)
  const assignedIds = new Set(item.assignees.map((a) => a.id))
  const availableReps = assignableReps.filter((r) => !assignedIds.has(r.id))
  const dirty =
    title !== item.title ||
    description !== (item.description ?? '') ||
    status !== item.status ||
    priority !== item.priority ||
    dueDate !== (item.due_date ?? '')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent placement="right">
        <div className="border-b border-border px-6 py-5">
          <DialogHeader className="space-y-2 text-left">
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Ticket
            </p>
            {canEdit ? (
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-auto border-none px-0 text-[1.25rem] font-semibold leading-snug tracking-tight shadow-none focus-visible:ring-0"
              />
            ) : (
              <DialogTitle className="text-[1.25rem] font-semibold leading-snug tracking-tight">
                {item.title}
              </DialogTitle>
            )}
            <DialogDescription className="text-sn-xs text-muted-foreground">
              Created{' '}
              {createdAt.toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}{' '}
              at {createdAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
              {' · by '}
              {item.created_by.full_name || item.created_by.email || 'someone'}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
          <div className="flex flex-col gap-1.5">
            <span className="text-sn-xs font-medium text-muted-foreground">Description</span>
            {canEdit ? (
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="No description"
                rows={4}
              />
            ) : (
              <p className="text-sn-sm text-foreground">{item.description || 'No description'}</p>
            )}
          </div>

          {canEdit && (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <span className="text-sn-xs font-medium text-muted-foreground">Status</span>
                <Select value={status} onValueChange={(v) => setStatus(v as WorkBoardStatus)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_ORDER.map((s) => (
                      <SelectItem key={s} value={s}>
                        {STATUS_META[s].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-sn-xs font-medium text-muted-foreground">Priority</span>
                <Select value={priority} onValueChange={(v) => setPriority(v as WorkBoardPriority)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2 flex flex-col gap-1.5">
                <span className="text-sn-xs font-medium text-muted-foreground">Due date</span>
                <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
            </div>
          )}

          {item.action_url && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sn-xs font-medium text-muted-foreground">Link</span>
              <Link
                href={item.action_url}
                className="inline-flex w-fit items-center gap-1.5 text-sn-sm font-medium text-primary hover:underline"
              >
                {item.action_label || 'Open'}
                <ExternalLink className="size-3.5" />
              </Link>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <span className="text-sn-xs font-medium text-muted-foreground">People assigned</span>
            <div className="flex flex-col gap-2">
              {item.assignees.length === 0 && (
                <p className="text-sn-sm text-muted-foreground">Nobody is assigned yet.</p>
              )}
              {item.assignees.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-border px-2.5 py-2"
                >
                  <div className="flex items-center gap-2">
                    <Avatar className="size-7">
                      <AvatarFallback className="bg-muted text-[10px] font-medium text-muted-foreground">
                        {initials(a.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sn-sm font-medium text-foreground">
                      {a.full_name || a.email || 'Teammate'}
                    </span>
                  </div>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => removeAssigneeMutation.mutate(a.id)}
                      disabled={removeAssigneeMutation.isPending}
                    >
                      <X className="size-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {canEdit && availableReps.length > 0 && (
              <div className="flex items-center gap-2 pt-1">
                <Select value={addingId} onValueChange={setAddingId}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Add a person…" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableReps.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={!addingId || addAssigneeMutation.isPending}
                  onClick={() => addingId && addAssigneeMutation.mutate(addingId)}
                >
                  {addAssigneeMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                </Button>
              </div>
            )}
          </div>

          {saveMutation.isError && (
            <p className="text-sn-sm text-destructive">
              {saveMutation.error instanceof Error
                ? saveMutation.error.message
                : 'Could not save changes'}
            </p>
          )}
        </div>

        {canEdit && (
          <div className="sticky bottom-0 mt-auto flex items-center justify-end gap-2 border-t border-border bg-card px-6 py-4">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button disabled={!dirty || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Save changes
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
