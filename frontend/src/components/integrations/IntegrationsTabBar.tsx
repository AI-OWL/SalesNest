'use client'

import { Briefcase, Phone, Plug } from 'lucide-react'
import { cn } from '@/lib/utils'

export type IntegrationsTabId = 'workspace' | 'crm' | 'call-capture'

const TABS: {
  id: IntegrationsTabId
  label: string
  icon: typeof Plug
  adminOnly?: boolean
}[] = [
  { id: 'workspace', label: 'Workspace', icon: Plug },
  { id: 'crm', label: 'CRM', icon: Briefcase, adminOnly: true },
  { id: 'call-capture', label: 'Call capture', icon: Phone },
]

type IntegrationsTabBarProps = {
  active: IntegrationsTabId
  onChange: (tab: IntegrationsTabId) => void
  showCrmTab?: boolean
}

function tabPillClass(selected: boolean) {
  return cn(
    'inline-flex items-center gap-2 rounded-[8px] px-3.5 py-2 text-[13px] font-semibold transition-all duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--s1)]',
    selected
      ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  )
}

export function IntegrationsTabBar({ active, onChange, showCrmTab = false }: IntegrationsTabBarProps) {
  const visibleTabs = TABS.filter((tab) => !tab.adminOnly || showCrmTab)

  return (
    <div
      role="tablist"
      aria-label="Integration categories"
      className="inline-flex items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5"
    >
      {visibleTabs.map((tab) => {
        const selected = active === tab.id
        const Icon = tab.icon
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={tabPillClass(selected)}
          >
            <Icon className="size-4 shrink-0 opacity-90" aria-hidden />
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

export function parseIntegrationsTab(
  tab: string | null,
  opts?: { callCaptureCallback?: boolean },
): IntegrationsTabId {
  if (opts?.callCaptureCallback || tab === 'call-capture') return 'call-capture'
  if (tab === 'crm') return 'crm'
  return 'workspace'
}
