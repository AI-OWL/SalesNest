'use client'

import type { ReactNode } from 'react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AddContentModal, extractSavedWebSources, type AddContentFileSubview, type AddContentTab } from '@/components/company-dna/AddContentModal'
import { AnimatePresence, motion } from 'framer-motion'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUp, Check, ChevronLeft, Loader2, Plus, Star } from 'lucide-react'
import type { TrainingModule, LearningTrack } from '@/types/module'
import { cn } from '@/lib/utils'
import { postLibraryHatchWizardExtractDocument, postLibraryHatchWizardStep, postStartLibraryCourseJob } from '@/lib/api/companyDna'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire } from '@/lib/companyDnaQuery'
import {
  HATCH_MAX_STEPS,
  assistantContentForTranscript,
  buildPendingUi,
  buildUserTurnContent,
  freeTextCoachAnswerReady,
  type HatchPendingUi,
} from '@/lib/library/hatchWizardTurns'
import {
  clearLibraryChatDraft,
  loadLibraryChatDraft,
  saveLibraryChatDraft,
  type LibraryChatDraftV1,
} from '@/lib/library/libraryChatCreateDraft'
import { ProgramOutlineEditModal } from '@/components/library/module-create/ProgramOutlineEditModal'
import { ProgramOutlineOverviewCard } from '@/components/library/module-create/ProgramOutlineOverviewCard'
import { LibraryHatchCourseJobReviewPanel } from '@/components/library/module-create/LibraryHatchCourseJobReviewPanel'
import type { CompanyDnaWire, LibraryCourseJobStatusWire, LibraryHatchWizardMessageWire, LibraryHatchWizardStepResponseWire } from '@/types/companyDna'
import { LIBRARY_PRIMARY_AUDIENCE_CHIPS, type LibraryPrimaryAudienceTag } from '@/lib/library/libraryAudienceLabels'
import { extractCourseTitleForLibraryJob, extractOutcomeFromWizardBrief } from '@/lib/library/wizardBriefParse'
import { CourseBuildChecklist } from '@/components/ui/course-build-checklist'
import { LIBRARY_COURSE_BUILD_STEPS, libCourseProgressFromJob } from '@/lib/library/courseBuildChecklist'
import {
  clearLibraryCourseJob,
  saveLibraryCourseJob,
} from '@/lib/library/libraryCourseGenerationJob'
import { useLibraryCourseJobPoll } from '@/lib/library/useLibraryCourseJobPoll'

type ChatBubble = { id: string; role: 'user' | 'assistant'; content: string }

function mergeDocExcerpt(prev: string, fileName: string, excerpt: string) {
  const head = `\n\n--- Reference: ${fileName} ---\n`
  return `${prev}${head}${excerpt}`.slice(0, 48000)
}

type DnaGapAction = { key: string; text: string; href: string; label: string }

const DNA_APP_PATH = '/company-dna'
const dnaHref = (hash: string) => `${DNA_APP_PATH}${hash}`

/** One row per gap with a deep link into Company Information (hashes handled on that page). */
function buildDnaGapActions(wire: CompanyDnaWire | undefined): DnaGapAction[] {
  const fillGaps = dnaHref('#company-dna-fill-gaps')
  const sources = dnaHref('#company-dna-sources')

  if (!wire) {
    return [
      {
        key: 'no-wire',
        text: 'Company Information has not been loaded yet — open your profile to add data, or attach notes in the bar below.',
        href: fillGaps,
        label: 'Open Company Information',
      },
    ]
  }

  const out: DnaGapAction[] = []
  const seen = new Set<string>()
  const add = (key: string, text: string, href: string, label: string) => {
    if (seen.has(key)) return
    seen.add(key)
    out.push({ key, text, href, label })
  }

  const admin = (wire.admin_gaps ?? []).filter(Boolean).slice(0, 6)
  admin.forEach((g, i) => {
    add(`admin-${i}-${g.slice(0, 24)}`, g, fillGaps, 'Open gap checklist')
  })

  if (!(wire.product_description || '').trim()) {
    add('product', 'Product / offer description is thin or empty.', sources, 'Add sources')
  }
  if (!(wire.icp?.description || '').trim()) {
    add('icp', 'Ideal customer profile could use more detail.', sources, 'Add sources')
  }
  if (!wire.objections?.length) {
    add('objections', 'No objections captured yet — ramp reps benefit from real pushback.', sources, 'Add sources')
  }
  if (!wire.value_propositions?.filter(Boolean).length) {
    add('value', 'Value propositions are missing or sparse.', sources, 'Add sources')
  }
  if (!wire.competitors?.length) {
    add('competitors', 'Competitive set is empty or thin — add battlecards or competitor notes.', sources, 'Add sources')
  }
  if (!(wire.pricing_context || '').trim()) {
    add('pricing', 'Pricing context is thin — add a page or doc if reps negotiate price.', sources, 'Add sources')
  }

  return out.slice(0, 10)
}

function DnaGapShortcutList({
  items,
  onAction,
}: {
  items: DnaGapAction[]
  onAction: (a: DnaGapAction) => void
}) {
  if (items.length === 0) return null
  return (
    <div className="mt-1 w-full max-w-[min(100%,52rem)] space-y-2">
      <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">Improve Company Information</p>
      <ul className="space-y-2">
        {items.map((a) => (
          <li
            key={a.key}
            className="flex flex-col gap-2 rounded-xl bg-[color:var(--s3)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          >
            <span className="min-w-0 text-sn-base leading-snug text-[color:var(--t1)]">{a.text}</span>
            <button
              type="button"
              onClick={() => onAction(a)}
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] px-4 py-2 text-sn-sm font-semibold text-[color:var(--blue)] ring-1 ring-[color:var(--bb)] transition-colors hover:bg-[color:var(--s4)]"
            >
              {a.label}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-center text-sn-xs leading-snug text-[color:var(--t3)]">
        Prefer the full workspace?{' '}
        <Link href="/companydna" className="font-medium text-[color:var(--blue)] underline-offset-2 hover:underline">
          Open Company Information
        </Link>
      </p>
    </div>
  )
}

function pulledDnaSummary(wire: CompanyDnaWire): string[] {
  const lines: string[] = []
  lines.push(`${wire.company_name || 'Your workspace'}`)
  const o = wire.health_scores?.overall
  if (typeof o === 'number') lines.push(`DNA health: ${Math.round(o)}%`)
  if ((wire.product_description || '').trim()) lines.push('Product / offer')
  if ((wire.icp?.description || '').trim()) lines.push('Prospects')
  if (wire.value_propositions?.filter(Boolean).length) lines.push('Value props')
  if (wire.objections?.length) lines.push(`Objections (${wire.objections.length})`)
  if (wire.competitors?.length) lines.push(`Competitors (${wire.competitors.length})`)
  if ((wire.pricing_context || '').trim()) lines.push('Pricing notes')
  return lines.slice(0, 6)
}

const DNA_PIPELINE_LABELS = [
  'Connecting to your company',
  'Loading Company Information',
  'Mapping products, prospects, and proof',
  'Checking what is still missing',
] as const

const stepEase = [0.22, 1, 0.36, 1] as const
const stepMotion = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.24, ease: stepEase },
}

function coachNextStepsCopy(userTurns: number): string {
  const remaining = Math.max(0, HATCH_MAX_STEPS - userTurns)
  if (remaining <= 2) {
    return 'One or two coach signals left. Next screen is Review and generate: you will see the full program outline, edit any line, pick sprint vs standard depth, then create your draft module.'
  }
  if (userTurns >= 6) {
    return 'Next: Review and generate — a dedicated step to check the whole program summary, fix titles or minutes, then generate your module draft.'
  }
  return 'Flow: finish coach signals, then Review and generate (edit outline + playbook size), then your draft opens in the library for further editing.'
}

