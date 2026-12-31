'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/store/authStore'
import {
  fetchIntegrations,
  type IntegrationListResponse,
} from '@/lib/api/integrationsPlatform'

export const INTEGRATIONS_QUERY_KEY = ['integrations'] as const

export function useIntegrations() {
  const queryClient = useQueryClient()
  const profile = useAuthStore((s) => s.profile)
  const orgId = (profile?.organization_id as string | undefined) || null
  const [timedOut, setTimedOut] = useState(false)

  const query = useQuery({
    queryKey: INTEGRATIONS_QUERY_KEY,
    queryFn: () => fetchIntegrations({}),
    staleTime: 15_000,
    placeholderData: (prev) => prev,
    retry: 0,
  })

  useEffect(() => {
    if (!query.isFetching) {
      setTimedOut(false)
      return
    }
    const t = window.setTimeout(() => setTimedOut(true), 3000)
    return () => window.clearTimeout(t)
  }, [query.isFetching, query.dataUpdatedAt])

  useEffect(() => {
    if (!orgId) return
    const channel = supabase
      .channel(`integrations-org-${orgId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'integrations',
          filter: `org_id=eq.${orgId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: INTEGRATIONS_QUERY_KEY })
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'integration_webhook_events',
          filter: `org_id=eq.${orgId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['integration-events'] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'audit_logs',
          filter: `org_id=eq.${orgId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['integration-audit'] })
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [orgId, queryClient])

  const unavailable = Boolean(query.error) || (timedOut && !query.data)

  const refetch = useCallback(() => {
    setTimedOut(false)
    return query.refetch()
  }, [query])

  const data: IntegrationListResponse | undefined = query.data

  return useMemo(
    () => ({
      data,
      isLoading: query.isLoading && !query.data,
      isFetching: query.isFetching,
      unavailable,
      error: query.error instanceof Error ? query.error.message : null,
      refetch,
    }),
    [data, query.isLoading, query.data, query.isFetching, unavailable, query.error, refetch],
  )
}
