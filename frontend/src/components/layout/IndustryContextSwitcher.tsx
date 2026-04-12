'use client'

import { useState, useRef, useEffect } from 'react'
import { ChevronDown, Check, Loader2 } from 'lucide-react'
import { useIndustryContextStore, INDUSTRY_CONTEXTS } from '@/store/industryContextStore'
import { authFetch } from '@/lib/api/authFetch'

export function IndustryContextSwitcher() {
  const { activeContext, setContext, isLoading, setLoading } = useIndustryContextStore()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const res = await authFetch<{ industry_id: string }>('/api/user/industry-context')
      if (cancelled || res.error || !res.data) return
      const match = INDUSTRY_CONTEXTS.find((c) => c.id === res.data!.industry_id)
      if (match) setContext(match)
    })()
    return () => {
      cancelled = true
    }
  }, [setContext])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleSwitch = async (ctx: (typeof INDUSTRY_CONTEXTS)[0]) => {
    if (ctx.id === activeContext.id) {
      setOpen(false)
      return
    }
    setLoading(true)
    setOpen(false)
    try {
      const res = await authFetch<{ industry_id: string }>('/api/user/industry-context', {
        method: 'POST',
        body: JSON.stringify({ industry_id: ctx.id }),
        headers: { 'Content-Type': 'application/json' },
      })
      if (res.error || !res.data) {
        console.error('Context switch failed', res.error)
        return
      }
      setContext(ctx)
    } catch (e) {
      console.error('Context switch failed', e)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors"
        style={{
          borderColor: 'var(--sn-dash-gold-border, var(--border))',
          background: 'var(--sn-dash-gold-bg, var(--muted))',
          color: 'var(--foreground)',
        }}
      >
        {isLoading ? (
          <Loader2 size={14} className="animate-spin text-muted-foreground" />
        ) : (
          <span className="text-base leading-none">{activeContext.icon}</span>
        )}
        <span className="hidden font-medium sm:inline">{activeContext.label}</span>
        <ChevronDown
          size={13}
          className={`text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl">
          <div className="border-b border-border px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Switch Industry
            </p>
          </div>
          <div className="py-2">
            {INDUSTRY_CONTEXTS.map((ctx) => (
              <button
                key={ctx.id}
                type="button"
                onClick={() => void handleSwitch(ctx)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted"
              >
                <span className="text-xl">{ctx.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{ctx.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{ctx.description}</p>
                </div>
                {activeContext.id === ctx.id && (
                  <Check size={14} className="shrink-0 text-primary" />
                )}
              </button>
            ))}
          </div>
          <div className="border-t border-border px-4 py-3">
            <p className="text-xs text-muted-foreground">
              Updates training scenarios, voice practice, and Hatch context.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
