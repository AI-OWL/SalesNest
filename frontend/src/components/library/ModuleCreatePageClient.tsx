'use client'

import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import type { TrainingModule, LearningTrack } from '@/types/module'
import { libraryModuleDetailHref, libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { DnaCompanyProfileHint } from '@/components/library/DnaCompanyProfileHint'
import { DnaHeaderOngoingKpis } from '@/components/library/DnaHeaderOngoingKpis'
import {
  DnaCreateFlow,
  UploadCreateFlow,
  WizardCreateFlow,
} from '@/components/library/module-create/ModuleCreateFlows'
import { ModuleCreateChatExperience } from '@/components/library/module-create/ModuleCreateChatExperience'
import { CourseEngineWizard } from '@/components/course/CourseEngineWizard'
import { TrainingReadinessCard } from '@/components/library/TrainingReadinessCard'
import { cn } from '@/lib/utils'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire } from '@/lib/companyDnaQuery'
import { isDnaUnlockedForDnaModuleBuilder, overallHealthFromWire } from '@/lib/companyDna/dnaLibraryGates'
import { useHatchCourseStore } from '@/store/hatchCourseStore'

type ToastKind = 'success' | 'info' | 'building' | 'error'

type ModuleCreatePageClientProps = {
  initialTracks: LearningTrack[]
}

type Flow = 'choose' | 'dna' | 'wizard' | 'upload' | 'chat' | 'course-wizard'

function ToastStack({
  items,
  onDismiss,
}: {
  items: { id: string; kind: ToastKind; text: string }[]
  onDismiss: (id: string) => void
}) {
  return (
    <div className="pointer-events-none fixed bottom-6 right-6 z-[110] flex flex-col gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex max-w-[min(360px,calc(100vw-2rem))] items-start gap-2 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-4 py-3 text-sn-xs text-[color:var(--t1)] shadow-lg"
        >
          <span
            className={
              t.kind === 'success'
                ? 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--g)]'
                : t.kind === 'error'
                  ? 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--r)]'
                  : t.kind === 'building'
                    ? 'mt-1 h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[color:var(--a)]'
                    : 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--blue)]'
            }
          />
          <p className="flex-1 leading-snug">{t.text}</p>
          <button
            type="button"
            className="shrink-0 text-sn-xs text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            onClick={() => onDismiss(t.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}

function mapCohortQueryToDnaAudience(
  raw: string | null,
): 'new_hire' | 'experienced' | 'manager' | null {
  if (raw === 'new_hire') return 'new_hire'
  if (raw === 'experienced') return 'experienced'
  /** Workspace “Existing reps” segment maps to experienced-rep DNA preset (API has no fourth bucket). */
  if (raw === 'existing') return 'experienced'
  return null
}

