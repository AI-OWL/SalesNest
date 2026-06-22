'use client'

import { ClipboardList, Layers } from 'lucide-react'
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar'

export type HatchHistoryViewId = 'practice' | 'calls'

const TABS = [
  { id: 'practice' as const, label: 'Practice sessions', icon: Layers },
  { id: 'calls' as const, label: 'Call coaching', icon: ClipboardList },
]

type HatchHistoryTabBarProps = {
  active: HatchHistoryViewId
  onChange: (view: HatchHistoryViewId) => void
}

export function HatchHistoryTabBar({ active, onChange }: HatchHistoryTabBarProps) {
  return (
    <PageSectionTabBar tabs={TABS} active={active} onChange={onChange} ariaLabel="History views" />
  )
}

export function parseHatchHistoryView(view: string | null): HatchHistoryViewId {
  if (view === 'calls') return 'calls'
  return 'practice'
}
