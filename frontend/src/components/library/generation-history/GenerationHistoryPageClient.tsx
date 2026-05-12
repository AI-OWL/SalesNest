'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BookOpen,
  Folder,
  LayoutGrid,
  Loader2,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react'
import { api } from '@/lib/api/authFetch'
import { fetchLabPageData } from '@/lib/api/labFetch'
import { libraryModuleDetailHref } from '@/lib/library/moduleEditorHref'
import type { LabActivity, LabModule } from '@/lib/types/lab'
import type { CourseSummary } from '@/store/hatchCourseStore'
import { PageHeader } from '@/components/ui/PageHeader'
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions'
import { cn } from '@/lib/utils'

export type GenerationHistoryTab = 'all' | 'modules' | 'courses' | 'practice' | 'challenges'

const TABS: {
  key: GenerationHistoryTab
  label: string
  hint: string
  Icon: typeof LayoutGrid
}[] = [
  { key: 'all', label: 'All', hint: 'Modules, courses & workspace activity', Icon: LayoutGrid },
  { key: 'modules', label: 'Modules', hint: 'AI-assisted & imported module bodies', Icon: BookOpen },
  { key: 'courses', label: 'Courses', hint: 'Hatch programs and versions', Icon: Folder },
  { key: 'practice', label: 'Practice', hint: 'Coach flows, voice milestones, drills', Icon: Target },
  { key: 'challenges', label: 'Challenges', hint: 'Quizzes & assessments', Icon: Trophy },
]

function isAiAssistedModule(m: LabModule): boolean {
  return m.source === 'dna' || m.source === 'wizard' || m.source === 'upload'
}

function isPracticeModule(m: LabModule): boolean {
  return (
    m.source === 'wizard' ||
    Boolean(m.hasMilestoneCall) ||
    /practice|drill|roleplay|rehearsal|voice/i.test(m.title)
  )
}

function isChallengeModule(m: LabModule): boolean {
  return Boolean(m.hasAssessmentQuiz)
}

function formatWhen(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return '—'
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d)
  } catch {
    return '—'
  }
}

type UnifiedRow = {
  id: string
  title: string
  subtitle: string
  when: string
  href: string
  badges: string[]
}

function activityHref(a: LabActivity): string {
  if (a.type === 'dna_refresh') return '/companydna'
  if (a.title.toLowerCase().includes('dna')) return '/companydna'
  return '/library'
}

function buildRows(modules: LabModule[], courses: CourseSummary[], activities: LabActivity[]): UnifiedRow[] {
  const modRows: UnifiedRow[] = modules.map((m) => {
    const badges = [m.status, m.source].filter(Boolean)
    return {
      id: `mod-${m.id}`,
      title: m.title,
      subtitle: `${m.estimatedMins} min · ${m.sectionCount} screens · ${m.createdBy}`,
      when: m.lastUpdatedAt,
      href: libraryModuleDetailHref(m.id),
      badges,
    }
  })

  const courseRows: UnifiedRow[] = courses.map((c) => ({
    id: `course-${c.id}`,
    title: c.title,
    subtitle: `Program · ${c.status}${c.version != null ? ` · v${c.version}` : ''}`,
    when: c.updated_at,
    href: `/hatch/admin/course/edit?courseId=${encodeURIComponent(c.id)}`,
    badges: [c.status],
  }))

  const actRows: UnifiedRow[] = activities.map((a) => ({
    id: `act-${a.id}`,
    title: a.title,
    subtitle: a.description,
    when: a.occurredAt,
    href: activityHref(a),
    badges: [a.type.replace(/_/g, ' ')],
  }))

  const merged = [...modRows, ...courseRows, ...actRows]
  merged.sort((x, y) => new Date(y.when).getTime() - new Date(x.when).getTime())
  return merged
}

