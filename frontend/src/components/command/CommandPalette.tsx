'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search, LayoutDashboard, Users, Phone, Trophy,
  Settings, Bell, GraduationCap, Zap, Swords,
  Award, MessageSquare, Mic, BarChart2,
  ChevronRight, Clock, X, ArrowRight
} from 'lucide-react'
import { useAuthStore, type UserRole } from '@/store/authStore'
import { isOwnerRole } from '@/lib/auth/roles'

// ─── Types ───────────────────────────────────────────────────────────────────
interface PaletteItem {
  id: string
  label: string
  sublabel?: string
  icon: React.ElementType
  section: 'navigation' | 'actions' | 'settings' | 'recent'
  action: () => void
  keywords?: string
}

// ─── All available items ──────────────────────────────────────────────────────
function buildItems(router: ReturnType<typeof useRouter>, role: UserRole): PaletteItem[] {
  const nav = (label: string, icon: React.ElementType, href: string, sub?: string): PaletteItem => ({
    id: href,
    label,
    sublabel: sub,
    icon,
    section: 'navigation',
    action: () => router.push(href),
    keywords: label.toLowerCase(),
  })

  const action = (id: string, label: string, icon: React.ElementType, href: string, sub?: string): PaletteItem => ({
    id,
    label,
    sublabel: sub,
    icon,
    section: 'actions',
    action: () => router.push(href),
    keywords: label.toLowerCase(),
  })

  const navigation: PaletteItem[] = [
    nav('Workspace', LayoutDashboard, '/home', 'Overview & stats'),
    ...(role === 'salesrep' ? [nav('Training Hub', Phone, '/training', 'Hatch practice & scenarios')] : []),
    nav('Team', Trophy, '/team?tab=rankings', 'Team rankings'),
    nav('Analytics', BarChart2, '/analytics', 'Skills & performance trends'),
    nav('Skill Radar', BarChart2, '/analytics/skills', 'Your 8-axis skill profile'),
    nav('Voice Mirror', Mic, '/analytics/voice-mirror', 'WPM, fillers, pacing'),
    nav('Daily Challenge', Zap, '/daily-challenge', "Today's scenario"),
    nav('Certifications', Award, '/certifications', 'Earn verified certs'),
    nav('Notifications', Bell, '/notifications', 'Alerts & updates'),
    nav(
      'Settings',
      Settings,
      isOwnerRole(role) ? '/settings?tab=owner_users' : '/settings',
      isOwnerRole(role)
        ? 'Account, stores, alerts, CRM'
        : role === 'salesrep'
          ? 'Profile and security'
          : 'Profile, security, and team',
    ),
    nav('Training courses', GraduationCap, '/hatch/learn', 'Hatch-powered learning'),
  ]

  const actions: PaletteItem[] = [
    action('start-daily', 'Start Today\'s Challenge', Zap, '/daily-challenge', 'Quick 5-min scenario'),
    ...(role === 'salesrep'
      ? [action('battle', 'Challenge a Teammate', Swords, '/training?mode=battle', 'Live battle mode')]
      : []),
    action('ai-coach', 'Open Hatch Coach Chat', MessageSquare, '/team', 'Post-call debrief'),
  ]

  const settingsShortcuts: PaletteItem[] = [
    // Settings shortcuts
    {
      id: 'settings-notifications',
      label: 'Notification Settings',
      sublabel: 'Manage alerts',
      icon: Bell,
      section: 'settings',
      action: () => router.push('/notifications/preferences'),
      keywords: 'notification settings alerts',
    },
    {
      id: 'settings-profile',
      label: 'Edit Profile',
      sublabel: 'Name, avatar, timezone',
      icon: Settings,
      section: 'settings',
      action: () => router.push('/settings?tab=profile'),
      keywords: 'profile edit name avatar',
    },
    {
      id: 'settings-security',
      label: 'Account & Security',
      sublabel: 'Password, 2FA',
      icon: Settings,
      section: 'settings',
      action: () => router.push('/settings?tab=security'),
      keywords: 'security password account 2fa',
    },
    ...(isOwnerRole(role)
      ? [
          {
            id: 'settings-portfolio',
            label: 'Portfolio settings',
            sublabel: 'Users, stores, alerts, CRM',
            icon: Settings,
            section: 'settings' as const,
            action: () => router.push('/settings?tab=owner_users'),
            keywords: 'portfolio admin stores crm users owner',
          },
        ]
      : []),
  ]

  return [...navigation, ...actions, ...settingsShortcuts]
}