function VoiceEnablementNote() {
  return (
    <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/60 px-4 py-3">
      <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">After you publish</p>
      <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
        End-of-module voice practice is turned on by default for new Hatch modules (you can disable it per module in
        admin metadata). Owners track drill gaps and heatmaps below. Arena-style modules skip the extra gate so the
        adaptive loop is not doubled up.
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sn-xs text-[color:var(--t3)]">
        <Link href="/hatch/team-progress" className="font-medium text-[color:var(--blue)] underline-offset-2 hover:underline">
          Team overview & heatmap
        </Link>
        <Link href="/hatch/admin/progress" className="font-medium text-[color:var(--blue)] underline-offset-2 hover:underline">
          Admin rep table
        </Link>
        <Link href="/help" className="font-medium text-[color:var(--blue)] underline-offset-2 hover:underline">
          Help
        </Link>
      </p>
    </div>
  )
}

function DnaPipelineRail({ activeIndex }: { activeIndex: number }) {
  return (
    <div className="pl-0">
      <p className="text-sn-xs font-medium uppercase tracking-[0.14em] text-[color:var(--t3)]">Pulling context</p>
      <p className="mt-2 max-w-[min(100%,52rem)] text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Loading your workspace and Company Information so the coach can ask focused questions. Nothing is published yet—your
        module appears in <span className="font-medium text-[color:var(--t1)]">Course library</span> only after you
        finish and save.
      </p>
      <ul className="mt-4 space-y-2.5">
        {DNA_PIPELINE_LABELS.map((label, i) => {
          const done = i < activeIndex
          const current = i === activeIndex
          return (
            <li key={label} className="flex items-start gap-2.5">
              <span
                className={cn(
                  'mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full text-sn-xs',
                  done
                    ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
                    : current
                      ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                      : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
                )}
              >
                {done ? <Check className="size-3" strokeWidth={2.5} aria-hidden /> : current ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
              </span>
              <p className={cn('text-sn-base leading-snug', done ? 'text-[color:var(--t2)]' : current ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)]')}>{label}</p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function renderInlineBold(text: string): ReactNode {
  if (!text.includes('**')) return text
  const parts = text.split(/\*\*/)
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-[color:var(--t1)]">
        {part}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  )
}

function isSectionHeadingLine(t: string): boolean {
  if (t.length > 120 || t.length < 4) return false
  if (!t.endsWith(':')) return false
  if (/https?:\/\//i.test(t)) return false
  return true
}

function AssistantTurn({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-start">
      <div className="w-full max-w-[min(100%,52rem)] pr-2 sm:pr-4">
        <p className="mb-2.5 text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">Coach</p>
        <div className="text-sn-base leading-[1.65] tracking-[-0.01em] text-[color:var(--t1)] [&_strong]:font-semibold [&_strong]:text-[color:var(--t1)]">{children}</div>
      </div>
    </div>
  )
}

/** Structured coach copy: section lines ending in `:`, bullet groups (`•` / `- `), optional `**bold**`. */
function AssistantProse({ text }: { text: string }) {
  const lines = text.split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  let k = 0
  const key = () => {
    k += 1
    return `ap-${k}`
  }

  while (i < lines.length) {
    const t = lines[i].trim()
    if (!t) {
      i += 1
      while (i < lines.length && !lines[i].trim()) i += 1
      blocks.push(<div key={key()} className="h-2 shrink-0" aria-hidden />)
      continue
    }

    if (t.startsWith('•') || t.startsWith('- ')) {
      const items: string[] = []
      while (i < lines.length) {
        const lt = lines[i].trim()
        if (!lt) break
        if (lt.startsWith('•')) items.push(lt.replace(/^•\s*/, ''))
        else if (lt.startsWith('- ')) items.push(lt.slice(2).trim())
        else break
        i += 1
      }
      blocks.push(
        <ul key={key()} className="my-1 list-none space-y-2.5 py-0.5">
          {items.map((item, j) => (
            <li key={j} className="flex gap-3 text-sn-base leading-[1.55] text-[color:var(--t1)]">
              <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
              <span className="min-w-0">{renderInlineBold(item)}</span>
            </li>
          ))}
        </ul>,
      )
      continue
    }

    if (isSectionHeadingLine(t)) {
      blocks.push(
        <p key={key()} className="mb-1 mt-4 text-sn-base font-semibold leading-snug text-[color:var(--t1)] first:mt-0">
          {renderInlineBold(t)}
        </p>,
      )
      i += 1
      continue
    }

    blocks.push(
      <p key={key()} className="text-sn-base leading-[1.65] text-[color:var(--t1)]">
        {renderInlineBold(t)}
      </p>,
    )
    i += 1
  }

  return (
    <AssistantTurn>
      <div className="space-y-1">{blocks}</div>
    </AssistantTurn>
  )
}

function UserTurn({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">You</p>
      <div className="max-w-[min(92%,36rem)] rounded-2xl bg-[color:var(--s3)] px-4 py-2.5 text-sn-base leading-[1.55] tracking-[-0.01em] text-[color:var(--t1)]">
        {children}
      </div>
    </div>
  )
}

function OptionChip({
  selected,
  children,
  onClick,
  disabled,
  className,
}: {
  selected?: boolean
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'rounded-full border-0 px-3.5 py-2 text-left text-sn-base leading-snug transition-[background-color,box-shadow] duration-200 ease-out disabled:cursor-not-allowed disabled:opacity-45',
        selected
          ? 'bg-[color:var(--bt)] text-[color:var(--t1)] shadow-[inset_0_0_0_1px_rgba(79,142,247,0.5)]'
          : 'bg-[color:var(--s3)]/80 text-[color:var(--t1)] hover:bg-[color:var(--s4)]',
        className,
      )}
    >
      {children}
    </button>
  )
}

const COMPOSER_MIN_H = 44
const COMPOSER_MAX_H = 200

/** Full-width column; horizontal padding only (no max-width rail). */
const COACH_GUTTER_X = 'px-4 sm:px-6 lg:px-8'

/** ChatGPT-style height from content; cap with scroll for very long pastes. */
function useAutosizeTextarea(value: string, active: boolean) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const syncHeight = useCallback(() => {
    if (!active) return
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    const sh = el.scrollHeight
    const h = Math.min(Math.max(sh, COMPOSER_MIN_H), COMPOSER_MAX_H)
    el.style.height = `${h}px`
    el.style.overflowY = sh > COMPOSER_MAX_H ? 'auto' : 'hidden'
  }, [active])

  useLayoutEffect(() => {
    syncHeight()
  }, [value, syncHeight])

  useEffect(() => {
    if (!active) return
    const onResize = () => syncHeight()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [active, syncHeight])

  return ref
}

/** Parse "10 min", "45 minutes", "1 hr" in planning notes → module_length + transcript label. */
function inferDurationFromPlanningNote(note: string): { len: 'short' | 'standard' | 'deep'; choiceLabel: string } | null {
  const raw = note.trim()
  if (!raw) return null
  const t = raw.toLowerCase()

  let minutes: number | null = null

  const hrMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/)
  if (hrMatch) {
    minutes = Math.round(parseFloat(hrMatch[1]) * 60)
  }

  if (minutes == null) {
    const minMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?|mins?)\b/)
    if (minMatch) {
      minutes = Math.round(parseFloat(minMatch[1]))
    }
  }

  if (minutes == null) {
    const compact = t.match(/\b(\d{1,3})\s*m\b/)
    if (compact) {
      const v = parseInt(compact[1], 10)
      if (v > 0 && v <= 240) minutes = v
    }
  }

  if (minutes == null || minutes < 1 || minutes > 480) return null

  let len: 'short' | 'standard' | 'deep'
  let bucket: string
  if (minutes <= 28) {
    len = 'short'
    bucket = 'focused sprint'
  } else if (minutes <= 52) {
    len = 'standard'
    bucket = 'playbook'
  } else {
    len = 'deep'
    bucket = 'deep enablement'
  }

  const display = minutes % 60 === 0 && minutes >= 60 ? `${minutes / 60} hr${minutes === 60 ? '' : 's'}` : `${minutes} min`

  return {
    len,
    choiceLabel: `Continue — target ~${display} (${bucket})`,
  }
}

const PLANNING = [
  { id: 'short', label: 'One focused module (~20 min)', len: 'short' as const },
  { id: 'standard', label: 'Standard playbook (~40 min)', len: 'standard' as const },
  { id: 'deep', label: 'Deep enablement (60+ min)', len: 'deep' as const },
  { id: 'flex', label: 'Not sure — recommend as we go', len: 'standard' as const },
] as const

export type ModuleCreateChatExperienceProps = {
  tracks: LearningTrack[]
  resumeIntent?: boolean
  onResumeConsumed?: () => void
  onCancel: () => void
  onCloseWhileBuilding: () => void
  onBuildingPhaseChange: (building: boolean) => void
  onDirty: (dirty: boolean) => void
  pushToast: (text: string, kind: 'success' | 'info' | 'error' | 'building') => void
  onFinished: (module: TrainingModule, action: 'draft' | 'live' | 'edit') => void | Promise<void>
  /** After a Hatch library job finishes — parent can prefetch course and deep-link to library courses tab. */
  onFinishedCourse?: (courseId: string) => void | Promise<void>
}

export function ModuleCreateChatExperience({
  tracks: _tracks,
  resumeIntent = false,
  onResumeConsumed,
  onCancel,
  onCloseWhileBuilding,
  onBuildingPhaseChange,
  onDirty,
  pushToast,
  onFinished,
  onFinishedCourse,
}: ModuleCreateChatExperienceProps) {
  const uid = useId()
  const reviewAnchorRef = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const dnaIntroPostedRef = useRef(false)

  const [bubbles, setBubbles] = useState<ChatBubble[]>([])
  const [dnaRailStep, setDnaRailStep] = useState(0)
  const [surface, setSurface] = useState<'dna' | 'planning' | 'coach' | 'ready' | 'building' | 'review'>('dna')
  const [dnaIntroDone, setDnaIntroDone] = useState(false)
  const [dnaGapActions, setDnaGapActions] = useState<DnaGapAction[]>([])
  const [documentExcerpt, setDocumentExcerpt] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [composer, setComposer] = useState('')
  const [moduleLength, setModuleLength] = useState<'short' | 'standard' | 'deep'>('standard')

  const [hatchMessages, setHatchMessages] = useState<LibraryHatchWizardMessageWire[]>([])
  const [pendingUi, setPendingUi] = useState<HatchPendingUi | null>(null)
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([])
  const [scaleValue, setScaleValue] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [bootstrapLoading, setBootstrapLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [sufficient, setSufficient] = useState(false)
  const [generationBrief, setGenerationBrief] = useState('')
  const [outlineModalOpen, setOutlineModalOpen] = useState(false)
  const [outlineRegenBusy, setOutlineRegenBusy] = useState(false)
  const [libraryCourseJobId, setLibraryCourseJobId] = useState<string | null>(null)
  const [libCourseProgress, setLibCourseProgress] = useState({
    pct: 0,
    label: '' as string | undefined,
    checklistIndex: 0,
  })
  const [courseReviewId, setCourseReviewId] = useState<string | null>(null)
  const [libraryAudienceTag, setLibraryAudienceTag] = useState<LibraryPrimaryAudienceTag>('mixed')
  const [jobFailed, setJobFailed] = useState(false)
  const [resumeBannerVisible, setResumeBannerVisible] = useState(false)
  const resumeAppliedRef = useRef(false)
  const [dnaAddModalOpen, setDnaAddModalOpen] = useState(false)
  const [dnaAddTab, setDnaAddTab] = useState<AddContentTab>('file')
  const [dnaAddFileSubview, setDnaAddFileSubview] = useState<AddContentFileSubview>('upload')

  const dnaQuery = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
    retry: 1,
  })

  const wire = dnaQuery.data
  const userTurns = hatchMessages.filter((m) => m.role === 'user').length

  const openDnaImproveModal = useCallback((a: DnaGapAction) => {
    const h = a.href
    if (h.includes('fill-gaps')) {
      setDnaAddTab('file')
      setDnaAddFileSubview('paste')
    } else if (h.includes('sources')) {
      setDnaAddTab('file')
      setDnaAddFileSubview('upload')
    } else {
      setDnaAddTab('file')
      setDnaAddFileSubview('upload')
    }
    setDnaAddModalOpen(true)
  }, [])

  const onDnaContentUpdated = useCallback(
    (dna?: CompanyDnaWire) => {
      void queryClient.invalidateQueries({ queryKey: companyDnaQueryKeys.workspace })
      void queryClient.invalidateQueries({ queryKey: ['company-dna', 'sidebar'] })
      if (dna) setDnaGapActions(buildDnaGapActions(dna))
      else void queryClient.refetchQueries({ queryKey: companyDnaQueryKeys.workspace })
      pushToast('Company Information updated — your workspace profile and this coach use the latest data.', 'success')
    },
    [pushToast, queryClient],
  )
  const progressPct = sufficient ? 100 : Math.min(94, 8 + (userTurns / HATCH_MAX_STEPS) * 86)

  const applyLoadedDraft = useCallback((d: LibraryChatDraftV1) => {
    dnaIntroPostedRef.current = d.dnaIntroDone
    setSurface(d.surface)
    setDnaIntroDone(d.dnaIntroDone)
    setDnaRailStep(d.dnaRailStep)
    setBubbles(d.bubbles.map((b) => ({ ...b, id: b.id || crypto.randomUUID() })))
    setHatchMessages(d.hatchMessages)
    setDocumentExcerpt(d.documentExcerpt)
    setModuleLength(d.moduleLength)
    setPendingUi(d.pendingUi)
    setSelectedOptionIds(d.selectedOptionIds)
    setScaleValue(d.scaleValue)
    setSufficient(d.sufficient)
    setGenerationBrief(d.generationBrief)
    if (d.surface !== 'dna' && wire) setDnaGapActions(buildDnaGapActions(wire))
    setResumeBannerVisible(false)
  }, [wire])

  useLayoutEffect(() => {
    if (!resumeIntent) return
    if (resumeAppliedRef.current) return
    resumeAppliedRef.current = true
    const d = loadLibraryChatDraft()
    if (d) applyLoadedDraft(d)
    onResumeConsumed?.()
  }, [resumeIntent, applyLoadedDraft, onResumeConsumed])

  useLayoutEffect(() => {
    if (resumeIntent) return
    const d = loadLibraryChatDraft()
    if (!d || d.surface === 'building') return
    const meaningful = d.hatchMessages.length > 0 || d.surface !== 'dna' || d.bubbles.length > 1
    if (meaningful) setResumeBannerVisible(true)
  }, [resumeIntent])

  useEffect(() => {
    if (surface === 'building') return
    if (surface === 'review' && courseReviewId) return
    const t = window.setTimeout(() => {
      const draft: LibraryChatDraftV1 = {
        v: 1,
        savedAt: new Date().toISOString(),
        surface,
        dnaIntroDone,
        dnaRailStep,
        bubbles,
        hatchMessages,
        documentExcerpt,
        moduleLength,
        pendingUi,
        selectedOptionIds,
        scaleValue,
        sufficient,
        generationBrief,
      }
      saveLibraryChatDraft(draft)
    }, 750)
    return () => window.clearTimeout(t)
  }, [
    surface,
    dnaIntroDone,
    dnaRailStep,
    bubbles,
    hatchMessages,
    documentExcerpt,
    moduleLength,
    pendingUi,
    selectedOptionIds,
    scaleValue,
    sufficient,
    generationBrief,
    courseReviewId,
  ])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [bubbles, surface, pendingUi, submitting, bootstrapLoading, dnaRailStep, dnaIntroDone, dnaGapActions.length])

  useEffect(() => {
    onBuildingPhaseChange(surface === 'building')
  }, [surface, onBuildingPhaseChange])

  useEffect(() => {
    const dirty =
      surface !== 'dna' ||
      documentExcerpt.length > 0 ||
      composer.trim().length > 0 ||
      hatchMessages.length > 0
    onDirty(dirty)
  }, [surface, documentExcerpt, composer, hatchMessages.length, onDirty])

  useEffect(() => {
    if (surface !== 'dna' || !dnaIntroDone) return
    setDnaGapActions(buildDnaGapActions(wire))
  }, [wire, surface, dnaIntroDone])

  useEffect(() => {
    if (dnaIntroDone) return
    if (dnaRailStep >= DNA_PIPELINE_LABELS.length) return

    const t = window.setTimeout(
      () => {
        setDnaRailStep((s) => Math.min(s + 1, DNA_PIPELINE_LABELS.length))
      },
      dnaRailStep === 0 ? 200 : dnaQuery.isFetching ? 700 : 520,
    )
    return () => window.clearTimeout(t)
  }, [dnaIntroDone, dnaRailStep, dnaQuery.isFetching])

  useEffect(() => {
    if (dnaIntroDone || dnaIntroPostedRef.current) return
    if (dnaRailStep < DNA_PIPELINE_LABELS.length) return
    if (dnaQuery.isPending) return
    if (!dnaQuery.isError && !wire) return

    const gapActions = buildDnaGapActions(wire)
    setDnaGapActions(gapActions)

    const summaryLines = dnaQuery.isError
      ? ['Company Information did not load. Notes and files below still apply for this session.']
      : pulledDnaSummary(wire!)

    const gapsLead =
      gapActions.length > 0
        ? 'A few DNA fields are light — use a shortcut below if you want to fill them. Optional notes in the bar, then **Continue**.'
        : '**Continue** when you are ready (optional file or notes below).'

    const assistantCopy = [
      '**Company Information** we will use:',
      summaryLines.map((l) => `• ${l}`).join('\n'),
      '',
      gapsLead,
    ].join('\n')

    dnaIntroPostedRef.current = true
    setBubbles((b) => [...b, { id: crypto.randomUUID(), role: 'assistant', content: assistantCopy }])
    setDnaIntroDone(true)
  }, [dnaIntroDone, dnaRailStep, dnaQuery.isPending, dnaQuery.isError, wire])

  const appendBubble = useCallback((role: 'user' | 'assistant', content: string) => {
    setBubbles((b) => [...b, { id: crypto.randomUUID(), role, content }])
  }, [])

  const handleAttach = async (file: File | undefined) => {
    if (!file) return
    setExtracting(true)
    const r = await postLibraryHatchWizardExtractDocument(file)
    setExtracting(false)
    if (r.error || !r.data?.excerpt) {
      pushToast(r.error ?? 'Could not read that file.', 'error')
      return
    }
    setDocumentExcerpt((prev) => mergeDocExcerpt(prev, r.data!.file_name || file.name, r.data!.excerpt))
    appendBubble('user', `Attached file: ${r.data!.file_name || file.name}`)
    pushToast('Document text added to this session.', 'info')
    if (fileRef.current) fileRef.current.value = ''
  }

  const addContextFromComposer = () => {
    const t = composer.trim()
    if (t.length < 12) {
      pushToast('Add at least a sentence so we can attach it as context.', 'info')
      return
    }
    const block = `--- Pasted context ---\n${t}`.slice(0, 12000)
    setDocumentExcerpt((prev) => `${prev ? `${prev}\n\n` : ''}${block}`.slice(0, 48000))
    appendBubble('user', t.length > 200 ? `${t.slice(0, 200)}…` : t)
    setComposer('')
    void queryClient.invalidateQueries({ queryKey: companyDnaQueryKeys.workspace })
    pushToast('Added to this session. Saved Company Information is unchanged.', 'success')
  }

  const goPlanning = () => {
    appendBubble('user', 'Continue — context looks good for now.')
    setSurface('planning')
    setBubbles((b) => [
      ...b,
      {
        id: crypto.randomUUID(),
        role: 'assistant',
        content:
          '**How long should this module run?** Tap a chip, or type a length (e.g. **10 min**) and **Continue** — we match sprint vs playbook vs deep from what you type.',
      },
    ])
  }

  const finalizePlanning = async (len: 'short' | 'standard' | 'deep', choiceLabel: string, note: string) => {
    setComposer('')

    const noteT = note.trim()
    const display =
      noteT && noteT !== choiceLabel.trim() ? `${choiceLabel}\n\n${noteT}` : (choiceLabel || noteT)
    if (display) appendBubble('user', display.slice(0, 4000))

    const planningNote = `--- Session planning ---\n${choiceLabel}\n`
    const mergeBlock = noteT && noteT !== choiceLabel.trim() ? `\n\n--- Planning notes ---\n${noteT}` : ''
    const mergedBase = `${documentExcerpt.trim()}${mergeBlock}`.slice(0, 48000)
    const excerpt = `${planningNote}${mergedBase}`.slice(0, 48000)

    setModuleLength(len)
    setDocumentExcerpt(excerpt)
    setSurface('coach')
    setBootstrapLoading(true)
    const r = await postLibraryHatchWizardStep({
      messages: [],
      document_excerpt: excerpt,
      mode: 'goals',
      module_length: len,
    })
    setBootstrapLoading(false)
    if (r.error || !r.data) {
      pushToast(r.error ?? 'Coach could not start. Try again.', 'error')
      setSurface('planning')
      if (note.trim()) setComposer(note)
      return
    }
    const d = r.data
    if (d.sufficient) {
      setSufficient(true)
      setGenerationBrief(d.generation_brief || '')
      setPendingUi(null)
      setHatchMessages([{ role: 'assistant', content: d.assistant_message || 'Ready from your context.' }])
      setSurface('ready')
      appendBubble('assistant', d.assistant_message || 'Review the outline below, then generate your draft.')
      return
    }
    setSufficient(false)
    const p = buildPendingUi(d)
    appendBubble('assistant', assistantContentForTranscript(d))
    setPendingUi(p)
    setHatchMessages([{ role: 'assistant', content: assistantContentForTranscript(d) }])
  }

  const continuePlanningFromComposer = () => {
    const note = composer.trim()
    if (!note) {
      void finalizePlanning('standard', 'Continue — standard playbook (~40 min)', '')
      return
    }
    const inferred = inferDurationFromPlanningNote(note)
    if (inferred) {
      void finalizePlanning(inferred.len, inferred.choiceLabel, note)
    } else {
      void finalizePlanning('standard', note, note)
    }
  }

  useEffect(() => {
    setSelectedOptionIds([])
    setScaleValue(null)
  }, [hatchMessages.length, pendingUi?.headline, pendingUi?.uiKind])

  useEffect(() => {
    if (!pendingUi) return
    setComposer('')
  }, [pendingUi, hatchMessages.length])

  const focusProgramOutline = useCallback(() => {
    reviewAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.requestAnimationFrame(() => setOutlineModalOpen(true))
  }, [])

  useLayoutEffect(() => {
    if (surface !== 'ready') return
    const id = window.requestAnimationFrame(() => {
      reviewAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => window.cancelAnimationFrame(id)
  }, [surface])

  const toggleOption = (id: string) => {
    if (!pendingUi) return
    if (pendingUi.uiKind === 'single_select' || pendingUi.uiKind === 'subtopics') {
      setSelectedOptionIds((prev) => (prev[0] === id ? [] : [id]))
      return
    }
    if (pendingUi.uiKind === 'multi_select') {
      setSelectedOptionIds((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id)
        if (prev.length >= pendingUi.maxSelections) return prev
        return [...prev, id]
      })
    }
  }

  const canContinueCoach =
    Boolean(pendingUi) &&
    !submitting &&
    (() => {
      if (!pendingUi) return false
      const p = pendingUi
      if (p.uiKind === 'interstitial') return true
      if (p.uiKind === 'scale') return scaleValue != null || composer.trim().length >= 4
      if (p.uiKind === 'free_text') return freeTextCoachAnswerReady(p, composer)
      if (p.uiKind === 'multi_select') {
        if (composer.trim().length >= 4 && selectedOptionIds.length === 0) return true
        const ok =
          selectedOptionIds.length >= p.minSelections && selectedOptionIds.length <= p.maxSelections
        if (composer.trim().length >= 4 && !ok) return true
        return ok
      }
      if (p.uiKind === 'single_select' || p.uiKind === 'subtopics') {
        return selectedOptionIds.length === 1 || composer.trim().length >= 4
      }
      return false
    })()

  const submitCoachTurn = async (draftOverride?: string) => {
    if (!pendingUi) return
    const draft = draftOverride ?? composer.trim()
    const body = buildUserTurnContent(pendingUi, selectedOptionIds, scaleValue, draft)
    if (!body) return
    setSubmitting(true)
    const nextMsgs: LibraryHatchWizardMessageWire[] = [...hatchMessages, { role: 'user', content: body }]
    appendBubble('user', body)
    const r = await postLibraryHatchWizardStep({
      messages: nextMsgs,
      document_excerpt: documentExcerpt,
      mode: 'goals',
      module_length: moduleLength,
    })
    setSubmitting(false)
    if (r.error || !r.data) {
      pushToast(r.error ?? 'Something went wrong.', 'error')
      return
    }
    setComposer('')
    const d = r.data
    if (d.sufficient) {
      setHatchMessages([...nextMsgs, { role: 'assistant', content: d.assistant_message || 'Great — ready to generate.' }])
      setGenerationBrief(d.generation_brief || '')
      setSufficient(true)
      setPendingUi(null)
      setSurface('ready')
      appendBubble('assistant', d.assistant_message || 'Next: review the program outline below, then generate.')
      return
    }
    const p = buildPendingUi(d)
    appendBubble('assistant', assistantContentForTranscript(d))
    setPendingUi(p)
    setHatchMessages([...nextMsgs, { role: 'assistant', content: assistantContentForTranscript(d) }])
  }

  const sendComposerFreeText = () => {
    const t = composer.trim()
    if (t.length < 2) return
    if (surface === 'coach' && pendingUi?.uiKind === 'free_text' && freeTextCoachAnswerReady(pendingUi, t)) {
      void submitCoachTurn(t)
      return
    }
    appendBubble('user', t)
    setComposer('')
  }

  const startBuild = async () => {
    const note = composer.trim()
    const excerptBase = documentExcerpt.trim()
    const excerptWithNote =
      note.length > 0
        ? `${excerptBase}${excerptBase ? '\n\n' : ''}--- Final note before generate ---\n${note}`.slice(0, 48000)
        : documentExcerpt
    setGenerating(true)
    setJobFailed(false)
    try {
      const transcript = hatchMessages.map((m) => `${m.role}: ${m.content}`).join('\n\n')
      const userBlob = hatchMessages
        .filter((m) => m.role === 'user')
        .map((m) => m.content)
        .join('\n---\n')
      const pastedParts = [excerptWithNote.trim(), transcript.slice(0, 12000)].filter(Boolean)
      const fd = new FormData()
      fd.set('pasted_text', pastedParts.join('\n\n').slice(0, 24000))
      const brief = `${generationBrief || userBlob}\n\n--- Session playbook depth: ${moduleLength} ---`.slice(0, 12000)
      fd.set('wizard_brief', brief)
      const courseTitle = extractCourseTitleForLibraryJob(brief)
      if (courseTitle) fd.set('course_title', courseTitle)
      fd.set('extract_goals', JSON.stringify([]))
      const chip = LIBRARY_PRIMARY_AUDIENCE_CHIPS.find((c) => c.tag === libraryAudienceTag)
      fd.set('audience', JSON.stringify(chip ? [chip.audienceForm] : ['Mixed audience']))
      if (libraryAudienceTag !== 'mixed') {
        fd.set('library_audience', libraryAudienceTag)
      }
      fd.set('outcome', extractOutcomeFromWizardBrief(generationBrief))
      fd.set('format', 'mixed')
      setCourseReviewId(null)
      setLibraryCourseJobId(null)
      setLibCourseProgress({ pct: 2, label: 'Starting job…', checklistIndex: 0 })
      const started = await postStartLibraryCourseJob(fd)
      if (started.error || !started.data?.job_id) {
        pushToast(started.error || 'Could not start course generation.', 'error')
        return
      }
      setComposer('')
      setLibraryCourseJobId(started.data.job_id)
      if (started.data.course_id) {
        saveLibraryCourseJob({
          jobId: started.data.job_id,
          courseId: started.data.course_id,
          startedAt: Date.now(),
        })
        window.dispatchEvent(new CustomEvent('library-modules-changed'))
      }
      setSurface('building')
    } finally {
      setGenerating(false)
    }
  }

  const regenerateOutlineFromCoach = useCallback(async () => {
    setOutlineRegenBusy(true)
    try {
      const nextMsgs: LibraryHatchWizardMessageWire[] = [
        ...hatchMessages,
        {
          role: 'user',
          content:
            'Regenerate the generation_brief only. Keep the same training goals and audience unless obviously wrong; return sufficient=true with a full new bullet outline (program title, audience, module count, every module with minutes, three indented lessons under each, outcome, tone).',
        },
      ]
      const r = await postLibraryHatchWizardStep({
        messages: nextMsgs,
        document_excerpt: documentExcerpt,
        mode: 'goals',
        module_length: moduleLength,
      })
      if (r.error || !r.data) {
        pushToast(r.error ?? 'Coach could not refresh the outline.', 'error')
        return
      }
      const d = r.data
      const gb = (d.generation_brief || '').trim()
      if (d.sufficient && gb) {
        setGenerationBrief(gb)
        setHatchMessages([
          ...nextMsgs,
          { role: 'assistant', content: d.assistant_message || 'Updated your program outline.' },
        ])
        appendBubble('assistant', d.assistant_message || 'Updated your program outline.')
        pushToast('Outline refreshed from coach.', 'success')
        return
      }
      pushToast('Coach needs another message — follow the prompt below.', 'info')
      setOutlineModalOpen(false)
      setSurface('coach')
      setSufficient(false)
      setPendingUi(buildPendingUi(d))
      setHatchMessages([...nextMsgs, { role: 'assistant', content: assistantContentForTranscript(d) }])
      appendBubble('assistant', assistantContentForTranscript(d))
    } finally {
      setOutlineRegenBusy(false)
    }
  }, [
    hatchMessages,
    documentExcerpt,
    moduleLength,
    pushToast,
    appendBubble,
  ])

  useLibraryCourseJobPoll(
    libraryCourseJobId,
    surface === 'building' && Boolean(libraryCourseJobId) && !courseReviewId && !jobFailed,
    useCallback((j: LibraryCourseJobStatusWire) => {
      setLibCourseProgress(libCourseProgressFromJob(j))
    }, []),
    useCallback(
      (j) => {
        setLibraryCourseJobId(null)
        clearLibraryCourseJob()
        clearLibraryChatDraft()
        setCourseReviewId(j.course_id ?? '')
        setSurface('review')
        window.dispatchEvent(new CustomEvent('library-modules-changed'))
        const n = j.module_count ?? 0
        pushToast(`Hatch course ready with ${n} draft module${n === 1 ? '' : 's'}.`, 'success')
      },
      [pushToast],
    ),
    useCallback(
      (msg) => {
        setLibraryCourseJobId(null)
        clearLibraryCourseJob()
        setJobFailed(true)
        setSurface('ready')
        pushToast(msg || 'Course generation failed.', 'error')
      },
      [pushToast],
    ),
  )

  const p = pendingUi
  const showCoachCard = surface === 'coach' && p && !sufficient
  const selectKind = p && (p.uiKind === 'single_select' || p.uiKind === 'subtopics' || p.uiKind === 'multi_select')

  const footerDna = surface === 'dna' && dnaIntroDone
  const footerPlanning = surface === 'planning'
  const footerCoachLoading = surface === 'coach' && bootstrapLoading
  const footerCoach = showCoachCard && p.uiKind !== 'interstitial'
  const footerInterstitial = showCoachCard && p.uiKind === 'interstitial'
  const footerReady = surface === 'ready'
  const showStickyFooter =
    footerDna || footerPlanning || footerCoachLoading || footerCoach || footerInterstitial || footerReady
  const composerFieldActive = Boolean(
    showStickyFooter && !footerInterstitial && (footerDna || footerCoach || footerPlanning || footerCoachLoading),
  )
  const composerRef = useAutosizeTextarea(composer, composerFieldActive)

  const coachPlaceholder =
    p?.uiKind === 'free_text'
      ? p.placeholder || 'Message the coach…'
      : p?.uiKind === 'scale'
        ? 'Optional note with your stars…'
        : 'Type a different answer…'

  const footerHint = footerPlanning
    ? 'Notes and uploads are added to this session before the first coach question.'
    : footerCoachLoading
      ? 'Almost ready — your first coach question will appear above in a moment.'
      : footerDna
        ? 'Add notes in the bar if you want, then tap Continue.'
        : footerInterstitial
          ? 'Quick checkpoint — tap Continue when you are ready.'
          : footerReady
            ? 'Use Edit outline for details, pick depth, then Generate (header shortcut scrolls there).'
            : footerCoach && p
              ? p.uiKind === 'free_text'
                ? 'Type your answer below, or tap a suggested reply above.'
                : p.uiKind === 'scale'
                  ? 'Set stars (optional), add a note, then send.'
                  : p.uiKind === 'multi_select'
                    ? 'Select one or more chips, or type your own answer below, then send.'
                    : 'Pick a chip or type a different answer below, then send.'
              : ''

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-transparent">
      <header className={cn('flex w-full shrink-0 items-center gap-3 py-3 sm:py-3.5', COACH_GUTTER_X)}>
        <button
          type="button"
          aria-label="Back to course library"
          title="Leave this flow — unsaved answers may prompt you to confirm"
          onClick={onCancel}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sn-xs font-medium">
            <button
              type="button"
              onClick={onCancel}
              className="text-[color:var(--blue)] underline-offset-2 hover:underline"
            >
              Course library
            </button>
            <span className="text-[color:var(--t3)]" aria-hidden>
              /
            </span>
            <span className="text-[color:var(--t3)]">New lesson</span>
          </nav>
          <h1 className="mt-0.5 truncate text-sn-md font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-sn-lg">
            Hatch
          </h1>
        </div>
        <div className="flex flex-col items-end gap-2 text-right">
          <p className="text-sn-xs font-medium tracking-[0.12em] text-[color:var(--t3)]">
            {surface === 'dna' || surface === 'planning'
              ? 'Setup'
              : surface === 'coach'
                ? bootstrapLoading
                  ? 'Starting'
                  : 'Signals'
                : surface === 'ready'
                  ? 'Ready'
                  : surface === 'building'
                    ? 'Building'
                    : 'Review'}
          </p>
          {surface === 'coach' && !sufficient ? (
            <p className="text-sn-xs font-medium text-[color:var(--t2)]">
              {bootstrapLoading ? 'Preparing questions…' : `Signals ${userTurns + 1} / ${HATCH_MAX_STEPS}`}
            </p>
          ) : surface === 'ready' ? (
            <div className="flex flex-col items-end gap-2">
              <p className="max-w-[14rem] text-sn-xs leading-snug text-[color:var(--t3)] sm:max-w-none sm:text-sn-xs sm:text-[color:var(--t2)]">
                Review audience and depth, then generate your Hatch course.
              </p>
              <button
                type="button"
                onClick={() =>
                  document.getElementById(`${uid}-generate-draft`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                }
                className="rounded-full bg-[color:var(--blue)] px-4 py-2.5 text-sn-sm font-semibold text-white shadow-md transition-opacity hover:opacity-90"
              >
                Generate course
              </button>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="shrink-0 rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2 text-sn-xs font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--line2)] hover:text-[color:var(--t1)]"
        >
          Cancel
        </button>
      </header>

      {resumeBannerVisible ? (
        <div
          className={cn(
            'shrink-0 border-b border-[color:var(--line)] bg-[color:var(--bt)] py-3 text-[color:var(--t1)]',
            COACH_GUTTER_X,
          )}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-[56ch] text-sn-sm leading-snug">
              You have a <span className="font-semibold">saved coach session</span> on this device. Continue where you left
              off, or discard it.
            </p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                className="rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-xs font-semibold text-white hover:opacity-95"
                onClick={() => {
                  const d = loadLibraryChatDraft()
                  if (d) applyLoadedDraft(d)
                }}
              >
                Continue
              </button>
              <button
                type="button"
                className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2 text-sn-xs font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                onClick={() => {
                  clearLibraryChatDraft()
                  setResumeBannerVisible(false)
                }}
              >
                Discard saved session
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
        <div className={cn('min-h-0 w-full flex-1 overflow-y-auto py-5 sm:py-6', COACH_GUTTER_X, 'pb-6')}>
          <div className="flex w-full flex-col gap-6">
          {surface !== 'building' && surface !== 'review' ? (
            <div className="h-0.5 overflow-hidden rounded-full bg-[color:var(--t3)]/20">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          ) : null}

          {surface === 'coach' && !sufficient ? (
            <div className="rounded-xl bg-[color:var(--s3)]/50 px-4 py-3">
              <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">What happens next</p>
              <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">{coachNextStepsCopy(userTurns)}</p>
            </div>
          ) : null}

          {surface === 'ready' ? (
            <div className="rounded-xl bg-[color:var(--bt)]/22 px-4 py-3">
              <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">You are on Review and generate</p>
              <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                Scroll to the outline, tap <span className="font-medium text-[color:var(--t1)]">Edit outline</span> for the
                full editor, pick depth, then generate — or jump straight to the editor with the button.
              </p>
              <button
                type="button"
                onClick={() => focusProgramOutline()}
                className="mt-3 w-full rounded-full bg-[color:var(--blue)] px-4 py-3 text-sn-base font-semibold text-white shadow-md transition-opacity hover:opacity-90 sm:w-auto"
              >
                Review program outline
              </button>
            </div>
          ) : null}

          {!dnaIntroDone ? (
            <div>
              <DnaPipelineRail activeIndex={dnaRailStep} />
            </div>
          ) : null}

          {bubbles.map((m) =>
              m.role === 'user' ? (
                <UserTurn key={m.id}>
                  <p className="whitespace-pre-wrap">{m.content}</p>
                </UserTurn>
              ) : (
                <AssistantProse key={m.id} text={m.content} />
            ),
          )}

          {dnaIntroDone && surface === 'dna' && dnaGapActions.length > 0 ? (
            <DnaGapShortcutList items={dnaGapActions} onAction={openDnaImproveModal} />
          ) : null}

          <AnimatePresence mode="wait" initial={false}>
            {surface === 'planning' ? (
              <motion.div key="planning" className="space-y-3" {...stepMotion}>
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    className="text-sn-sm text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)]"
                    disabled={bootstrapLoading}
                    onClick={() => void finalizePlanning('standard', 'Skip — default depth', composer.trim())}
                  >
                    Skip
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PLANNING.map((opt) => (
                    <OptionChip
                      key={opt.id}
                      disabled={bootstrapLoading}
                      onClick={() => void finalizePlanning(opt.len, opt.label, composer.trim())}
                      className="max-w-full sm:max-w-[calc(50%-0.25rem)]"
                    >
                      {opt.label}
                    </OptionChip>
                  ))}
                </div>
              </motion.div>
            ) : showCoachCard && p ? (
              <motion.div key={`coach-step-${hatchMessages.length}`} className="space-y-4" {...stepMotion}>
                <div className="rounded-2xl bg-[color:var(--s2)]/40 px-4 py-3 sm:px-5 sm:py-4">
                  <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Your move</p>
                  <p className="mt-1.5 text-sn-sm leading-snug text-[color:var(--t2)]">
                    {p.uiKind === 'interstitial'
                      ? 'Checkpoint — open the full outline next. Use the blue button below or Continue in the bar.'
                      : p.uiKind === 'multi_select'
                        ? `Select any answers that apply (up to ${p.maxSelections}${p.minSelections > 1 ? `, at least ${p.minSelections}` : ''}), or type below.`
                        : p.uiKind === 'scale'
                          ? 'Set stars and/or add a short note, then Continue.'
                          : p.uiKind === 'free_text'
                            ? 'Answer in your own words, or tap a quick reply.'
                            : 'Pick the closest option, or type a different answer below.'}
                  </p>
                </div>

                {p.uiKind === 'free_text' && p.suggestedReplies.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {p.suggestedReplies.map((s) => (
                      <OptionChip key={s} onClick={() => void submitCoachTurn(s)} disabled={submitting}>
                        {s}
                      </OptionChip>
                    ))}
                  </div>
                ) : null}
                {p.uiKind === 'free_text' && p.subline ? (
                  <p className="mt-2 text-sn-base leading-relaxed text-[color:var(--t2)]">{p.subline}</p>
                ) : null}
                {p.uiKind === 'interstitial' && p.question ? (
                  <p className="mt-2 text-sn-base leading-relaxed text-[color:var(--t2)]">{p.question}</p>
                ) : null}
                {p.uiKind === 'interstitial' ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void submitCoachTurn()}
                      className="w-full rounded-full bg-[color:var(--blue)] px-5 py-3 text-sn-base font-semibold text-white shadow-md transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                    >
                      Continue to review outline
                    </button>
                    <p className="mt-2 text-center text-sn-xs text-[color:var(--t3)] sm:text-left">
                      Same as Continue in the bar — opens the outline you can edit before generate.
                    </p>
                  </div>
                ) : null}

                {p.uiKind === 'single_select' || p.uiKind === 'subtopics' ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {p.options.map((opt) => {
                      const sel = selectedOptionIds.includes(opt.id)
                      return (
                        <OptionChip key={opt.id} selected={sel} onClick={() => toggleOption(opt.id)} disabled={submitting} className="sm:max-w-[calc(50%-0.25rem)]">
                          <span className="block font-medium">{opt.title}</span>
                          {opt.subtitle ? <span className="mt-0.5 block text-sn-sm font-normal text-[color:var(--t3)]">{opt.subtitle}</span> : null}
                        </OptionChip>
                      )
                    })}
                  </div>
                ) : null}

                {p.uiKind === 'multi_select' ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {p.options.map((opt) => {
                      const sel = selectedOptionIds.includes(opt.id)
                      return (
                        <OptionChip
                          key={opt.id}
                          selected={sel}
                          onClick={() => toggleOption(opt.id)}
                          disabled={submitting}
                          className="text-left sm:max-w-[calc(50%-0.25rem)]"
                        >
                          <span className="flex w-full flex-col items-start gap-0.5">
                            <span className="inline-flex items-center gap-2 font-medium">
                              {sel ? <Check className="size-3.5 shrink-0 text-[color:var(--g)]" aria-hidden /> : null}
                              {opt.title}
                            </span>
                            {opt.subtitle ? (
                              <span className="text-sn-sm font-normal text-[color:var(--t3)]">{opt.subtitle}</span>
                            ) : null}
                          </span>
                        </OptionChip>
                      )
                    })}
                  </div>
                ) : null}

                {p.uiKind === 'scale' ? (
                  <div className="flex flex-wrap justify-center gap-1.5 py-1 sm:justify-start">
                    {Array.from({ length: p.scaleMax }, (_, i) => i + 1).map((n) => {
                      const active = scaleValue != null && n <= scaleValue
                      return (
                        <button key={n} type="button" aria-label={`${n} of ${p.scaleMax}`} onClick={() => setScaleValue(n)} className="p-1.5 transition-transform hover:scale-105">
                          <Star
                            className={cn('size-9 sm:size-10', active ? 'fill-[color:var(--a)] text-[color:var(--a)]' : 'text-[color:var(--t3)]')}
                            strokeWidth={active ? 0 : 1.2}
                            aria-hidden
                          />
                        </button>
                      )
                    })}
                  </div>
                ) : null}
              </motion.div>
            ) : surface === 'ready' ? (
              <motion.div key="ready" ref={reviewAnchorRef} className="space-y-6 scroll-mt-8 pt-4" {...stepMotion}>
                <AssistantTurn>
                  <p className="text-sn-md font-semibold text-[color:var(--t1)]">Review before generate</p>
                  <p className="mt-2 text-sn-base leading-relaxed text-[color:var(--t2)]">
                    Scan the overview, then open <span className="font-medium text-[color:var(--t1)]">Edit outline</span> for
                    the full editor, coach refresh, and raw bullets. When it looks right, pick depth and generate — your draft
                    appears in the <span className="font-medium text-[color:var(--t1)]">library</span> for assign & analytics.
                  </p>
                </AssistantTurn>

                <ProgramOutlineOverviewCard brief={generationBrief} />

                <div className="space-y-8">
                  <section className="space-y-3">
                    <div>
                      <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Primary audience</p>
                      <p className="mt-1 text-sn-xs leading-snug text-[color:var(--t3)]">
                        Shown on the library course card. Pick the closest match.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {LIBRARY_PRIMARY_AUDIENCE_CHIPS.map((c) => (
                        <OptionChip key={c.tag} selected={libraryAudienceTag === c.tag} onClick={() => setLibraryAudienceTag(c.tag)}>
                          {c.label}
                        </OptionChip>
                      ))}
                    </div>
                  </section>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setOutlineModalOpen(true)}
                      className="rounded-full bg-[color:var(--s3)]/90 px-5 py-2.5 text-sn-base font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]"
                    >
                      Edit outline
                    </button>
                    <span className="text-sn-xs text-[color:var(--t3)]">Opens full screen editor · coach refine · raw text</span>
                  </div>

                  <section className="space-y-3">
                    <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Playbook depth</p>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'short' as const, title: 'Sprint', sub: '~20 min' },
                          { id: 'standard' as const, title: 'Standard', sub: '~40 min' },
                          { id: 'deep' as const, title: 'Deep', sub: '60+ min' },
                        ] as const
                      ).map((opt) => (
                        <OptionChip key={opt.id} selected={moduleLength === opt.id} onClick={() => setModuleLength(opt.id)}>
                          <span className="font-medium">{opt.title}</span>
                          <span className="ml-1.5 text-sn-sm text-[color:var(--t3)]">{opt.sub}</span>
                        </OptionChip>
                      ))}
                    </div>
                  </section>
                </div>

                <div className="pt-1">
                  <button
                    id={`${uid}-generate-draft`}
                    type="button"
                    disabled={generating}
                    onClick={() => void startBuild()}
                    className="w-full rounded-full bg-[color:var(--blue)] px-5 py-3.5 text-sn-base font-semibold text-white shadow-md transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                  >
                    {generating ? 'Starting…' : 'Generate course'}
                  </button>
                </div>
              </motion.div>
            ) : surface === 'building' ? (
              <motion.div key="building" className="py-10 text-center" {...stepMotion}>
                <Loader2 className="mx-auto size-9 animate-spin text-[color:var(--blue)]" aria-hidden />
                <p className="mt-4 text-sn-md font-medium text-[color:var(--t1)]">Creating your Hatch course…</p>
                <p className="mt-1 text-sn-base text-[color:var(--t3)]">
                  {libCourseProgress.label ? libCourseProgress.label : 'Designing the outline, then saving draft modules on the server.'}
                </p>
                <div className="mx-auto mt-6 h-0.5 max-w-xs overflow-hidden rounded-full bg-[color:var(--s3)]">
                  <div className="h-full bg-[color:var(--blue)] transition-all" style={{ width: `${libCourseProgress.pct}%` }} />
                </div>
                <p className="mt-2 text-sn-sm tabular-nums text-[color:var(--t3)]">{libCourseProgress.pct}%</p>
                <div className="mx-auto mt-6 max-w-md text-left">
                  <CourseBuildChecklist
                    steps={LIBRARY_COURSE_BUILD_STEPS}
                    activeStepIndex={libCourseProgress.checklistIndex}
                  />
                </div>
                <button
                  type="button"
                  className="mt-6 text-sn-base text-[color:var(--t3)] underline-offset-2 transition-colors hover:text-[color:var(--t2)]"
                  onClick={onCloseWhileBuilding}
                >
                  Close — notify me when done
                </button>
              </motion.div>
            ) : surface === 'review' && courseReviewId ? (
              <motion.div key="review" className="space-y-5 py-6" {...stepMotion}>
                <AssistantTurn>
                  <p className="text-sn-md font-semibold text-[color:var(--t1)]">Training saved</p>
                  <p className="mt-2 text-sn-base leading-relaxed text-[color:var(--t2)]">
                    Your Hatch training is in the workspace. Open the library <span className="font-medium text-[color:var(--t1)]">Training</span> tab to see it with the audience badge, assign reps from the editor, and track progress in{' '}
                    <span className="font-medium text-[color:var(--t1)]">Analytics</span>.
                  </p>
                </AssistantTurn>
                <LibraryHatchCourseJobReviewPanel
                  courseId={courseReviewId}
                  onNavigateAway={() => void onFinishedCourse?.(courseReviewId)}
                />
                <VoiceEnablementNote />
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    className="rounded-full bg-[color:var(--s3)] px-4 py-2.5 text-sn-base text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
                    onClick={() => {
                      setCourseReviewId(null)
                      setSurface('dna')
                      setSufficient(false)
                      setGenerationBrief('')
                      setHatchMessages([])
                      setBubbles([])
                    }}
                  >
                    Start a new coach session
                  </button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div ref={bottomRef} className="h-px shrink-0" aria-hidden />
          </div>
        </div>

        {showStickyFooter ? (
        <footer className="w-full shrink-0 bg-[color:var(--s2)] pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div className={cn('w-full', COACH_GUTTER_X)}>
            <p className="mb-1.5 text-center text-sn-xs leading-snug text-[color:var(--t3)]">
              Coach uses your session context and Company Information. It can make mistakes — verify anything business-critical.
            </p>
            {footerHint ? (
              <p className="mb-2 text-sn-xs leading-snug text-[color:var(--t2)]">{footerHint}</p>
            ) : null}
            <div className="flex w-full items-end gap-2">
            {footerInterstitial ? (
              <span className="w-2 shrink-0" aria-hidden />
            ) : footerPlanning || footerCoachLoading ? (
              <button
                type="button"
                className="mb-0.5 flex size-10 shrink-0 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40"
                aria-label="Attach file"
                disabled={footerCoachLoading || extracting}
                onClick={() => fileRef.current?.click()}
              >
                <Plus className="size-5" aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                className="mb-0.5 flex size-10 shrink-0 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40"
                aria-label="Attach file"
                disabled={extracting}
                onClick={() => fileRef.current?.click()}
              >
                <Plus className="size-5" aria-hidden />
              </button>
            )}

            {footerPlanning || footerCoachLoading ? (
              <div className="relative mb-0.5 flex min-h-[48px] flex-1 items-end rounded-xl bg-[color:var(--s3)] px-3 py-2">
                {footerCoachLoading ? (
                  <span
                    className="pointer-events-none absolute right-3 top-2.5 flex items-center gap-1.5 text-sn-xs font-medium text-[color:var(--t3)]"
                    aria-live="polite"
                  >
                    <Loader2 className="size-3.5 shrink-0 animate-spin text-[color:var(--blue)]" aria-hidden />
                  </span>
                ) : null}
                <textarea
                  ref={composerRef}
                  id={footerPlanning ? `${uid}-planning-composer` : `${uid}-composer`}
                  value={composer}
                  onChange={(e) => {
                    if (footerCoachLoading) return
                    setComposer(e.target.value)
                  }}
                  readOnly={footerCoachLoading}
                  tabIndex={footerCoachLoading ? -1 : 0}
                  onKeyDown={(e) => {
                    if (footerCoachLoading) return
                    if (footerPlanning) {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        if (!bootstrapLoading) void continuePlanningFromComposer()
                      }
                      return
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      if (footerDna) return
                      if (footerCoach && p?.uiKind === 'free_text') void sendComposerFreeText()
                      else if (footerCoach) void submitCoachTurn()
                    }
                  }}
                  rows={1}
                  spellCheck
                  maxLength={8000}
                  placeholder={
                    footerCoachLoading
                      ? 'Connecting to coach…'
                      : 'Optional: goals, audience, links, paste context… (Continue or a chip above)'
                  }
                  aria-busy={footerCoachLoading}
                  className={cn(
                    'box-border w-full min-h-[44px] max-h-[200px] resize-none overflow-hidden bg-transparent px-0.5 py-1.5 text-sn-base leading-[1.5] tracking-[-0.01em] text-[color:var(--t1)] caret-[color:var(--blue)] outline-none placeholder:text-[color:var(--t3)]',
                    footerCoachLoading && 'cursor-wait pr-9 text-[color:var(--t2)]',
                  )}
                />
              </div>
            ) : footerInterstitial ? (
              <button
                type="button"
                disabled={!canContinueCoach || submitting}
                onClick={() => void submitCoachTurn()}
                className="mb-0.5 min-h-[48px] flex-1 rounded-full bg-[color:var(--blue)] py-3 text-sn-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {submitting ? 'Sending…' : 'Continue'}
              </button>
            ) : (
              <div className="relative mb-0.5 flex min-h-[48px] flex-1 items-end rounded-xl bg-[color:var(--s3)] px-3 py-2">
                <textarea
                  ref={composerRef}
                  id={`${uid}-composer`}
                  value={composer}
                  onChange={(e) => setComposer(e.target.value)}
                  onKeyDown={(e) => {
                    if (footerReady) return
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      if (footerDna) return
                      if (footerCoach && p?.uiKind === 'free_text') void sendComposerFreeText()
                      else if (footerCoach) void submitCoachTurn()
                    }
                  }}
                  rows={1}
                  spellCheck
                  maxLength={8000}
                  placeholder={
                    footerDna
                      ? 'Optional: paste talk tracks, SKUs, policy notes…'
                      : footerReady
                        ? 'Optional note for this build (tone, exclusions, must-haves)…'
                        : coachPlaceholder
                  }
                  className="box-border w-full min-h-[44px] max-h-[200px] resize-none overflow-hidden bg-transparent px-0.5 py-1.5 text-sn-base leading-[1.5] tracking-[-0.01em] text-[color:var(--t1)] caret-[color:var(--blue)] outline-none placeholder:text-[color:var(--t3)]"
                />
              </div>
            )}

            {footerDna ? (
              <div className="mb-0.5 flex shrink-0 flex-col items-end gap-1.5">
                <button
                  type="button"
                  disabled={composer.trim().length < 12 || extracting}
                  onClick={addContextFromComposer}
                  className="rounded-full px-3 py-1.5 text-sn-sm font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)] disabled:opacity-30"
                >
                  Add text
                </button>
                <button
                  type="button"
                  onClick={goPlanning}
                  className="mb-0.5 rounded-full bg-[color:var(--blue)] px-4 py-2.5 text-sn-base font-semibold text-white shadow-md transition-opacity hover:opacity-90"
                >
                  Continue
                </button>
              </div>
            ) : footerPlanning ? (
              <button
                type="button"
                disabled={bootstrapLoading}
                onClick={() => void continuePlanningFromComposer()}
                className="mb-0.5 shrink-0 rounded-full bg-[color:var(--blue)] px-5 py-2.5 text-sn-base font-semibold text-white shadow-md transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Continue
              </button>
            ) : footerInterstitial || footerCoachLoading ? null : footerReady ? (
              <button
                type="button"
                disabled={generating}
                onClick={() => void startBuild()}
                className="mb-0.5 shrink-0 rounded-full bg-[color:var(--blue)] px-5 py-2.5 text-sn-base font-semibold text-white shadow-md transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {generating ? 'Starting…' : 'Generate course'}
              </button>
            ) : footerCoach ? (
              <button
                type="button"
                disabled={!canContinueCoach || submitting}
                onClick={() => void submitCoachTurn()}
                className="mb-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-white shadow-md transition-opacity disabled:cursor-not-allowed disabled:opacity-35"
                aria-label="Send"
              >
                {submitting ? <Loader2 className="size-5 animate-spin text-white/80" aria-hidden /> : <ArrowUp className="size-5" aria-hidden />}
              </button>
            ) : null}
            </div>
          </div>
        </footer>
        ) : null}

      </div>

      <AddContentModal
        open={dnaAddModalOpen}
        onClose={() => setDnaAddModalOpen(false)}
        onUpdated={onDnaContentUpdated}
        initialTab={dnaAddTab}
        initialFileSubview={dnaAddFileSubview}
        savedWebSources={extractSavedWebSources(wire?.source_files ?? [])}
      />

      <input ref={fileRef} type="file" className="hidden" onChange={(e) => void handleAttach(e.target.files?.[0])} />

      <ProgramOutlineEditModal
        open={outlineModalOpen}
        onOpenChange={setOutlineModalOpen}
        brief={generationBrief}
        onBriefChange={setGenerationBrief}
        onRegenerateWithCoach={regenerateOutlineFromCoach}
        regenBusy={outlineRegenBusy}
      />
    </div>
  )
}
