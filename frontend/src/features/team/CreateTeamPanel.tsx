'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Search, UsersRound, X } from 'lucide-react';
import { createTeam, type PickerRep } from '@/features/teams/api';
import { formatRoleLabel } from '@/features/team/teamMemberUtils';
import { useWorkspaceSalesRepsForPicker } from '@/features/team/teamPickerReps';
import { cn } from '@/lib/utils';

const FIELD =
  'mt-1.5 w-full rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/25';

const PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-[12px] bg-[color:var(--blue)] px-4 py-2.5 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-55'

const QUIET =
  'inline-flex items-center justify-center rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 text-sn-sm font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]'

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
}

function displayName(r: PickerRep) {
  return r.full_name?.trim() || r.email || 'Rep'
}

export function CreateTeamPanel({
  onCancel,
  onCreated,
}: {
  onCancel: () => void
  onCreated: (teamId: string) => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { items, emptyWorkspace, isLoading, rosterError } = useWorkspaceSalesRepsForPicker(search)

  const selectedCount = selected.size

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function submit() {
    if (name.trim().length < 2) {
      setError('Team name must be at least 2 characters')
      return
    }
    if (selected.size === 0) {
      setError('Add at least one person')
      return
    }
    setPending(true)
    setError(null)
    const res = await createTeam(
      {
        name: name.trim(),
        description: description.trim() || undefined,
        member_ids: Array.from(selected),
        added_source: 'manual',
      },
      crypto.randomUUID(),
    )
    setPending(false)
    if (res.error || !res.data) {
      setError(res.error || 'Could not create team')
      return
    }
    onCreated(res.data.id)
  }

  const helper = useMemo(() => {
    if (rosterError) return 'Could not load your workspace roster. Try again in a moment.'
    if (emptyWorkspace) return 'Invite people first, then build your team.'
    if (selectedCount === 0) return 'Name the team and pick members on the right.'
    return `${selectedCount} selected · ready to create`
  }, [emptyWorkspace, selectedCount, rosterError])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 border-b border-[color:var(--line2)] px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--blue)]">
              New team
            </p>
            <h2 className="mt-1 text-[1.15rem] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              Create team
            </h2>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{helper}</p>
          </div>
          <button type="button" onClick={onCancel} className={QUIET} aria-label="Cancel create">
            <X className="size-4" aria-hidden />
            Cancel
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block min-w-0">
            <span className="text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
              Team name
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="e.g. East region · New hires"
              className={FIELD}
              autoFocus
            />
          </label>
          <label className="block min-w-0">
            <span className="text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
              Description <span className="font-normal normal-case tracking-normal">(optional)</span>
            </span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              placeholder="What this group is for"
              className={FIELD}
            />
          </label>
        </div>

        <section className="overflow-hidden rounded-[12px] border border-[color:var(--line2)]">
          <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-3.5 py-3">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Add members</p>
            <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
              Same people as the Members tab in your workspace.
            </p>
            <div className="relative mt-2">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                aria-hidden
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email"
                className={cn(FIELD, 'mt-0 pl-9')}
              />
            </div>
          </div>

          <div className="max-h-[22rem] min-h-[12rem] overflow-y-auto">
            {isLoading ? (
              <div className="space-y-2 p-3" aria-busy>
                <div className="h-12 sn-sk rounded-lg" />
                <div className="h-12 sn-sk rounded-lg" />
              </div>
            ) : rosterError ? (
              <p className="px-4 py-8 text-center text-sn-sm text-[color:var(--r)]">
                Could not load workspace members.
              </p>
            ) : emptyWorkspace ? (
              <div className="flex flex-col items-center px-5 py-10 text-center">
                <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[color:var(--blue)]">
                  <UsersRound className="size-6" aria-hidden />
                </span>
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
                  No sales reps in your workspace yet
                </p>
                <p className="mt-1 max-w-sm text-sn-xs text-[color:var(--t2)]">
                  Invite reps on the Members tab first, then add them to a team here.
                </p>
                <Link href="/team/invite" className={cn(PRIMARY, 'mt-4')}>
                  Invite members
                </Link>
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sn-sm text-[color:var(--t2)]">No reps match.</p>
            ) : (
              <ul className="divide-y divide-[color:var(--line2)]">
                {items.map((r) => {
                  const nameLabel = displayName(r)
                  const checked = selected.has(r.user_id)
                  return (
                    <li key={r.user_id}>
                      <button
                        type="button"
                        onClick={() => toggle(r.user_id)}
                        aria-pressed={checked}
                        className={cn(
                          'flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors',
                          checked
                            ? 'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]'
                            : 'hover:bg-[color:var(--s3)]/50',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded-md border',
                            checked
                              ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                              : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-transparent',
                          )}
                          aria-hidden
                        >
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold text-[color:var(--t1)]">
                          {initials(nameLabel)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                            {nameLabel}
                          </span>
                          <span className="block truncate text-sn-xs text-[color:var(--t3)]">
                            {r.email || formatRoleLabel(r.role)}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        {error ? (
          <p
            className="rounded-[12px] border border-[color:color-mix(in_oklab,var(--r)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s1))] px-3.5 py-2.5 text-sn-sm font-medium text-[color:var(--r)]"
            role="alert"
          >
            {error}
          </p>
        ) : null}
      </div>

      <div className="shrink-0 border-t border-[color:var(--line2)] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sn-sm text-[color:var(--t2)]">
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">{selectedCount}</span>{' '}
            selected
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className={QUIET}>
              Cancel
            </button>
            <button type="button" disabled={pending} onClick={() => void submit()} className={PRIMARY}>
              {pending ? 'Creating…' : 'Create team'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}