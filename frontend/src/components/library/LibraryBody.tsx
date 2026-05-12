'use client'

import { useMemo, useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { LibraryCourse, ModuleCategory, ModuleStatus, TrainingModule, LearningTrack } from '@/types/module'
import { PageHeader } from '@/components/ui/PageHeader'
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions'
import { LibraryTabs, type LibraryMainTab } from '@/components/library/LibraryTabs'
import { FilterRow, type LibrarySort } from '@/components/library/FilterRow'
import { CreateNewModuleCard, ModuleGrid } from '@/components/library/ModuleGrid'
import { LibraryModulePagination } from '@/components/library/LibraryModulePagination'
import { TracksSection } from '@/components/library/TracksSection'
import { AssignModal } from '@/components/library/AssignModal'
import { DeleteConfirmModal } from '@/components/library/DeleteConfirmModal'
import { ImportModal } from '@/components/library/ImportModal'
import { LibraryStatsStrip } from '@/components/library/LibraryStatsStrip'
import { LibraryCoursesSection } from '@/components/library/LibraryCoursesSection'
import { libraryModuleDetailHref } from '@/lib/library/moduleEditorHref'
import { fetchHatchCoursesForLibrary, filterCatalogLibraryCourses } from '@/lib/library/hatchCoursesForLibrary'
import { hasResumableLibraryChatDraft } from '@/lib/library/libraryChatCreateDraft'

type LibraryBodyProps = {
  initialModules: TrainingModule[]
  initialTracks: LearningTrack[]
  initialCourses: LibraryCourse[]
}

const STATUS_SORT: Record<ModuleStatus, number> = {
  live: 0,
  in_review: 1,
  draft: 2,
  archived: 3,
}

const MODULE_PAGE_SIZE = 6

export function LibraryBody({ initialModules, initialTracks, initialCourses }: LibraryBodyProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [modules, setModules] = useState<TrainingModule[]>(initialModules)
  const [tracks, setTracks] = useState<LearningTrack[]>(initialTracks)
  const [courses, setCourses] = useState<LibraryCourse[]>(initialCourses)
  const [resumeCoachVisible, setResumeCoachVisible] = useState(false)
  const [activeTab, setActiveTab] = useState<LibraryMainTab>('all')
  const [activeFilter, setActiveFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortOrder, setSortOrder] = useState<LibrarySort>('recent')
  const [assignModalModule, setAssignModalModule] = useState<TrainingModule | null>(null)
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [modulePage, setModulePage] = useState(1)
  const moduleBrowseRef = useRef<HTMLDivElement>(null)
  const prevModulePageRef = useRef<number | null>(null)
  /** Avoid scroll-on-mount (incl. React Strict Mode double effect): only scroll when filters truly change. */
  const filterScrollDepsPrev = useRef<{
    activeTab: LibraryMainTab
    activeFilter: string
    searchQuery: string
    sortOrder: LibrarySort
  } | null>(null)

  const counts = useMemo(() => {
    const nonArch = modules.filter((m) => m.status !== 'archived')
    const catalogCourseCount = filterCatalogLibraryCourses(courses).length
    return {
      /** “All modules” omits drafts so the grid matches published / in-review work only. */
      all: nonArch.filter((m) => m.status !== 'draft').length,
      live: modules.filter((m) => m.status === 'live').length,
      drafts: modules.filter((m) => m.status === 'draft' || m.status === 'in_review').length,
      courses: catalogCourseCount,
    }
  }, [modules, courses])

  const filteredModules = useMemo(() => {
    let list = [...modules]

    if (activeTab === 'all') {
      list = list.filter((m) => m.status !== 'archived' && m.status !== 'draft')
    } else if (activeTab === 'live') {
      list = list.filter((m) => m.status === 'live')
    } else if (activeTab === 'drafts') {
      list = list.filter((m) => m.status === 'draft' || m.status === 'in_review')
    } else if (activeTab === 'archived') {
      list = list.filter((m) => m.status === 'archived')
    } else if (activeTab === 'tracks' || activeTab === 'courses') {
      list = []
    }

    if (activeFilter !== 'all') {
      list = list.filter((m) => m.category === (activeFilter as ModuleCategory))
    }

    const q = searchQuery.trim().toLowerCase()
    if (q) list = list.filter((m) => m.title.toLowerCase().includes(q))

    if (sortOrder === 'recent') {
      list.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    } else if (sortOrder === 'name') {
      list.sort((a, b) => a.title.localeCompare(b.title))
    } else {
      list.sort((a, b) => STATUS_SORT[a.status] - STATUS_SORT[b.status] || b.updated_at.localeCompare(a.updated_at))
    }

    return list
  }, [modules, activeTab, activeFilter, searchQuery, sortOrder])

  const moduleTotalPages = Math.max(1, Math.ceil(filteredModules.length / MODULE_PAGE_SIZE))
  const modulePageSafe = Math.min(Math.max(1, modulePage), moduleTotalPages)

  const paginatedModules = useMemo(() => {
    const start = (modulePageSafe - 1) * MODULE_PAGE_SIZE
    return filteredModules.slice(start, start + MODULE_PAGE_SIZE)
  }, [filteredModules, modulePageSafe])

  useEffect(() => {
    const sync = () => setResumeCoachVisible(hasResumableLibraryChatDraft())
    sync()
    window.addEventListener('focus', sync)
    window.addEventListener('library-chat-draft-changed', sync)
    return () => {
      window.removeEventListener('focus', sync)
      window.removeEventListener('library-chat-draft-changed', sync)
    }
  }, [])

  useEffect(() => {
    const status = searchParams.get('status')
    if (status === 'drafts') setActiveTab('drafts')
    const tab = searchParams.get('tab')
    if (tab === 'courses') setActiveTab('courses')
  }, [searchParams])

  useEffect(() => {
    setModulePage(1)
  }, [activeTab, activeFilter, searchQuery, sortOrder])

  useEffect(() => {
    setModulePage((p) => Math.min(p, moduleTotalPages))
  }, [moduleTotalPages])

  useEffect(() => {
    if (prevModulePageRef.current === null) {
      prevModulePageRef.current = modulePageSafe
      return
    }
    if (prevModulePageRef.current === modulePageSafe) return
    prevModulePageRef.current = modulePageSafe
    moduleBrowseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [modulePageSafe])

  useEffect(() => {
    const curr = { activeTab, activeFilter, searchQuery, sortOrder }
    const prev = filterScrollDepsPrev.current
    filterScrollDepsPrev.current = curr
    if (prev === null) return
    if (
      prev.activeTab === curr.activeTab &&
      prev.activeFilter === curr.activeFilter &&
      prev.searchQuery === curr.searchQuery &&
      prev.sortOrder === curr.sortOrder
    ) {
      return
    }
    moduleBrowseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [activeTab, activeFilter, searchQuery, sortOrder])

  const refreshTracks = useCallback(async () => {
    const res = await fetch('/api/tracks')
    if (res.ok) setTracks((await res.json()) as LearningTrack[])
  }, [])

  const refreshModulesFromApi = useCallback(async () => {
    const res = await fetch('/api/modules', { credentials: 'include' })
    if (res.ok) setModules((await res.json()) as TrainingModule[])
  }, [])

  const refreshCoursesFromApi = useCallback(async () => {
    const next = await fetchHatchCoursesForLibrary()
    setCourses(next)
  }, [])

  useEffect(() => {
    void refreshCoursesFromApi()
  }, [refreshCoursesFromApi])

  useEffect(() => {
    const onModulesChanged = () => {
      void refreshModulesFromApi()
      void refreshCoursesFromApi()
    }
    window.addEventListener('library-modules-changed', onModulesChanged)
    return () => window.removeEventListener('library-modules-changed', onModulesChanged)
  }, [refreshModulesFromApi, refreshCoursesFromApi])

  const handleTabChange = useCallback(
    (t: LibraryMainTab) => {
      setActiveTab(t)
      const sp = new URLSearchParams(searchParams.toString())
      if (t === 'courses') sp.set('tab', 'courses')
      else sp.delete('tab')
      const q = sp.toString()
      router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false })
    },
    [pathname, router, searchParams],
  )

  const onModuleUpdate = useCallback(
    (m: TrainingModule) => {
      setModules((prev) => prev.map((x) => (x.id === m.id ? m : x)))
      void refreshTracks()
    },
    [refreshTracks],
  )

  const onModuleAdd = useCallback(
    (m: TrainingModule) => {
      setModules((prev) => [m, ...prev])
      void refreshTracks()
    },
    [refreshTracks],
  )

  return (
    <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)]">
        <PageHeader
          className="border-b border-[color:var(--line)] bg-transparent"
          relaxedTitleSpacing
          overline="Course library"
          title="Build courses, add modules & assign training"
          description="Create courses for onboarding or programs, attach multiple modules to each course, pull context from Company DNA when it’s ready, and track how reps progress — all in one place."
          backHref="/workspace"
          backLabel="Back to workspace"
          actions={
            <>
              <button type="button" className="btn-ghost text-[12px] font-medium" onClick={() => setImportModalOpen(true)}>
                Import
              </button>
              <button
                type="button"
                className="btn-primary text-[12px] font-semibold"
                onClick={() => router.push('/library/create')}
              >
                + New module
              </button>
              <GlobalChromeActions />
            </>
          }
        />

        <div className="flex flex-col gap-6 sm:gap-7">
          <LibraryStatsStrip counts={counts} trackCount={tracks.length} />

          {resumeCoachVisible ? (
            <div className="px-7 pt-1">
              <div className="flex flex-col gap-2 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[13px] leading-snug text-[color:var(--t1)]">
                  <span className="font-semibold">Coach in progress</span> — continue your new-module session where you left off.
                </p>
                <Link
                  href="/library/create?resume=1"
                  className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-95"
                >
                  Continue →
                </Link>
              </div>
            </div>
          ) : null}

          <LibraryTabs counts={counts} activeTab={activeTab} onTabChange={handleTabChange} />

          {activeTab === 'courses' ? (
            <LibraryCoursesSection
              initialCourses={courses}
              modules={modules}
              tracks={tracks}
              onCoursesChange={setCourses}
            />
          ) : activeTab !== 'tracks' ? (
            <div className="flex flex-col gap-6">
              <FilterRow
                search={searchQuery}
                onSearchChange={setSearchQuery}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                sortOrder={sortOrder}
                onSortChange={setSortOrder}
              />
              <div className="px-7 pb-12 pt-0">
                <div ref={moduleBrowseRef} className="scroll-mt-4">
                  <ModuleGrid
                    modules={paginatedModules}
                    onAssign={setAssignModalModule}
                    onEdit={(id) => router.push(libraryModuleDetailHref(id))}
                    onDelete={setDeleteConfirmId}
                    onCreateNew={() => router.push('/library/create')}
                    onModuleUpdate={onModuleUpdate}
                    onModuleAdd={onModuleAdd}
                    trailingSlot={
                      filteredModules.length > 0 ? (
                        <CreateNewModuleCard onClick={() => router.push('/library/create')} />
                      ) : undefined
                    }
                  />
                  <LibraryModulePagination
                    page={modulePageSafe}
                    totalPages={moduleTotalPages}
                    totalItems={filteredModules.length}
                    pageSize={MODULE_PAGE_SIZE}
                    onPageChange={setModulePage}
                  />
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'all' || activeTab === 'tracks' ? (
            <TracksSection tracks={tracks} onEditTrack={(id) => router.push(`/library/tracks/${id}`)} />
          ) : null}
        </div>
      </div>

      {assignModalModule ? (
        <AssignModal
          module={assignModalModule}
          onClose={() => setAssignModalModule(null)}
          onAssigned={(updated) => {
            setModules((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
            setAssignModalModule(null)
            void refreshTracks()
          }}
        />
      ) : null}
      {importModalOpen ? (
        <ImportModal
          onClose={() => setImportModalOpen(false)}
          onImported={(next) => {
            setModules(next)
            setImportModalOpen(false)
            void refreshTracks()
          }}
        />
      ) : null}

      {deleteConfirmId ? (
        <DeleteConfirmModal
          moduleId={deleteConfirmId}
          onClose={() => setDeleteConfirmId(null)}
          onConfirmed={() => {
            setModules((prev) => prev.filter((m) => m.id !== deleteConfirmId))
            setDeleteConfirmId(null)
            void refreshTracks()
            window.dispatchEvent(new CustomEvent('library-modules-changed'))
          }}
        />
      ) : null}
    </div>
  )
}