// ─── Simple fuzzy scorer ──────────────────────────────────────────────────────
function fuzzyScore(query: string, item: PaletteItem): number {
  if (!query) return 1
  const q = query.toLowerCase()
  const label = item.label.toLowerCase()
  const sub = (item.sublabel || '').toLowerCase()
  const kw = (item.keywords || '').toLowerCase()

  if (label === q) return 100
  if (label.startsWith(q)) return 80
  if (label.includes(q)) return 60
  if (sub.includes(q)) return 40
  if (kw.includes(q)) return 30

  // Character-level fuzzy
  let score = 0
  let qi = 0
  for (let i = 0; i < label.length && qi < q.length; i++) {
    if (label[i] === q[qi]) { score += 10; qi++ }
  }
  return qi === q.length ? score : 0
}

// ─── Section labels ───────────────────────────────────────────────────────────
const SECTION_LABELS: Record<string, string> = {
  recent: 'Recent',
  navigation: 'Navigation',
  actions: 'Quick Actions',
  settings: 'Settings',
}

// ─── Main component ───────────────────────────────────────────────────────────
export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIdx, setSelectedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const { profile, role } = useAuthStore()

  // Retrieve recent pages from sessionStorage
  const [recentItems, setRecentItems] = useState<string[]>([])

  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem('sn-cmd-recent') || '[]')
      setRecentItems(stored.slice(0, 5))
    } catch { /* ignore */ }
  }, [open])

  const allItems = buildItems(router, role)

  // Filter + score
  const filtered: PaletteItem[] = query
    ? allItems
        .map(item => ({ item, score: fuzzyScore(query, item) }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(x => x.item)
    : [
        // Show recent first when no query
        ...recentItems
          .map(id => allItems.find(i => i.id === id))
          .filter(Boolean)
          .map(i => ({ ...i!, section: 'recent' as const })),
        ...allItems.filter(i => ['navigation', 'actions'].includes(i.section)).slice(0, 8),
      ]

  // Group by section
  const sections: Record<string, PaletteItem[]> = {}
  filtered.forEach(item => {
    if (!sections[item.section]) sections[item.section] = []
    sections[item.section].push(item)
  })

  const flatList = Object.values(sections).flat()

  // Keyboard shortcut: Cmd+K / Ctrl+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setOpen(prev => !prev)
        setQuery('')
        setSelectedIdx(0)
      }
      if (e.key === 'Escape' && open) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open])

  // Focus input on open
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [open])

  // Arrow key navigation
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIdx(i => Math.min(i + 1, flatList.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIdx(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = flatList[selectedIdx]
      if (item) executeItem(item)
    }
  }, [flatList, selectedIdx])

  // Scroll selected into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${selectedIdx}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [selectedIdx])

  const executeItem = (item: PaletteItem) => {
    // Save to recent
    try {
      const recent = JSON.parse(sessionStorage.getItem('sn-cmd-recent') || '[]') as string[]
      const next = [item.id, ...recent.filter(id => id !== item.id)].slice(0, 5)
      sessionStorage.setItem('sn-cmd-recent', JSON.stringify(next))
    } catch { /* ignore */ }

    item.action()
    setOpen(false)
    setQuery('')
  }

  return (
    <>
      {/* Trigger button (shown in header — exported separately) */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="backdrop"
            className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)' }}
            onClick={() => setOpen(false)}
          >
            <motion.div
              key="panel"
              className="relative w-full mx-4"
              style={{ maxWidth: 600 }}
              initial={{ opacity: 0, scale: 0.95, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -8 }}
              transition={{ duration: 0.2, ease: [0.34, 1.56, 0.64, 1] }}
              onClick={e => e.stopPropagation()}
            >
              {/* Panel */}
              <div
                className="rounded-xl overflow-hidden shadow-2xl border"
                style={{
                  background: 'var(--sn-bg-elevated, #1C1F33)',
                  borderColor: 'var(--sn-border-md, rgba(255,255,255,0.12))',
                  boxShadow: '0 24px 48px rgba(0,0,0,0.55)',
                }}
              >
                {/* Search input */}
                <div className="flex items-center gap-3 px-4 py-3 border-b" style={{ borderColor: 'var(--sn-border, rgba(255,255,255,0.07))' }}>
                  <Search className="w-4 h-4 shrink-0 text-muted-foreground" />
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={e => { setQuery(e.target.value); setSelectedIdx(0) }}
                    onKeyDown={handleKeyDown}
                    placeholder="Search or jump to..."
                    className="flex-1 bg-transparent outline-none text-[15px] text-foreground placeholder:text-muted-foreground"
                  />
                  <div className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 text-[10px] rounded border text-muted-foreground" style={{ borderColor: 'var(--sn-border-md)' }}>esc</kbd>
                    {query && (
                      <button onClick={() => setQuery('')} className="ml-1 text-muted-foreground hover:text-foreground transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Results */}
                <div ref={listRef} className="overflow-y-auto" style={{ maxHeight: 420 }}>
                  {flatList.length === 0 ? (
                    <div className="py-10 text-center text-sm text-muted-foreground">
                      No results for &ldquo;{query}&rdquo;
                    </div>
                  ) : (
                    Object.entries(sections).map(([section, items]) => (
                      <div key={section}>
                        <div className="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                          {SECTION_LABELS[section] || section}
                        </div>
                        {items.map(item => {
                          const globalIdx = flatList.indexOf(item)
                          const isSelected = globalIdx === selectedIdx
                          const Icon = item.icon
                          return (
                            <button
                              key={item.id}
                              data-idx={globalIdx}
                              onClick={() => executeItem(item)}
                              onMouseEnter={() => setSelectedIdx(globalIdx)}
                              className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                              style={{
                                background: isSelected ? 'var(--sn-bg-hover, #232640)' : 'transparent',
                              }}
                            >
                              <div
                                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                                style={{
                                  background: isSelected ? 'rgba(45,212,191,0.14)' : 'hsl(var(--muted))',
                                  color: isSelected ? 'var(--sn-red)' : 'var(--sn-text-2, #8B90A7)',
                                }}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-foreground truncate">{item.label}</div>
                                {item.sublabel && (
                                  <div className="text-xs text-muted-foreground truncate">{item.sublabel}</div>
                                )}
                              </div>
                              {isSelected && <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                            </button>
                          )
                        })}
                      </div>
                    ))
                  )}
                </div>

                {/* Footer */}
                <div
                  className="flex items-center justify-between px-4 py-2 text-[11px] text-muted-foreground border-t"
                  style={{ borderColor: 'var(--sn-border, rgba(255,255,255,0.07))' }}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1"><kbd className="px-1 rounded border" style={{ borderColor: 'var(--sn-border-md)' }}>↑↓</kbd> Navigate</span>
                    <span className="flex items-center gap-1"><kbd className="px-1 rounded border" style={{ borderColor: 'var(--sn-border-md)' }}>↵</kbd> Open</span>
                  </div>
                  {profile?.full_name && (
                    <span className="truncate max-w-[160px]">Signed in as {profile.full_name}</span>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

// ─── Trigger button — embed in any header ────────────────────────────────────
export function CommandPaletteTrigger({ className }: { className?: string }) {
  return (
    <button
      onClick={() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }))
      }}
      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm text-muted-foreground transition-all hover:text-foreground hover:border-primary/40 ${className ?? ''}`}
      style={{ borderColor: 'var(--sn-border-md)', background: 'var(--sn-bg-elevated)' }}
    >
      <Search className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Search...</span>
      <kbd className="hidden sm:flex items-center gap-0.5 text-[10px] opacity-60">
        <span>⌘</span><span>K</span>
      </kbd>
    </button>
  )
}
