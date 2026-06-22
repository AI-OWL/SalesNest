'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  getTeamWorkspaceConnectionStatus,
  type TeamConnectionStatusResponse,
} from '@/features/team/teamConnectionsApi'
import { useAuthStore } from '@/store/authStore'

export function useTeamConnectionsData() {
  const { getToken } = useAuthStore()
  const [connectionData, setConnectionData] = useState<TeamConnectionStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not signed in')
      const connectionsRes = await getTeamWorkspaceConnectionStatus({ token })
      setConnectionData(connectionsRes)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load workspace connections')
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    void load()
  }, [load])

  return { connectionData, loading, error, reload: load }
}
