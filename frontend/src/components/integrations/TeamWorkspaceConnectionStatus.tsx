'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, MinusCircle, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import {
  getTeamWorkspaceConnectionStatus,
  type TeamConnectionStatusResponse,
} from '@/features/workspace/api'

function StatusDot({ status }: { status: string }) {
  const connected = status === 'connected' || status === 'error'
  return (
    <span
      className={cn(
        'inline-flex size-2 shrink-0 rounded-full',
        connected ? 'bg-[#30d158]' : 'bg-[color:var(--t3)]',
      )}
      title={connected ? 'Connected' : 'Not connected'}
      aria-hidden
    />
  )
}

export function TeamWorkspaceConnectionStatus() {
  const { getToken } = useAuthStore()
  const [data, setData] = useState<TeamConnectionStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      const res = await getTeamWorkspaceConnectionStatus({ token })
      setData(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load team connection status')
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <div
        id="team-workspace-status"
        className="flex items-center justify-center gap-2 border-t border-[color:var(--line)] px-7 py-10 text-[13px] text-[color:var(--t2)]"
      >
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Loading team workspace connections…
      </div>
    )
  }

  if (error) {
    return (
      <div
        id="team-workspace-status"
        className="border-t border-[color:var(--line)] px-7 py-8 text-[13px] text-[#ff6b6b]"
      >
        {error}
      </div>
    )
  }

  if (!data) return null

  const { required_providers, required_provider_labels, members, summary } = data

  return (
    <section
      id="team-workspace-status"
      className="scroll-mt-24 border-t border-[color:var(--line)] px-7 pb-10 pt-8"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            <Users className="size-3.5" aria-hidden />
            Team workspace connections
          </div>
          <h2 className="text-[17px] font-semibold tracking-tight text-[color:var(--t1)]">
            Rep connection status
          </h2>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
            See which sales reps have connected the workspace tools your team uses. Admins are
            notified when a rep skips or disconnects required tools.
          </p>
        </div>
        {summary.required_count > 0 ? (
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,#30d158_35%,var(--line2))] bg-[color:color-mix(in_oklab,#30d158_8%,var(--s2))] px-3 py-1 text-[11px] font-semibold text-[#30d158]">
              <CheckCircle2 className="size-3" aria-hidden />
              {summary.fully_connected} fully connected
            </span>
            {summary.partial > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,#fbbf24_35%,var(--line2))] bg-[color:color-mix(in_oklab,#fbbf24_8%,var(--s2))] px-3 py-1 text-[11px] font-semibold text-amber-300">
                <AlertCircle className="size-3" aria-hidden />
                {summary.partial} partial
              </span>
            ) : null}
            {summary.none_connected > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,#ff453a_35%,var(--line2))] bg-[color:color-mix(in_oklab,#ff453a_8%,var(--s2))] px-3 py-1 text-[11px] font-semibold text-[#ff6b6b]">
                <MinusCircle className="size-3" aria-hidden />
                {summary.none_connected} not connected
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {required_providers.length === 0 ? (
        <p className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t2)]">
          Connect workspace tools above (e.g. Slack, Gmail) to set which apps your team should use.
          Rep status will appear here once team tools are configured.
        </p>
      ) : members.length === 0 ? (
        <p className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t2)]">
          No sales reps on this team yet. Invite reps to see their connection status.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[color:var(--line2)]">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]">
                <th className="px-4 py-3 font-semibold text-[color:var(--t1)]">Rep</th>
                {required_provider_labels.map((label, i) => (
                  <th
                    key={required_providers[i]}
                    className="px-3 py-3 text-center font-semibold text-[color:var(--t2)]"
                  >
                    {label}
                  </th>
                ))}
                <th className="px-4 py-3 text-right font-semibold text-[color:var(--t2)]">Status</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr
                  key={member.profile_id}
                  className="border-b border-[color:var(--line2)] last:border-b-0 hover:bg-[color:var(--s2)]/60"
                >
                  <td className="px-4 py-3">
                    <p className="font-medium text-[color:var(--t1)]">{member.full_name}</p>
                    {member.email ? (
                      <p className="text-[11px] text-[color:var(--t3)]">{member.email}</p>
                    ) : null}
                  </td>
                  {required_providers.map((prov) => {
                    const st = member.providers[prov]?.status ?? 'disconnected'
                    return (
                      <td key={prov} className="px-3 py-3 text-center">
                        <span className="inline-flex items-center justify-center gap-1.5">
                          <StatusDot status={st} />
                          <span className="sr-only">
                            {st === 'connected' || st === 'error' ? 'Connected' : 'Not connected'}
                          </span>
                        </span>
                      </td>
                    )
                  })}
                  <td className="px-4 py-3 text-right">
                    {member.is_fully_connected ? (
                      <span className="text-[12px] font-semibold text-[#30d158]">All connected</span>
                    ) : member.connected_count === 0 ? (
                      <span className="text-[12px] font-semibold text-[#ff6b6b]">None</span>
                    ) : (
                      <span className="text-[12px] font-semibold text-amber-300">
                        {member.connected_count}/{summary.required_count}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