function filterRows(rows: UnifiedRow[], tab: GenerationHistoryTab, modules: LabModule[]): UnifiedRow[] {
  if (tab === 'all') return rows
  if (tab === 'courses') return rows.filter((r) => r.id.startsWith('course-'))
  if (tab === 'modules') {
    const ids = new Set(modules.filter((m) => isAiAssistedModule(m)).map((m) => `mod-${m.id}`))
    return rows.filter((r) => r.id.startsWith('mod-') && ids.has(r.id))
  }
  if (tab === 'practice') {
    const ids = new Set(modules.filter(isPracticeModule).map((m) => `mod-${m.id}`))
    return rows.filter((r) => r.id.startsWith('mod-') && ids.has(r.id))
  }
  if (tab === 'challenges') {
    const ids = new Set(modules.filter(isChallengeModule).map((m) => `mod-${m.id}`))
    return rows.filter((r) => r.id.startsWith('mod-') && ids.has(r.id))
  }
  return rows
}

function tabCounts(modules: LabModule[], courses: CourseSummary[], rows: UnifiedRow[]) {
  const all = rows.length
  const modulesN = modules.filter((m) => isAiAssistedModule(m)).length
  const coursesN = courses.length
  const practiceN = modules.filter(isPracticeModule).length
  const challengesN = modules.filter(isChallengeModule).length
  return { all, modules: modulesN, courses: coursesN, practice: practiceN, challenges: challengesN }
}

