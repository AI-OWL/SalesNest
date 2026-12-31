'use client'

import { useEffect, useMemo, useState } from 'react'
import { fetchPickerReps, fetchTeams, type PickerRep, type TeamListItem } from '@/features/teams/api'
import { previewAssign, publishAndAssign } from '@/features/course-builder/api'
import { cn } from '@/lib/utils'

export function AssignPanel({
  courseId,
  modulesApproved,
}: {
  courseId: string
  modulesApproved: boolean
}) {
  const [tab, setTab] = useState<'teams' | 'members'>('teams')
  const [teams, setTeams] = useState<TeamListItem[]>([])
  const [members, setMembers] = useState<PickerRep[]>([])
  const [teamIds, setTeamIds] = useState<string[]>([])
  const [userIds, setUserIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [email, setEmail] = useState(true)
  const [slack, setSlack] = useState(false)
  const [previewCount, setPreviewCount] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void fetchTeams().then((res) => {
      if (res.data) setTeams(res.data.filter((team) => !team.archived_at))
    })
    void fetchPickerReps({ page_size: 100 }).then((res) => {
      if (res.data?.items) setMembers(res.data.items)
      else if (Array.isArray(res.data)) setMembers(res.data as unknown as PickerRep[])
    })
  }, [])

  useEffect(() => {
    void previewAssign(courseId, teamIds, userIds).then((res) => {
      if (res.data) setPreviewCount(res.data.effective_learners_count)
    })
  }, [courseId, teamIds, userIds])

  const visibleMembers = useMemo(() => {
    return members.filter((member) => {
      const hay = `${member.full_name || ''} ${member.email || ''}`.toLowerCase()
      if (search && !hay.includes(search.toLowerCase())) return false
      if (role && member.role !== role) return false
      return true
    })
  }, [members, role, search])

  async function publish() {
    setBusy(true)
    setError(null)
    const channels = ['in_app', ...(email ? ['email'] : []), ...(slack ? ['slack'] : [])]
    const res = await publishAndAssign(courseId, {
      team_ids: teamIds,
      user_ids: userIds,
      due_at: dueAt ? new Date(dueAt).toISOString() : null,
      notify_channels: channels,
    })
    setBusy(false)
    if (res.error || !res.data) {
      setError(res.error || 'Publish failed')
      return
    }
    setResult(`Published and assigned to ${res.data.effective_learners_count} learners.`)
    setConfirm(false)
  }

  return (
    <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
      <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Assign to teams and members</h2>
      <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
        Overlapping team and member picks count once. Preview: {previewCount} learners.
      </p>
      <div className="mt-3 flex gap-2">
        {(['teams', 'members'] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'rounded-md px-2.5 py-1 text-sn-xs font-semibold',
              tab === id ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
            )}
          >
            {id === 'teams' ? 'Teams' : 'Members'}
          </button>
        ))}
      </div>
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search"
        className="mt-3 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm"
      />
      {tab === 'members' ? (
        <select
          value={role}
          onChange={(event) => setRole(event.target.value)}
          className="mt-2 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm"
        >
          <option value="">All roles</option>
          <option value="SALES_REP">Sales rep</option>
          <option value="ADMIN">Admin</option>
        </select>
      ) : null}
      <div className="mt-3 max-h-56 space-y-1 overflow-auto">
        {tab === 'teams'
          ? teams
              .filter((team) => team.name.toLowerCase().includes(search.toLowerCase()))
              .map((team) => (
                <label
                  key={team.id}
                  className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 hover:bg-[color:var(--s3)]"
                >
                  <span className="text-sn-sm text-[color:var(--t1)]">
                    {team.name} · {team.member_count}
                  </span>
                  <input
                    type="checkbox"
                    checked={teamIds.includes(team.id)}
                    onChange={(event) =>
                      setTeamIds((prev) =>
                        event.target.checked ? [...prev, team.id] : prev.filter((id) => id !== team.id),
                      )
                    }
                  />
                </label>
              ))
          : visibleMembers.map((member) => (
              <label
                key={member.user_id}
                className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 hover:bg-[color:var(--s3)]"
              >
                <span className="text-sn-sm text-[color:var(--t1)]">
                  {member.full_name || member.email} · {member.role}
                </span>
                <input
                  type="checkbox"
                  checked={userIds.includes(member.user_id)}
                  onChange={(event) =>
                    setUserIds((prev) =>
                      event.target.checked
                        ? [...prev, member.user_id]
                        : prev.filter((id) => id !== member.user_id),
                    )
                  }
                />
              </label>
            ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {teamIds.map((id) => (
          <span key={id} className="rounded-md bg-[color:var(--s3)] px-2 py-1 text-sn-xs">
            {teams.find((team) => team.id === id)?.name || 'Team'}
          </span>
        ))}
        {userIds.map((id) => (
          <span key={id} className="rounded-md bg-[color:var(--s3)] px-2 py-1 text-sn-xs">
            {members.find((member) => member.user_id === id)?.full_name || 'Member'}
          </span>
        ))}
      </div>
      <label className="mt-3 block text-sn-xs font-semibold text-[color:var(--t2)]">
        Due date
        <input
          type="date"
          value={dueAt}
          onChange={(event) => setDueAt(event.target.value)}
          className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm"
        />
      </label>
      <label className="mt-2 flex items-center gap-2 text-sn-sm">
        <input type="checkbox" checked={email} onChange={(event) => setEmail(event.target.checked)} />
        Email notification
      </label>
      <label className="mt-1 flex items-center gap-2 text-sn-sm">
        <input type="checkbox" checked={slack} onChange={(event) => setSlack(event.target.checked)} />
        Slack notification
      </label>
      {!modulesApproved ? (
        <p className="mt-3 text-sn-sm text-[color:var(--a)]">Approve every module before publishing.</p>
      ) : null}
      {confirm ? (
        <div className="mt-3 rounded-lg bg-[color:var(--s3)] p-3">
          <p className="text-sn-sm text-[color:var(--t1)]">
            Publish and assign this course to {previewCount} learners?
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void publish()}
              className="h-9 rounded-lg bg-[color:var(--blue)] px-3 text-sn-xs font-semibold text-white"
            >
              Confirm publish
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="h-9 px-3 text-sn-xs">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={!modulesApproved || busy}
          onClick={() => setConfirm(true)}
          className="mt-3 h-10 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white disabled:opacity-40"
        >
          Publish and assign
        </button>
      )}
      {error ? <p className="mt-2 text-sn-sm text-[color:var(--r)]">{error}</p> : null}
      {result ? <p className="mt-2 text-sn-sm text-[color:var(--g)]">{result}</p> : null}
    </div>
  )
}
