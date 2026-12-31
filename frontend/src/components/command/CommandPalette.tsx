'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle,
  Headphones,
  Search,
  LayoutDashboard,
  Users,
  Phone,
  Trophy,
  Settings,
  Bell,
  GraduationCap,
  Zap,
  Swords,
  MessageSquare,
  Mic,
  BarChart2,
  ArrowRight,
  X,
  Dna,
  BookOpen,
  Plug,
  DoorOpen,
  History,
  CreditCard,
} from 'lucide-react'
import { useAuthStore, type UserRole } from '@/store/authStore'
import { isOwnerRole, isPlatformAdminRole, isStaffRole } from '@/lib/auth/roles'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { openSettingsToTab } from '@/store/settingsModalStore'
import { cn } from '@/lib/utils'

export const OPEN_COMMAND_PALETTE_EVENT = 'sn:open-command-palette'

export function openCommandPalette() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))
}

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
  const home = defaultAppHomeForRole(role)

  const nav = (
    label: string,
    icon: React.ElementType,
    href: string,
    sub?: string,
    keywords?: string,
  ): PaletteItem => ({
    id: href,
    label,
    sublabel: sub,
    icon,
    section: 'navigation',
    action: () => router.push(href),
    keywords: keywords ?? label.toLowerCase(),
  })

  const action = (
    id: string,
    label: string,
    icon: React.ElementType,
    run: () => void,
    sub?: string,
    keywords?: string,
  ): PaletteItem => ({
    id,
    label,
    sublabel: sub,
    icon,
    section: 'actions',
    action: run,
    keywords: keywords ?? label.toLowerCase(),
  })

  const navigation: PaletteItem[] = []

  if (isPlatformAdminRole(role)) {
    navigation.push(
      nav('Ops overview', LayoutDashboard, '/ops/overview', 'Platform operations'),
      nav('Settings', Settings, '/settings', 'Account settings'),
    )
  } else if (isOwnerRole(role)) {
    navigation.push(
      nav('Portfolio health', LayoutDashboard, '/owner', 'Owner overview'),
      nav('Branches', LayoutDashboard, '/owner/locations', 'Locations'),
      nav('Briefing', Bell, '/owner/briefing', 'Owner briefing inbox'),
      nav('Portfolio analytics', BarChart2, '/owner/analytics?area=people', 'People, benchmarks, leaderboards'),
      nav('Training & content', BookOpen, '/owner/training?area=dna', 'DNA, courses, adoption', 'library dna training'),
      nav('Practice desk', DoorOpen, '/open-house', 'Live practice floor'),
      nav('Flock', MessageSquare, '/flock', 'Team chat'),
      nav('Billing', CreditCard, '/billing', 'Plan & invoices'),
    )
  } else if (isStaffRole(role)) {
    navigation.push(
      nav('Overview', LayoutDashboard, home, 'Workspace dashboard', 'home workspace overview'),
      role === 'admin'
        ? nav('Knowledge Base', Dna, '/admin/knowledge', 'Connectors, documents & scorecards', 'dna company information knowledge')
        : nav('Company Information', Dna, '/companydna', 'Company DNA profile', 'dna company information'),
      nav('Library', BookOpen, '/library', 'Courses & modules', 'library courses modules content'),
      nav('Role Play & Practice', Phone, '/training', 'Practice & scenarios', 'training hub practice hatch roleplay'),
      nav('Real Call Capture', Headphones, '/home/call-insights', 'Scored customer calls', 'call coaching insights review'),
      nav('Deal Risk Brief', AlertTriangle, '/home/deal-risk', 'Deals that need attention', 'deals risk pipeline'),
      nav('Practice desk', DoorOpen, '/open-house', 'Live practice floor'),
      nav('Practice history', History, '/training/history', 'Past sessions'),
      nav('Team', Users, '/team', 'People & rankings'),
      nav('Analytics', BarChart2, '/analytics', 'Performance trends'),
      nav('Flock', MessageSquare, '/flock', 'Team chat'),
      nav('Integrations', Plug, '/settings/integrations', 'Connected tools', 'integrations crm slack'),
      nav('Billing', CreditCard, '/billing', 'Plan & invoices'),
    )
  } else {
    navigation.push(
      nav('Home', LayoutDashboard, '/home', 'Your dashboard'),
      nav('Training', GraduationCap, '/home/programs', 'Programs & courses'),
      nav('Training Hub', Phone, '/training', 'Practice & scenarios'),
      nav('Analytics', BarChart2, '/hatch/learn/analytics', 'Your progress'),
      nav('Leaderboard', Trophy, '/hatch/learn/leaderboard', 'Team rankings'),
      nav('Flock', MessageSquare, '/flock', 'Team chat'),
      nav('Practice desk', DoorOpen, '/open-house', 'Live practice floor'),
      nav('Skill Radar', BarChart2, '/analytics/skills', 'Your skill profile'),
      nav('Voice Mirror', Mic, '/analytics/voice-mirror', 'WPM, fillers, pacing'),
      nav('Daily Challenge', Zap, '/daily-challenge', "Today's scenario"),
    )
  }

  navigation.push(
    nav('Notifications', Bell, '/notifications', 'Alerts & updates'),
  )

  const actions: PaletteItem[] = [
    action(
      'settings',
      'Open settings',
      Settings,
      () => openSettingsToTab('profile'),
      'Profile, security, preferences',
      'settings profile account',
    ),
    ...(role === 'salesrep'
      ? [
          action(
            'start-daily',
            "Start today's challenge",
            Zap,
            () => router.push('/daily-challenge'),
            'Quick practice scenario',
          ),
          action(
            'battle',
            'Challenge a teammate',
            Swords,
            () => router.push('/training?mode=battle'),
            'Live battle mode',
          ),
        ]
      : []),
    ...(isStaffRole(role)
      ? [
          action(
            'new-course',
            'Create a course',
            BookOpen,
            () => router.push('/library/create'),
            'New course in Library',
            'create course new library',
          ),
          role === 'admin'
            ? action('company-dna', 'Add knowledge', Dna, () => router.push('/admin/knowledge/documents?new=1'), 'Upload a document or write a note', 'dna company information upload knowledge')
            : action(
                'company-dna',
                'Edit company information',
                Dna,
                () => router.push('/companydna'),
                'Company DNA editor',
                'dna company information',
              ),
        ]
      : []),
  ]

  const settingsShortcuts: PaletteItem[] = [
    {
      id: 'settings-notifications',
      label: 'Notification settings',
      sublabel: 'Manage alerts',
      icon: Bell,
      section: 'settings',
      action: () => router.push('/notifications/preferences'),
      keywords: 'notification settings alerts',
    },
    {
      id: 'settings-profile',
      label: 'Edit profile',
      sublabel: 'Name, avatar, timezone',
      icon: Settings,
      section: 'settings',
      action: () => openSettingsToTab('profile'),
      keywords: 'profile edit name avatar',
    },
    {
      id: 'settings-security',
      label: 'Account & security',
      sublabel: 'Password, 2FA',
      icon: Settings,
      section: 'settings',
      action: () => openSettingsToTab('security'),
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
            action: () => openSettingsToTab('owner_users'),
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

  let score = 0
  let qi = 0
  for (let i = 0; i < label.length && qi < q.length; i++) {
    if (label[i] === q[qi]) {
      score += 10
      qi++
    }
  }
  return qi === q.length ? score : 0
}

// ─── Section labels ───────────────────────────────────────────────────────────
const SECTION_LABELS: Record<string, string> = {
  recent: 'Recent',
  navigation: 'Navigation',
  actions: 'Quick actions',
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

  const [recentItems, setRecentItems] = useState<string[]>([])

  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem('sn-cmd-recent') || '[]')
      setRecentItems(stored.slice(0, 5))
    } catch {
      /* ignore */
    }
  }, [open])

  const allItems = buildItems(router, role)

  const filtered: PaletteItem[] = query
    ? allItems
        .map((item) => ({ item, score: fuzzyScore(query, item) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.item)
    : [
        ...recentItems
          .map((id) => allItems.find((i) => i.id === id))
          .filter(Boolean)
          .map((i) => ({ ...i!, section: 'recent' as const })),
        ...allItems.filter((i) => ['navigation', 'actions'].includes(i.section)).slice(0, 10),
      ]

  const sections: Record<string, PaletteItem[]> = {}
  filtered.forEach((item) => {
    if (!sections[item.section]) sections[item.section] = []
    sections[item.section].push(item)
  })

  const flatList = Object.values(sections).flat()

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setSelectedIdx(0)
  }, [])

  const toggle = useCallback(() => {
    setOpen((prev) => {
      if (prev) {
        setQuery('')
        setSelectedIdx(0)
      }
      return !prev
    })
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        toggle()
      }
      if (e.key === 'Escape' && open) {
        e.preventDefault()
        close()
      }
    }
    const onOpenEvent = () => {
      setOpen(true)
      setQuery('')
      setSelectedIdx(0)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent)
    }
  }, [open, toggle, close])

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 40)
      return () => window.clearTimeout(t)
    }
  }, [open])

  const executeItem = useCallback(
    (item: PaletteItem) => {
      try {
        const recent = JSON.parse(sessionStorage.getItem('sn-cmd-recent') || '[]') as string[]
        const next = [item.id, ...recent.filter((id) => id !== item.id)].slice(0, 5)
        sessionStorage.setItem('sn-cmd-recent', JSON.stringify(next))
      } catch {
        /* ignore */
      }
      item.action()
      close()
    },
    [close],
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIdx((i) => Math.min(i + 1, Math.max(flatList.length - 1, 0)))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIdx((i) => Math.max(i - 1, 0))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const item = flatList[selectedIdx]
        if (item) executeItem(item)
      }
    },
    [flatList, selectedIdx, executeItem],
  )

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${selectedIdx}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [selectedIdx])

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="backdrop"
          className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[12vh] sm:pt-[15vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          style={{ background: 'color-mix(in oklab, var(--bg) 35%, rgba(0,0,0,0.55))', backdropFilter: 'blur(6px)' }}
          onClick={close}
          role="presentation"
        >
          <motion.div
            key="panel"
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            className="relative w-full"
            style={{ maxWidth: 560 }}
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.45)]"
            >
              <div className="flex items-center gap-3 border-b border-[color:var(--line)] px-4 py-3.5">
                <Search className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setSelectedIdx(0)
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Search pages, actions, settings…"
                  className="min-w-0 flex-1 bg-transparent text-sn-base text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
                  aria-label="Search"
                />
                <div className="flex items-center gap-1.5">
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="rounded-md p-1 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                      aria-label="Clear search"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : null}
                  <kbd className="hidden rounded border border-[color:var(--line2)] bg-[color:var(--s2)] px-1.5 py-0.5 text-sn-xs text-[color:var(--t3)] sm:inline">
                    esc
                  </kbd>
                </div>
              </div>

              <div ref={listRef} className="max-h-[min(420px,52vh)] overflow-y-auto py-1.5">
                {flatList.length === 0 ? (
                  <div className="px-4 py-10 text-center text-sm text-[color:var(--t3)]">
                    No results for &ldquo;{query}&rdquo;
                  </div>
                ) : (
                  Object.entries(sections).map(([section, items]) => (
                    <div key={section} className="pb-1">
                      <div className="px-4 pb-1 pt-2.5 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                        {SECTION_LABELS[section] || section}
                      </div>
                      {items.map((item) => {
                        const globalIdx = flatList.indexOf(item)
                        const isSelected = globalIdx === selectedIdx
                        const Icon = item.icon
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-idx={globalIdx}
                            onClick={() => executeItem(item)}
                            onMouseEnter={() => setSelectedIdx(globalIdx)}
                            className={cn(
                              'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
                              isSelected
                                ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))]'
                                : 'hover:bg-[color:var(--s2)]',
                            )}
                          >
                            <div
                              className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-lg',
                                isSelected
                                  ? 'bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)] text-[color:var(--blue)]'
                                  : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                              )}
                            >
                              <Icon className="size-4" strokeWidth={1.75} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium text-[color:var(--t1)]">{item.label}</div>
                              {item.sublabel ? (
                                <div className="truncate text-xs text-[color:var(--t3)]">{item.sublabel}</div>
                              ) : null}
                            </div>
                            {isSelected ? (
                              <ArrowRight className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                            ) : null}
                          </button>
                        )
                      })}
                    </div>
                  ))
                )}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[color:var(--line)] px-4 py-2 text-sn-xs text-[color:var(--t3)]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-[color:var(--line2)] bg-[color:var(--s2)] px-1">↑↓</kbd>
                    Navigate
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-[color:var(--line2)] bg-[color:var(--s2)] px-1">↵</kbd>
                    Open
                  </span>
                </div>
                {profile?.full_name ? (
                  <span className="max-w-[160px] truncate">Signed in as {profile.full_name}</span>
                ) : null}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

// ─── Trigger button — embed in any header ────────────────────────────────────
export function CommandPaletteTrigger({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => openCommandPalette()}
      className={cn(
        'inline-flex h-9 w-full min-w-0 max-w-full items-center justify-start gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sm text-[color:var(--t2)]',
        'shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
        'transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
        className,
      )}
      aria-label="Search (Command K)"
    >
      <Search className="size-3.5 shrink-0 text-[color:var(--t3)]" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0 flex-1 truncate text-left">Search</span>
      <kbd className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-sn-xs text-[color:var(--t3)]">
        <span className="text-[10px] leading-none">⌘</span>
        <span className="leading-none">K</span>
      </kbd>
    </button>
  )
}