export function GenerationHistoryPageClient() {
  const [tab, setTab] = useState<GenerationHistoryTab>('all')

  const query = useQuery({
    queryKey: ['generation-history'],
    staleTime: 60_000,
    queryFn: async () => {
      const [labRes, listRes] = await Promise.all([
        fetchLabPageData(),
        api.get<CourseSummary[]>('/api/hatch/courses/list'),
      ])
      if (labRes.error || !labRes.data) {
        throw new Error(labRes.error || 'Unable to load history')
      }
      if (listRes.error) {
        throw new Error(listRes.error)
      }
      const courses = listRes.data ?? []
      const modules = labRes.data.modules
      const activities = labRes.data.recentActivity
      const rows = buildRows(modules, courses, activities)
      return { modules, courses, activities, rows }
    },
  })

  const filtered = useMemo(() => {
    if (!query.data) return []
    return filterRows(query.data.rows, tab, query.data.modules)
  }, [query.data, tab])

  const counts = useMemo(() => {
    if (!query.data) return { all: 0, modules: 0, courses: 0, practice: 0, challenges: 0 }
    return tabCounts(query.data.modules, query.data.courses, query.data.rows)
  }, [query.data])

  return (
    <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)]">
        <PageHeader
          className="border-b border-[color:var(--line)] bg-transparent"
          relaxedTitleSpacing
          overline="Course library"
          title="Generation history"
          description="Everything your workspace has generated or shaped recently — modules, Hatch courses, and high-signal activity. Filter by type or jump back to create more."
          backHref="/library"
          backLabel="Back to library"
          actions={
            <>
              <Link
                href="/library/create"
                className="btn-primary inline-flex items-center gap-2 text-[12px] font-semibold"
              >
                <Sparkles className="size-3.5" aria-hidden />
                New generation
              </Link>
              <GlobalChromeActions />
            </>
          }
        />

        <div className="border-b border-[color:var(--line)] px-7" role="tablist" aria-label="History categories">
          <div className="-mb-px flex min-h-[48px] flex-wrap gap-1 sm:gap-2">
            {TABS.map((t) => {
              const active = tab === t.key
              const c = counts[t.key]
              const Icon = t.Icon
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={t.hint}
                  className={cn(
                    'relative flex items-center gap-2 rounded-t-lg px-3 py-3 text-[14px] transition-colors duration-150 sm:px-3.5',
                    active
                      ? 'font-semibold text-[color:var(--t1)] after:pointer-events-none after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[color:var(--blue)]'
                      : 'font-medium text-[color:var(--t1)]/[0.55] hover:text-[color:var(--t1)]',
                  )}
                  onClick={() => setTab(t.key)}
                >
                  <Icon className="size-4 shrink-0 opacity-80" aria-hidden />
                  <span>{t.label}</span>
                  <span
                    className={cn(
                      'inline-flex min-h-[1.35rem] min-w-[1.35rem] items-center justify-center rounded-md px-1.5 text-[11px] font-bold tabular-nums',
                      active
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                        : c === 0
                          ? 'bg-[color:var(--s2)] text-[color:var(--t1)]/[0.45]'
                          : 'bg-[color:var(--s3)] text-[color:var(--t1)]/[0.75]',
                    )}
                  >
                    {c}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="px-7 py-8">
          {query.isLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-20 text-[color:var(--t3)]">
              <Loader2 className="size-8 animate-spin text-[color:var(--blue)]" aria-hidden />
              <p className="text-[14px]">Loading workspace history…</p>
            </div>
          ) : query.isError ? (
            <div className="mx-auto max-w-md rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-6 py-8 text-center">
              <p className="text-[15px] font-medium text-[color:var(--t1)]">Could not load history</p>
              <p className="mt-2 text-[13px] text-[color:var(--t3)]">{String(query.error)}</p>
              <button
                type="button"
                className="btn-primary mt-5 text-[13px] font-semibold"
                onClick={() => void query.refetch()}
              >
                Retry
              </button>
            </div>
          ) : query.data && query.data.rows.length > 0 && filtered.length === 0 ? (
            <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-8 py-12 text-center">
              <p className="text-[17px] font-semibold text-[color:var(--t1)]">Nothing in this view yet</p>
              <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">
                Try another tab — or generate new content from the library. Manual-only modules appear under{' '}
                <strong className="font-semibold text-[color:var(--t1)]">All</strong> together with courses and activity.
              </p>
              <Link href="/library/create" className="btn-primary mt-6 text-[13px] font-semibold">
                Create with AI coach
              </Link>
            </div>
          ) : filtered.length === 0 ? (
            <div className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-8 py-14 text-center shadow-[0_12px_40px_-24px_rgba(0,0,0,0.45)]">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--t3)] ring-1 ring-[color:var(--line)]">
                <LayoutGrid className="size-7" aria-hidden />
              </div>
              <h2 className="mt-6 text-[18px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                No generated content yet
              </h2>
              <p className="mt-2 max-w-[40ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
                Start generating modules with the AI coach, scaffold multi-module courses, or publish programs — they will
                appear here with timestamps and quick links.
              </p>
              <Link
                href="/library/create"
                className="btn-primary mt-8 inline-flex items-center gap-2 px-5 py-3 text-[14px] font-semibold"
              >
                <Sparkles className="size-4" aria-hidden />
                Start in library
              </Link>
            </div>
          ) : (
            <ul className="mx-auto flex max-w-3xl flex-col gap-2">
              {filtered.map((r) => (
                <li key={r.id}>
                  <Link
                    href={r.href}
                    className="group flex flex-col gap-1 rounded-xl border border-[color:var(--line)]/80 bg-[color:var(--s2)]/80 px-4 py-3.5 transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s3)]/40 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-[color:var(--t1)] group-hover:text-[color:var(--blue)]">
                        {r.title}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-snug text-[color:var(--t2)]">{r.subtitle}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {r.badges.map((b) => (
                          <span
                            key={b}
                            className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)] ring-1 ring-[color:var(--line)]/70"
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    </div>
                    <time
                      className="shrink-0 text-[12px] tabular-nums text-[color:var(--t3)] sm:text-right"
                      dateTime={r.when}
                    >
                      {formatWhen(r.when)}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!query.isLoading && !query.isError && filtered.length > 0 ? (
          <p className="border-t border-[color:var(--line)] px-7 py-6 text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
            Showing the most recent items from your Hatch catalog and library activity. For per-module version diffs, open
            a module in the full editor.
          </p>
        ) : null}
      </div>
    </div>
  )
}
