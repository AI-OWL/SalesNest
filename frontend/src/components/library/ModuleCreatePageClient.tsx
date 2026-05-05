'use client'

import { useCallback, useId, useLayoutEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Sparkles, UploadCloud, Wand2 } from 'lucide-react'
import type { TrainingModule, LearningTrack } from '@/types/module'
import { libraryModuleDetailHref, libraryModuleEditHref } from '@/lib/library/moduleEditorHref'
import { DnaCompanyProfileHint } from '@/components/library/DnaCompanyProfileHint'
import { DnaHeaderOngoingKpis } from '@/components/library/DnaHeaderOngoingKpis'
import {
  DnaCreateFlow,
  UploadCreateFlow,
  WizardCreateFlow,
} from '@/components/library/module-create/ModuleCreateFlows'
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'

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
    'group flex h-full min-h-[220px] w-full min-w-0 flex-col items-start gap-3 rounded-xl border border-[#32343A] bg-[#232326] p-5 text-left transition-all duration-200 ease-in-out sm:min-h-[240px] sm:p-6 md:min-h-[248px] md:gap-4',
    'hover:border-[#5B93FF]/50 hover:bg-[color-mix(in_oklab,#5B93FF_12%,#232326)]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3772FF]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[#18181B] active:scale-[0.99]',
  )

  const picker = (
    <div className="space-y-0">
      <div className="mb-8 md:mb-10">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9CA3AF]">New module</p>
        <DialogTitle asChild>
          <h2
            id={`${pageId}-title`}
            className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.02em] text-white md:text-[22px]"
          >
            How do you want to create it?
          </h2>
        </DialogTitle>
        <DialogDescription asChild>
          <p className="mt-3 max-w-[48ch] text-[14px] leading-relaxed text-[#9CA3AF]">
            Pick one path below. Close this dialog anytime to return—nothing is saved until you finish a flow.
          </p>
        </DialogDescription>
      </div>

      <div
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6"
        aria-label="Module creation methods"
      >
        <button
          type="button"
          className={methodCardClass}
          onClick={() => {
            setFlow('dna')
            setDirty(false)
          }}
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-transparent bg-[#1C1D21] text-[#3772FF] transition-colors duration-200 ease-in-out group-hover:border-[#5B93FF]/35 group-hover:bg-[color-mix(in_oklab,#5B93FF_18%,#1C1D21)] md:h-12 md:w-12">
            <Sparkles className="size-[22px] opacity-90" aria-hidden strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="mt-3 block text-[14px] font-semibold tracking-tight text-white md:text-[15px]">
              From company DNA
            </span>
            <span className="mt-2 block text-[13px] leading-relaxed text-[#C4CBD4]">
              Uses your company profile — pick audience and skills so lessons match how your team actually sells.
            </span>
          </span>
          <span className="mt-auto flex w-full items-center justify-end pt-3">
            <ChevronRight
              className="size-5 text-[#8E97A3] opacity-70 transition-opacity duration-200 group-hover:opacity-100"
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
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-transparent bg-[#1C1D21] text-[#3772FF] transition-colors duration-200 ease-in-out group-hover:border-[#5B93FF]/35 group-hover:bg-[color-mix(in_oklab,#5B93FF_18%,#1C1D21)] md:h-12 md:w-12">
            <Wand2 className="size-[22px] opacity-90" aria-hidden strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="mt-3 block text-[14px] font-semibold tracking-tight text-white md:text-[15px]">Hatch</span>
            <span className="mt-2 block text-[13px] leading-relaxed text-[#C4CBD4]">
              Answer a few guided questions — best when you want a tailored module without uploading files first.
            </span>
          </span>
          <span className="mt-auto flex w-full items-center justify-end pt-3">
            <ChevronRight
              className="size-5 text-[#8E97A3] opacity-70 transition-opacity duration-200 group-hover:opacity-100"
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
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-transparent bg-[#1C1D21] text-[#3772FF] transition-colors duration-200 ease-in-out group-hover:border-[#5B93FF]/35 group-hover:bg-[color-mix(in_oklab,#5B93FF_18%,#1C1D21)] md:h-12 md:w-12">
            <UploadCloud className="size-[22px] opacity-90" aria-hidden strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="mt-3 block text-[14px] font-semibold tracking-tight text-white md:text-[15px]">
              Upload or build manually
            </span>
            <span className="mt-2 block text-[13px] leading-relaxed text-[#C4CBD4]">
              Bring a file or paste content — or start blank and shape lessons yourself with AI suggestions along the way.
            </span>
          </span>
          <span className="mt-auto flex w-full items-center justify-end pt-3">
            <ChevronRight
              className="size-5 text-[#8E97A3] opacity-70 transition-opacity duration-200 group-hover:opacity-100"
              aria-hidden
              strokeWidth={1.75}
            />
          </span>
        </button>
      </div>
    </div>
  )

  const body =
    flow === 'picker' ? null : flow === 'dna' ? (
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
          ? 'Hatch'
          : 'Upload or manual'

  const isDnaFlow = flow === 'dna'

  return (
    <div
      className={cn(
        'sn-library-create sn-scrollbar-none flex min-h-0 flex-1 flex-col overflow-y-auto font-[family-name:var(--font-inter),system-ui,sans-serif] text-foreground',
        isPicker ? 'bg-[color:var(--bg)]' : isDnaFlow ? 'bg-[#141417]' : 'bg-[color:var(--bg)]',
      )}
    >
      {!isPicker ? (
        <header
          className={cn(
            'px-5 py-7 sm:px-8 sm:py-9 md:py-10',
            /* Match `/library/create` DNA body gutters so KPI lines up with step 1 circle */
            isDnaFlow && 'md:px-10',
            isDnaFlow
              ? 'border-b-0 bg-[#141417]'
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
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-full border border-[#32343A] bg-transparent text-[#9CA3AF] transition-all duration-200 ease-in-out hover:border-[#3F4450] hover:bg-[#2A2B2F] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3772FF]/35"
                >
                  <ChevronLeft className="size-5 shrink-0" aria-hidden strokeWidth={2} />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9CA3AF]">Modules</p>
                  <h1 className="mt-2 text-balance text-[clamp(1.75rem,2.5vw+1rem,2.25rem)] font-semibold leading-tight tracking-[-0.02em] text-white">
                    Company DNA
                  </h1>
                  <p className="mt-3 max-w-[52ch] text-[15px] leading-relaxed text-[#B0B7C0]">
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
          <div className={cn('mx-auto flex w-full items-center gap-4', WORKSPACE_CONTENT_MAX)}>
            <button
              type="button"
              aria-label="Back"
              onClick={handleHeaderBack}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.10)] bg-[#222226] text-[color:var(--t2)] transition-colors duration-200 hover:border-[rgba(255,255,255,0.14)] hover:bg-[#2A2A2F] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F8EF7]/30"
            >
              <ChevronLeft className="size-5 shrink-0 opacity-90" aria-hidden strokeWidth={2} />
            </button>
            <div className="min-w-0 flex-1 border-l border-[color:var(--line)] pl-4 sm:pl-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--blue)]">Create module</p>
              <p className="mt-1 truncate text-[15px] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[16px]">{flowSubtitle}</p>
            </div>
          </div>
        )}
        </header>
      ) : (
        <div className="min-h-0 flex-1 bg-[color:var(--bg)]" aria-hidden />
      )}

      {!isPicker ? (
        <div
          className={cn(
            'px-5 pb-10 sm:px-8 sm:pb-12 md:px-10 md:pb-14',
            !isDnaFlow && 'pt-10 sm:pt-12',
            isDnaFlow && 'bg-[#141417] pt-4 pb-8 sm:pt-6 sm:pb-10',
          )}
        >
          <div
            className={cn(
              'mx-auto w-full',
              isDnaFlow
                ? 'max-w-[1320px] px-6 py-6 sm:px-8 sm:py-8'
                : cn(
                    'rounded-[14px] border border-[rgba(255,255,255,0.09)] bg-[#1C1C1F] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.45)]',
                    WORKSPACE_CONTENT_MAX,
                    'px-6 py-6 sm:px-8 sm:py-8 md:px-10 md:py-10',
                  ),
            )}
          >
            {body}
          </div>
        </div>
      ) : null}

      {!isPicker ? (
        <DashboardAppFooter className="shrink-0" tone={isDnaFlow ? 'dnaInk' : 'default'} />
      ) : null}

      <Dialog open={isPicker} onOpenChange={(open) => !open && exitToLibrary()}>
        <DialogContent
          overlayClassName="bg-[rgba(0,0,0,0.82)] backdrop-blur-none supports-backdrop-filter:backdrop-blur-none"
          className={cn(
            /* Override shadcn default `sm:max-w-sm` (384px), which was crushing the three-column picker */
            'max-h-[min(92vh,calc(100%-2rem))] w-full min-w-0 gap-0 overflow-y-auto rounded-2xl border border-[#2D333B] bg-[#18181B] p-6 text-white shadow-2xl ring-0 outline-none focus-visible:ring-0 max-w-[calc(100vw-2rem)] sm:max-w-[min(1280px,calc(100vw-2rem))] lg:max-w-[min(1400px,calc(100vw-3rem))] sm:p-9 lg:p-10',
            '[&>button]:right-4 [&>button]:top-4 [&>button]:rounded-full [&>button]:border [&>button]:border-[#2D333B] [&>button]:bg-[#18181B] [&>button]:text-[#9CA3AF] [&>button]:hover:bg-[#1C1C1F] [&>button]:hover:text-white',
          )}
        >
          {picker}
        </DialogContent>
      </Dialog>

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
