'use client'

import { useMemo, useState, useCallback, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { ModuleCategory, ModuleStatus, TrainingModule, LearningTrack } from '@/types/module'
import { PageHeader } from '@/components/ui/PageHeader'
import { LibraryTabs, type LibraryMainTab } from '@/components/library/LibraryTabs'
import { FilterRow, type LibrarySort } from '@/components/library/FilterRow'
import { CreateNewModuleCard, ModuleGrid } from '@/components/library/ModuleGrid'
import { LibraryModulePagination } from '@/components/library/LibraryModulePagination'
import { TracksSection } from '@/components/library/TracksSection'
import { AssignModal } from '@/components/library/AssignModal'
import { DeleteConfirmModal } from '@/components/library/DeleteConfirmModal'
import { ImportModal } from '@/components/library/ImportModal'
import { NewModuleMethodModal, type NewModuleMethod } from '@/components/library/NewModuleMethodModal'
import { LibraryStatsStrip } from '@/components/library/LibraryStatsStrip'
import { libraryModuleDetailHref } from '@/lib/library/moduleEditorHref'

type LibraryBodyProps = {
  initialModules: TrainingModule[]
  initialTracks: LearningTrack[]
}

const STATUS_SORT: Record<ModuleStatus, number> = {
  live: 0,
  in_review: 1,
  draft: 2,
  archived: 3,
}

const MODULE_PAGE_SIZE = 6

export function LibraryBody({ initialModules, initialTracks }: LibraryBodyProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [modules, setModules] = useState<TrainingModule[]>(initialModules)
  const [tracks, setTracks] = useState<LearningTrack[]>(initialTracks)
  const [activeTab, setActiveTab] = useState<LibraryMainTab>('all')
  const [activeFilter, setActiveFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortOrder, setSortOrder] = useState<LibrarySort>('recent')
  const [assignModalModule, setAssignModalModule] = useState<TrainingModule | null>(null)
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [newModuleModalOpen, setNewModuleModalOpen] = useState(false)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [modulePage, setModulePage] = useState(1)
  const moduleBrowseRef = useRef<HTMLDivElement>(null)
  const prevModulePageRef = useRef<number | null>(null)
  const filterScrollGen = useRef(0)

  const counts = useMemo(() => {
    const nonArch = modules.filter((m) => m.status !== 'archived')
    return {
      all: nonArch.length,
      live: modules.filter((m) => m.status === 'live').length,
      drafts: modules.filter((m) => m.status === 'draft' || m.status === 'in_review').length,
    }
  }, [modules])

  const filteredModules = useMemo(() => {
    let list = [...modules]

    if (activeTab === 'all') {
      list = list.filter((m) => m.status !== 'archived')
    } else if (activeTab === 'live') {
      list = list.filter((m) => m.status === 'live')
    } else if (activeTab === 'drafts') {
      list = list.filter((m) => m.status === 'draft' || m.status === 'in_review')
    } else if (activeTab === 'archived') {
      list = list.filter((m) => m.status === 'archived')
    } else if (activeTab === 'tracks') {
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
    const status = searchParams.get('status')
    if (status === 'drafts') setActiveTab('drafts')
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
    filterScrollGen.current += 1
    if (filterScrollGen.current === 1) return
    moduleBrowseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [activeTab, activeFilter, searchQuery, sortOrder])

  const refreshTracks = useCallback(async () => {
    const res = await fetch('/api/tracks')
    if (res.ok) setTracks((await res.json()) as LearningTrack[])
  }, [])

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
          overline="Module library"
          title="Build, manage & assign training content"
          description="Create modules from your company DNA, assign them to reps, and track completion across your team — all in one place."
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
                onClick={() => setNewModuleModalOpen(true)}
              >
                + New module
              </button>
            </>
          }
        />

        <div className="flex flex-col gap-6 sm:gap-7">
          <LibraryStatsStrip counts={counts} trackCount={tracks.length} />

          <LibraryTabs counts={counts} activeTab={activeTab} onTabChange={setActiveTab} />

          {activeTab !== 'tracks' ? (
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
                    onCreateNew={() => setNewModuleModalOpen(true)}
                    onModuleUpdate={onModuleUpdate}
                    onModuleAdd={onModuleAdd}
                    trailingSlot={
                      filteredModules.length > 0 ? (
                        <CreateNewModuleCard onClick={() => setNewModuleModalOpen(true)} />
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

      <NewModuleMethodModal
        open={newModuleModalOpen}
        onOpenChange={setNewModuleModalOpen}
        onSelectMethod={(method: NewModuleMethod) => {
          setNewModuleModalOpen(false)
          router.push(`/library/create?method=${method}`)
        }}
      />
      {deleteConfirmId ? (
        <DeleteConfirmModal
          moduleId={deleteConfirmId}
          onClose={() => setDeleteConfirmId(null)}
          onConfirmed={() => {
            setModules((prev) => prev.filter((m) => m.id !== deleteConfirmId))
            setDeleteConfirmId(null)
            void refreshTracks()
          }}
        />
      ) : null}
    </div>
  )
}