export function ModuleCreatePageClient({ initialTracks }: ModuleCreatePageClientProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const pageId = useId()
  const [tracks] = useState<LearningTrack[]>(initialTracks)
  const [flow, setFlow] = useState<Flow>('course-wizard')
  const [dnaAudienceFromCohort, setDnaAudienceFromCohort] = useState<'new_hire' | 'experienced' | 'manager' | null>(
    null,
  )
  const [dirty, setDirty] = useState(false)
  const [abandonOpen, setAbandonOpen] = useState(false)
  const [toasts, setToasts] = useState<{ id: string; kind: ToastKind; text: string }[]>([])
  const [building, setBuilding] = useState(false)
  const dnaLockToastShown = useRef(false)

  const { data: dnaWire, isPending: dnaLoading, isError: dnaErr } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
  })
  const dnaOverall = overallHealthFromWire(dnaWire?.health_scores)
  /** While loading, block DNA path to avoid a race into the flow before we know health. */
  const dnaFromProfilePathLocked =
    dnaLoading || dnaErr || !isDnaUnlockedForDnaModuleBuilder(dnaOverall)

  const pushToast = useCallback((text: string, kind: ToastKind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setToasts((prev) => [...prev, { id, kind, text }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4000)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  useLayoutEffect(() => {
    if (dnaAudienceFromCohort != null) return

    const cohort = searchParams.get('cohort')
    const mapped = mapCohortQueryToDnaAudience(cohort)
    if (mapped) {
      if (dnaLoading) return
      if (dnaFromProfilePathLocked) {
        setFlow('upload')
        setDirty(false)
        router.replace('/library/create', { scroll: false })
        if (!dnaLockToastShown.current) {
          dnaLockToastShown.current = true
          pushToast('Company Information builder unlocks at 40% overall health — starting you in Upload instead.', 'info')
        }
        return
      }
      setDnaAudienceFromCohort(mapped)
      setFlow('dna')
      setDirty(false)
      router.replace('/library/create', { scroll: false })
      return
    }

    const method = searchParams.get('method')
    if (method === 'wizard' || method === 'upload') {
      setFlow(method)
      setDirty(false)
      router.replace('/library/create', { scroll: false })
      return
    }
    if (method === 'dna') {
      if (dnaLoading) return
      if (dnaFromProfilePathLocked) {
        setFlow('upload')
        setDirty(false)
        router.replace('/library/create', { scroll: false })
        if (!dnaLockToastShown.current) {
          dnaLockToastShown.current = true
          pushToast('Company Information builder unlocks at 40% overall health — starting you in Upload instead.', 'info')
        }
        return
      }
      setFlow('dna')
      setDirty(false)
      router.replace('/library/create', { scroll: false })
      return
    }

    // Check if a specific method other than default is requested
    const view = searchParams.get('view')
    if (view === 'chat') {
      setFlow('chat')
      setDirty(false)
      router.replace('/library/create', { scroll: false })
      return
    }
    // Default: one vehicle-agnostic course engine.
    setFlow('course-wizard')
    setDirty(false)
  }, [dnaAudienceFromCohort, dnaFromProfilePathLocked, dnaLoading, pushToast, router, searchParams])

  const exitToLibrary = useCallback(() => {
    router.push('/library')
    router.refresh()
  }, [router])

  const tryClose = useCallback(() => {
    if (dirty) {
      setAbandonOpen(true)
      return
    }
    exitToLibrary()
  }, [dirty, exitToLibrary])

  const closeWhileBuilding = useCallback(() => {
    pushToast("Building your module — we'll notify you when done", 'building')
    setBuilding(false)
    exitToLibrary()
  }, [exitToLibrary, pushToast])

  const onCreated = useCallback(
    (newModule: TrainingModule, opts?: { navigateTo?: 'edit' | 'detail' }) => {
      if (opts?.navigateTo === 'edit') {
        router.push(libraryModuleEditorHref(newModule.id, newModule.course_id))
        router.refresh()
        return
      }
      if (opts?.navigateTo === 'detail') {
        router.push(libraryModuleDetailHref(newModule.id, newModule.course_id))
        router.refresh()
        return
      }
      router.push('/library')
      router.refresh()
    },
    [router],
  )

  const onFinishedCourse = useCallback(
    async (courseId: string) => {
      await useHatchCourseStore.getState().fetchCourse(courseId)
      router.push(`/library?tab=courses`)
      router.refresh()
    },
    [router],
  )

  const onFinished = useCallback(
    async (m: TrainingModule, action: 'draft' | 'live' | 'edit') => {
      if (action === 'edit') {
        onCreated(m, { navigateTo: 'edit' })
        return
      }
      if (action === 'live') {
        pushToast('Module published and ready to assign', 'success')
      } else {
        pushToast('Module saved as draft', 'info')
      }
      window.setTimeout(() => onCreated(m, {}), 1200)
    },
    [onCreated, pushToast],
  )

  const flowKey = `${flow}`
  const isChat = flow === 'chat'
  const isCourseWizard = flow === 'course-wizard'
  const isChooser = flow === 'choose'

  const resumeFromQuery = searchParams.get('resume') === '1'

  const body =
    flow === 'choose' ? (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <div>
          <h1 className="text-[1.6rem] font-semibold tracking-tight text-[color:var(--t1)]">
            How would you like to create your lesson?
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">
            SalesNest drafts the lesson. You review exceptions, missing company facts, and anything that should not be taught until it is confirmed.
          </p>
        </div>
        <TrainingReadinessCard dna={dnaWire} />
        {[
          {
            id: 'course-wizard' as const,
            title: 'Generate with AI',
            body: 'Describe what reps should learn. SalesNest builds the lesson and places it in the right module.',
          },
          {
            id: 'upload' as const,
            title: 'Upload company materials',
            body: 'Upload guides, scripts, or product documents. SalesNest extracts the usable facts and proposes lessons.',
          },
          {
            id: 'wizard' as const,
            title: 'Build manually',
            body: 'Write or edit the lesson yourself. SalesNest checks the learning objective and can add practice.',
          },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => {
              setFlow(option.id)
              setDirty(false)
            }}
            className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4 text-left transition-colors hover:bg-[color:var(--s2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          >
            <p className="text-sm font-semibold text-[color:var(--t1)]">{option.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-[color:var(--t2)]">{option.body}</p>
          </button>
        ))}
      </div>
    ) : flow === 'course-wizard' ? (
      <CourseEngineWizard key={flowKey} onClose={exitToLibrary} />
    ) : flow === 'chat' ? (
      <ModuleCreateChatExperience
        key={flowKey}
        tracks={tracks}
        resumeIntent={resumeFromQuery}
        onResumeConsumed={() => router.replace('/library/create', { scroll: false })}
        onCancel={tryClose}
        onCloseWhileBuilding={closeWhileBuilding}
        onBuildingPhaseChange={setBuilding}
        onDirty={setDirty}
        pushToast={pushToast}
        onFinished={onFinished}
        onFinishedCourse={onFinishedCourse}
      />
    ) : flow === 'dna' ? (
      <DnaCreateFlow
        key={flowKey}
        tracks={tracks}
        initialAudience={dnaAudienceFromCohort}
        onCancel={tryClose}
        onCloseWhileBuilding={closeWhileBuilding}
        onBuildingPhaseChange={setBuilding}
        onDirty={setDirty}
        pushToast={pushToast}
        onFinished={onFinished}
      />
    ) : flow === 'wizard' ? (
      <WizardCreateFlow
        key={flowKey}
        tracks={tracks}
        onCancel={tryClose}
        onCloseWhileBuilding={closeWhileBuilding}
        onBuildingPhaseChange={setBuilding}
        onDirty={setDirty}
        pushToast={pushToast}
        onFinished={onFinished}
        onFinishedCourse={onFinishedCourse}
      />
    ) : (
      <UploadCreateFlow
        key={flowKey}
        tracks={tracks}
        onCancel={tryClose}
        onCloseWhileBuilding={closeWhileBuilding}
        onBuildingPhaseChange={setBuilding}
        onDirty={setDirty}
        pushToast={pushToast}
        onFinished={onFinished}
        onFinishedCourse={onFinishedCourse}
      />
    )

  const handleHeaderBack = () => {
    if (building) closeWhileBuilding()
    else tryClose()
  }

  const flowSubtitle =
    flow === 'chat'
      ? 'Coach chat'
      : flow === 'dna'
        ? 'Company Information'
        : flow === 'wizard'
          ? 'Hatch'
          : 'Upload or manual'

  const isDnaFlow = flow === 'dna'

  return (
    <div
      className={cn(
        /* Bumps --t3 so labels/helpers/placeholders stay readable (same as lesson editor). */
        'module-editor-surface sn-library-create sn-scrollbar-none flex min-h-0 flex-1 flex-col overflow-y-auto font-[family-name:var(--font-inter),system-ui,sans-serif] text-foreground',
        isChat ? 'bg-[color:var(--s1)]' : 'bg-[color:var(--bg)]',
      )}
    >
      {isCourseWizard || isChooser ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {isChooser ? <div className="px-5 py-8 sm:px-8">{body}</div> : body}
        </div>
      ) : !isChat ? (
        <header
          className={cn(
            'px-5 py-7 sm:px-8 sm:py-9 md:py-10',
            /* Match `/library/create` DNA body gutters so KPI lines up with step 1 circle */
            isDnaFlow && 'md:px-10',
            isDnaFlow
              ? 'border-b-0 bg-[color:var(--bg)]'
              : 'border-b border-[color:var(--line)] bg-[color:var(--bg)]/80 backdrop-blur-sm',
          )}
        >
          {isDnaFlow ? (
          <div className="mx-auto grid w-full max-w-[1320px] gap-10 lg:grid-cols-[minmax(0,1fr)_492px] lg:gap-x-10 xl:gap-x-12 lg:items-stretch">
            <div className="flex min-h-0 min-w-0 flex-col lg:h-full">
              <div className="flex flex-1 flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
                <button
                  type="button"
                  aria-label="Back"
                  onClick={handleHeaderBack}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-full border border-[color:var(--line2)] bg-transparent text-[color:var(--t3)] transition-all duration-200 ease-in-out hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]"
                >
                  <ChevronLeft className="size-5 shrink-0" aria-hidden strokeWidth={2} />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-sn-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--t3)]">Modules</p>
                  <h1 className="mt-2 text-balance text-[clamp(1.75rem,2.5vw+1rem,2.25rem)] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--t1)]">
                    Company Information
                  </h1>
                  <p className="mt-3 max-w-[52ch] text-sn-base leading-relaxed text-[color:var(--t2)]">
                    Turn your saved profile into a focused module—choose who it is for, pick up to three skills, then
                    finalize. Your work saves as a draft until you publish.
                  </p>
                </div>
              </div>
              <div className="mt-8 min-w-0 w-full pl-6 sm:pl-8 lg:mt-auto lg:pt-10">
                <DnaHeaderOngoingKpis tracks={tracks} className="w-full" />
              </div>
            </div>
            <DnaCompanyProfileHint className="w-full min-w-0 lg:h-full lg:max-h-none" />
          </div>
        ) : (
          <div className={cn('mx-auto flex w-full flex-col gap-6 sm:flex-row sm:items-start', WORKSPACE_CONTENT_MAX)}>
            <button
              type="button"
              aria-label="Back"
              onClick={handleHeaderBack}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t2)] transition-colors duration-200 hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]"
            >
              <ChevronLeft className="size-5 shrink-0 opacity-90" aria-hidden strokeWidth={2} />
            </button>
            <div className="min-w-0 flex-1 sm:border-l sm:border-[color:var(--line)] sm:pl-6">
              <span className="mb-3 block text-sn-xs font-medium uppercase tracking-[0.08em] text-[color:var(--blue)]">Create lesson</span>
              <h1 className="text-sn-xl font-bold leading-tight tracking-[-0.04em] text-[color:var(--t1)]">{flowSubtitle}</h1>
              <p className="mt-4 max-w-[min(48rem,100%)] text-sn-base font-normal leading-relaxed text-[color:var(--t2)]">
                {flow === 'wizard'
                  ? 'Answer adaptive questions (or upload a doc first). We fold in whatever Company Information you already have, then draft a module when you are ready.'
                  : 'Bring your own material, paste notes, or start from scratch — then shape how it lands in the library.'}
              </p>
            </div>
          </div>
        )}
        </header>
      ) : null}

      {!isCourseWizard && !isChooser && isChat ? (
        <div className="flex min-h-0 w-full flex-1 flex-col px-0 pb-0 pt-0 sm:px-0">
          {body}
        </div>
      ) : !isCourseWizard && !isChooser ? (
        <div
          className={cn(
            'px-5 pb-10 sm:px-8 sm:pb-12 md:px-10 md:pb-14',
            !isDnaFlow && 'pt-10 sm:pt-12',
            isDnaFlow && 'bg-[color:var(--bg)] pt-4 pb-8 sm:pt-6 sm:pb-10',
          )}
        >
          <div
            className={cn(
              'mx-auto w-full',
              isDnaFlow
                ? 'max-w-[1320px] px-6 py-6 sm:px-8 sm:py-8'
                : cn(
                    'rounded-[14px] border border-[color:var(--line)] bg-[color:var(--s1)] shadow-[0_8px_30px_-12px_rgba(16,24,40,0.12)]',
                    WORKSPACE_CONTENT_MAX,
                    'px-6 py-6 sm:px-8 sm:py-8 md:px-10 md:py-10',
                  ),
            )}
          >
            {body}
          </div>
        </div>
      ) : null}

      {abandonOpen ? (
        <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/40 p-4">
          <div
            role="alertdialog"
            aria-labelledby={`${pageId}-abandon-title`}
            className="w-full max-w-sm rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] p-5 shadow-xl"
          >
            <h3 id={`${pageId}-abandon-title`} className="text-sn-base font-semibold text-[color:var(--t1)]">
              Leave this flow?
            </h3>
            <p className="mt-2 text-sn-sm text-[color:var(--t2)]">
              Coach progress is saved on this device — you can pick it up from <span className="font-medium">Library → New in library</span> or Continue on the coach screen. Leaving now keeps that draft unless you discard it from the coach banner.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="rounded-[7px] border border-[color:var(--line)] bg-transparent px-4 py-2 text-sn-xs font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
                onClick={() => setAbandonOpen(false)}
              >
                Keep editing
              </button>
              <button
                type="button"
                className="rounded-[7px] bg-[color:var(--blue)] px-4 py-2 text-sn-xs font-semibold text-white hover:bg-[color:var(--blue-h)]"
                onClick={() => {
                  setAbandonOpen(false)
                  setDirty(false)
                  exitToLibrary()
                }}
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ToastStack items={toasts} onDismiss={dismissToast} />
    </div>
  )
}
