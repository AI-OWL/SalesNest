'use client'

import { useCallback, useId, useLayoutEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Sparkles, UploadCloud, Wand2 } from 'lucide-react'
import type { TrainingModule, LearningTrack } from '@/types/module'
import { libraryModuleDetailHref, libraryModuleEditHref } from '@/lib/library/moduleEditorHref'
import {
  DnaCreateFlow,
  UploadCreateFlow,
  WizardCreateFlow,
} from '@/components/library/module-create/ModuleCreateFlows'
import { cn } from '@/lib/utils'

type ToastKind = 'success' | 'info' | 'building' | 'error'

type ModuleCreatePageClientProps = {
  initialTracks: LearningTrack[]
}

type Flow = 'picker' | 'dna' | 'wizard' | 'upload'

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
          className="pointer-events-auto flex max-w-[min(360px,calc(100vw-2rem))] items-start gap-2 rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#222226] px-4 py-3 text-[12px] text-[color:var(--t1)] shadow-lg"
        >
          <span
            className={
              t.kind === 'success'
                ? 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#30D158]'
                : t.kind === 'error'
                  ? 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF453A]'
                  : t.kind === 'building'
                    ? 'mt-1 h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#FF9F0A]'
                    : 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#4F8EF7]'
            }
          />
          <p className="flex-1 leading-snug">{t.text}</p>
          <button
            type="button"
            className="shrink-0 text-[11px] text-[color:var(--t2)] hover:text-[color:var(--t1)]"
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
  const [flow, setFlow] = useState<Flow>('picker')
  const [dnaAudienceFromCohort, setDnaAudienceFromCohort] = useState<'new_hire' | 'experienced' | 'manager' | null>(
    null,
  )
  const [dirty, setDirty] = useState(false)
  const [abandonOpen, setAbandonOpen] = useState(false)
  const [toasts, setToasts] = useState<{ id: string; kind: ToastKind; text: string }[]>([])
  const [building, setBuilding] = useState(false)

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
      setDnaAudienceFromCohort(mapped)
      setFlow('dna')
      setDirty(false)
      router.replace('/library/create', { scroll: false })
      return
    }
    const method = searchParams.get('method')
    if (method === 'dna' || method === 'wizard' || method === 'upload') {
      setFlow(method)
      setDirty(false)
      router.replace('/library/create', { scroll: false })
    }
  }, [dnaAudienceFromCohort, router, searchParams])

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
        router.push(libraryModuleEditHref(newModule.id))
        router.refresh()
        return
      }
      if (opts?.navigateTo === 'detail') {
        router.push(libraryModuleDetailHref(newModule.id))
        router.refresh()
        return
      }
      router.push('/library')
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
  const isPicker = flow === 'picker'

  const methodCardClass = cn(
    'group flex h-full min-h-[220px] w-full min-w-0 flex-col items-start gap-3 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#222226] p-5 text-left shadow-sm transition-all duration-200 md:min-h-[240px] md:gap-4 md:p-6',
    'hover:border-[rgba(79,142,247,0.22)] hover:bg-[rgba(79,142,247,0.06)] hover:shadow-[0_12px_40px_-16px_rgba(0,0,0,0.45)]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F8EF7]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1C1C1F] active:scale-[0.99]',
  )

  const picker = (
    <div className="space-y-0">
      <header className="mb-8 md:mb-10">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">New module</p>
        <h2
          id={`${pageId}-title`}
          className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--t1)] md:text-[22px]"
        >
          How do you want to create it?
        </h2>
        <p className="mt-3 max-w-[42ch] text-[14px] leading-relaxed text-[color:var(--t1)]/[0.58]">
          Pick one path below. You can always go back to the library from the header — nothing is saved until you finish a
          flow.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5 lg:gap-6" aria-label="Module creation methods">
        <button
          type="button"
          className={methodCardClass}
          onClick={() => {
            setFlow('dna')
            setDirty(false)
          }}
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2A2A2F] text-[#4F8EF7] ring-1 ring-[rgba(255,255,255,0.06)] transition-colors group-hover:bg-[rgba(79,142,247,0.12)] group-hover:ring-[rgba(79,142,247,0.15)] md:h-12 md:w-12">
            <Sparkles className="size-[22px] opacity-90" aria-hidden strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="mt-3 block text-[14px] font-semibold tracking-tight text-[color:var(--t1)] md:text-[15px]">
              From company DNA
            </span>
            <span className="mt-2 block text-[13px] leading-relaxed text-[color:var(--t2)]">
              Uses your company profile — pick audience and skills so lessons match how your team actually sells.
            </span>
          </span>
          <span className="mt-auto flex w-full items-center justify-end pt-3">
            <ChevronRight
              className="size-5 text-[color:var(--t3)] opacity-40 transition-opacity duration-200 group-hover:opacity-80"
              aria-hidden
              strokeWidth={1.75}
            />
          </span>
        </button>
        <button
          type="button"
          className={methodCardClass}
          onClick={() => {
            setFlow('wizard')
            setDirty(false)
          }}
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2A2A2F] text-[#4F8EF7] ring-1 ring-[rgba(255,255,255,0.06)] transition-colors group-hover:bg-[rgba(79,142,247,0.12)] group-hover:ring-[rgba(79,142,247,0.15)] md:h-12 md:w-12">
            <Wand2 className="size-[22px] opacity-90" aria-hidden strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="mt-3 block text-[14px] font-semibold tracking-tight text-[color:var(--t1)] md:text-[15px]">AI wizard</span>
            <span className="mt-2 block text-[13px] leading-relaxed text-[color:var(--t2)]">
              Answer a few guided questions — best when you want a tailored module without uploading files first.
            </span>
          </span>
          <span className="mt-auto flex w-full items-center justify-end pt-3">
            <ChevronRight
              className="size-5 text-[color:var(--t3)] opacity-40 transition-opacity duration-200 group-hover:opacity-80"
              aria-hidden
              strokeWidth={1.75}
            />
          </span>
        </button>
        <button
          type="button"
          className={methodCardClass}
          onClick={() => {
            setFlow('upload')
            setDirty(false)
          }}
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2A2A2F] text-[#4F8EF7] ring-1 ring-[rgba(255,255,255,0.06)] transition-colors group-hover:bg-[rgba(79,142,247,0.12)] group-hover:ring-[rgba(79,142,247,0.15)] md:h-12 md:w-12">
            <UploadCloud className="size-[22px] opacity-90" aria-hidden strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="mt-3 block text-[14px] font-semibold tracking-tight text-[color:var(--t1)] md:text-[15px]">
              Upload or build manually
            </span>
            <span className="mt-2 block text-[13px] leading-relaxed text-[color:var(--t2)]">
              Bring a file or paste content — or start blank and shape lessons yourself with AI suggestions along the way.
            </span>
          </span>
          <span className="mt-auto flex w-full items-center justify-end pt-3">
            <ChevronRight
              className="size-5 text-[color:var(--t3)] opacity-40 transition-opacity duration-200 group-hover:opacity-80"
              aria-hidden
              strokeWidth={1.75}
            />
          </span>
        </button>
      </div>
    </div>
  )

  const body =
    flow === 'picker' ? (
      picker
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
      />
    )

  const handleHeaderBack = () => {
    if (flow === 'picker') {
      exitToLibrary()
      return
    }
    if (building) closeWhileBuilding()
    else tryClose()
  }

  const flowSubtitle =
    flow === 'picker'
      ? 'Choose a method'
      : flow === 'dna'
        ? 'Company DNA'
        : flow === 'wizard'
          ? 'AI wizard'
          : 'Upload or manual'

  return (
    <div className="sn-library-create flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <header className="shrink-0 border-b border-[color:var(--line)] bg-[color:var(--bg)]/80 px-5 py-5 backdrop-blur-sm sm:px-8 sm:py-6">
        <div className="mx-auto flex max-w-[640px] items-center gap-4">
          <button
            type="button"
            onClick={handleHeaderBack}
            className="flex h-10 shrink-0 items-center gap-2 rounded-[10px] border border-[rgba(255,255,255,0.10)] bg-[#222226] px-3.5 pl-3 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:border-[rgba(255,255,255,0.14)] hover:bg-[#2A2A2F] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F8EF7]/30"
          >
            <ChevronLeft className="size-4 shrink-0 opacity-80" aria-hidden strokeWidth={2} />
            Library
          </button>
          <div className="min-w-0 flex-1 border-l border-[color:var(--line)] pl-4 sm:pl-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">Create module</p>
            <p className="mt-1 truncate text-[15px] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[16px]">{flowSubtitle}</p>
          </div>
        </div>
      </header>

      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto px-5 py-10 sm:px-8 sm:py-12 md:py-14">
        <div
          className={cn(
            'mx-auto w-full rounded-[14px] border border-[rgba(255,255,255,0.09)] bg-[#1C1C1F] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.55)]',
            isPicker ? 'max-w-[min(70rem,100%)] px-7 py-8 sm:px-9 sm:py-10 md:px-10 md:py-11' : 'max-w-[640px] px-6 py-6 sm:px-8 sm:py-8',
          )}
        >
          {body}
        </div>
      </div>

      {abandonOpen ? (
        <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/60 p-4">
          <div
            role="alertdialog"
            aria-labelledby={`${pageId}-abandon-title`}
            className="w-full max-w-sm rounded-xl border border-[rgba(255,255,255,0.11)] bg-[#1C1C1F] p-5 shadow-xl"
          >
            <h3 id={`${pageId}-abandon-title`} className="text-[15px] font-semibold text-[color:var(--t1)]">
              Leave without saving?
            </h3>
            <p className="mt-2 text-[13px] text-[color:var(--t2)]">Your progress will be lost.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-[7px] border border-[rgba(255,255,255,0.10)] bg-transparent px-4 py-2 text-[12px] font-medium text-[color:var(--t2)] hover:bg-[#222226]"
                onClick={() => setAbandonOpen(false)}
              >
                Keep editing
              </button>
              <button
                type="button"
                className="rounded-[7px] bg-[#4F8EF7] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#3D7DE0]"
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
