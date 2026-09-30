'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useIndustryContextStore, INDUSTRY_CONTEXTS } from '@/store/industryContextStore'
import { authFetch } from '@/lib/api/authFetch'

type IndustryApiResponse = {
  industry_id: string
  industry_label?: string | null
  industry_locked?: boolean
}

/**
 * Read-only industry context from the user profile (set at signup).
 * Does not allow switching — keeps Training Hub and scenarios aligned.
 */
export function IndustryContextBadge() {
  const { activeContext, setContext, isLoading, setLoading } = useIndustryContextStore()
  const [line, setLine] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      const res = await authFetch<IndustryApiResponse>('/api/user/industry-context')
      if (cancelled || res.error || !res.data) {
        setLoading(false)
        return
      }
      const match = INDUSTRY_CONTEXTS.find((c) => c.id === res.data!.industry_id)
      if (match) {
        setContext(match)
      }
      const custom = res.data.industry_label?.trim()
      const persistedLabel = useIndustryContextStore.getState().activeContext.label
      setLine(custom && custom.length > 0 ? custom : match?.label ?? persistedLabel)
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [setContext, setLoading])

  return (
    <div
      className="inline-flex max-w-[min(100vw-2rem,340px)] min-h-[40px] items-center gap-2 rounded-full border px-3.5 py-2 text-sn-base font-semibold sm:min-h-[42px] sm:px-4 sm:text-sn-base"
      style={{
        borderColor: 'var(--sn-dash-gold-border, var(--border))',
        background: 'var(--sn-dash-gold-bg, var(--muted))',
        color: 'var(--foreground)',
      }}
      title="Your selling vertical (set when you joined). Training and practice use this context."
    >
      {isLoading ? (
        <Loader2 size={16} className="shrink-0 animate-spin text-muted-foreground" />
      ) : (
        <span className="text-base leading-none" aria-hidden>
          {activeContext.icon}
        </span>
      )}
      <span className="truncate font-medium">{line ?? activeContext.label}</span>
      <span className="hidden text-sn-xs font-normal text-muted-foreground sm:inline">· locked</span>
    </div>
  )
}
