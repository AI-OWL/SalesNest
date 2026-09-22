'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Loader2,
  MessageSquare,
  Sparkles,
} from 'lucide-react'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import {
  getCoachingContext,
  updateManagerReview,
  type CoachingContext,
} from '@/features/call-capture/sessionsApi'
import {
  normalizeCoachingScore,
  resolveCallCoachingReportView,
} from '@/features/call-capture/callCoachingAnalysis'
import { callDurationLabel } from '@/features/call-capture/sessionUtils'
import { useAuthStore } from '@/store/authStore'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  buildDimensionTrends,
  computeOrgDimensionAverages,
  dimensionScoreColor,
  formatCallDateTime,
  postCallReviewTitle,
  rankHatchModules,
  repInitials,
  resolvePerformanceDimensions,
  type HatchModuleSuggestion,
} from '@/features/call-capture/postCallReviewData'
import {
  PerformanceTab,
  TranscriptTab,
} from '@/features/call-capture/components/postCallReviewTabs'
import {
  REPORT_BODY,
  REPORT_MUTED,
  ReportEmptyState,
  TranscriptRetryButton,
} from '@/features/call-capture/components/callCoachingReportShared'

type ManagerTab = 'performance' | 'transcript'

const MANAGER_TABS = [
  { id: 'performance' as const, label: 'Performance', icon: Sparkles },
  { id: 'transcript' as const, label: 'Transcript', icon: FileText },
]

const PANEL =
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
const META =
  'inline-flex items-center gap-1.5 rounded-md bg-[color:var(--s2)] px-2.5 py-1 text-[12px] text-[color:var(--t2)]'
const SECTION_TITLE = 'text-[13px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]'
const SECTION_DESC = 'mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]'

function SidebarSection({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('px-4 py-4', className)}>
      <h2 className={SECTION_TITLE}>{title}</h2>
      {description ? <p className={SECTION_DESC}>{description}</p> : null}
      <div className={description ? 'mt-4' : 'mt-3'}>{children}</div>
    </div>
  )
}

function ManagerReviewHeader({
  session,
  aiScore,
  managerScoreInput,
  onManagerScoreChange,
  flagged,
  onToggleFlag,
  flagBusy,
}: {
  session: UnifiedSession
  aiScore: number | null
  managerScoreInput: string
  onManagerScoreChange: (value: string) => void
  flagged: boolean
  onToggleFlag: () => void
  flagBusy: boolean
}) {
  const repName = session.sales_rep_name || 'Sales rep'
  const duration = callDurationLabel(session)
  const when = formatCallDateTime(session.started_at || session.ended_at)
  const viewed = Boolean(session.rep_viewed_at)
  const hasOverride = managerScoreInput.trim() !== ''
  const effectiveScore = hasOverride ? Number(managerScoreInput) : aiScore
  const displayScore =
    effectiveScore != null && !Number.isNaN(effectiveScore) ? Math.round(effectiveScore) : null

  return (
    <header className={cn(PANEL, 'overflow-hidden')}>
      <div className="flex flex-col gap-5 p-6 lg:flex-row lg:items-start lg:justify-between lg:p-7">
        <div className="flex min-w-0 items-start gap-4">
          <span
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--s2)] text-[13px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:var(--line2)]"
            aria-hidden
          >
            {repInitials(repName)}
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[color:var(--t2)]">{repName}</p>
            <h1 className="mt-0.5 truncate text-[20px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {postCallReviewTitle(session)}
            </h1>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className={META}>
                <Clock className="size-3.5 shrink-0 opacity-70" aria-hidden />
                {when}
              </span>
              {duration ? <span className={cn(META, 'tabular-nums')}>{duration}</span> : null}
              <span
                className={cn(
                  META,
                  viewed
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-[color:var(--t2)]',
                )}
              >
                {viewed ? (
                  <Eye className="size-3.5 shrink-0 opacity-80" aria-hidden />
                ) : (
                  <EyeOff className="size-3.5 shrink-0 opacity-60" aria-hidden />
                )}
                {viewed ? 'Rep reviewed' : 'Not yet reviewed by rep'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          <button
            type="button"
            disabled={flagBusy}
            onClick={onToggleFlag}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors',
              flagged
                ? 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-100'
                : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
          >
            {flagBusy ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Flag className="size-3.5" aria-hidden />
            )}
            {flagged ? 'Flagged for 1:1' : 'Flag for 1:1'}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-4 border-t border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-6 py-5 sm:flex-row sm:items-center sm:justify-between lg:px-7">
        <div className="flex items-end gap-4">
          {displayScore != null ? (
            <div>
              <p className="text-[12px] text-[color:var(--t2)]">Overall score</p>
              <p
                className="mt-0.5 text-[36px] font-semibold leading-none tabular-nums tracking-[-0.03em]"
                style={{ color: dimensionScoreColor(displayScore) }}
              >
                {displayScore}
              </p>
            </div>
          ) : (
            <p className="text-[13px] text-[color:var(--t2)]">Score pending</p>
          )}
          {aiScore != null && hasOverride ? (
            <p className="pb-1 text-[12px] text-[color:var(--t2)]">
              AI suggested <span className="font-medium tabular-nums text-[color:var(--t1)]">{aiScore}</span>
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="manager-score-override" className="shrink-0 text-[12px] text-[color:var(--t2)]">
            Your score
          </label>
          <input
            id="manager-score-override"
            type="number"
            min={0}
            max={100}
            value={managerScoreInput}
            onChange={(e) => onManagerScoreChange(e.target.value)}
            placeholder={aiScore != null ? String(aiScore) : '0'}
            className="h-9 w-[4.5rem] rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 text-center text-[14px] tabular-nums text-[color:var(--t1)] outline-none focus:border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line2))] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_18%,transparent)]"
          />
        </div>
      </div>
    </header>
  )
}

function CoachingSidebar({
  session,
  notes,
  onNotesChange,
  onSave,
  saving,
  savedFlash,
  modules,
  selectedModuleId,
  onSelectModule,
  onAssign,
  assigning,
  assignFlash,
  teamContext,
}: {
  session: UnifiedSession
  notes: string
  onNotesChange: (v: string) => void
  onSave: () => void
  saving: boolean
  savedFlash: boolean
  modules: HatchModuleSuggestion[]
  selectedModuleId: string | null
  onSelectModule: (id: string | null) => void
  onAssign: () => void
  assigning: boolean
  assignFlash: boolean
  teamContext: CoachingContext | null
}) {
  const repFirst = session.sales_rep_name?.split(' ')[0] || 'rep'

  return (
    <aside className={cn(PANEL, 'lg:sticky lg:top-6 lg:w-[300px] lg:shrink-0 xl:w-[320px]')}>
      <SidebarSection title="Coaching notes">
        <textarea
          className="min-h-[108px] w-full resize-y rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 text-[13px] leading-relaxed text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus:border-[color:color-mix(in_oklab,var(--blue)_40%,var(--line2))]"
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="What to discuss on this call…"
        />
        <div className="mt-3 flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 rounded-lg px-3 text-[12px]"
            disabled={saving}
            onClick={onSave}
          >
            {saving ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
            Save
          </Button>
          {savedFlash ? (
            <span className="inline-flex items-center gap-1 text-[12px] text-emerald-600 dark:text-emerald-400">
              <Check className="size-3.5" aria-hidden />
              Saved
            </span>
          ) : null}
        </div>
      </SidebarSection>

      <SidebarSection title="Assign training" className="mt-6">
        <ul className="space-y-1.5">
          {modules.map((mod, i) => {
            const id = mod.moduleId
            const selected = id != null && selectedModuleId === id
            return (
              <li key={`${mod.title}-${i}`}>
                <button
                  type="button"
                  disabled={!id}
                  onClick={() => onSelectModule(id)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
                    selected ? 'bg-[color:var(--s2)] ring-1 ring-[color:var(--line2)]' : 'hover:bg-[color:var(--s2)]/70',
                    !id && 'cursor-not-allowed opacity-50',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border',
                      selected
                        ? 'border-[color:var(--blue)] bg-[color:var(--blue)]'
                        : 'border-[color:var(--line2)] bg-transparent',
                    )}
                    aria-hidden
                  >
                    {selected ? <span className="size-1.5 rounded-full bg-white" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-[13px] font-medium text-[color:var(--t1)]">{mod.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-[color:var(--t2)]">
                      {mod.reason}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <Button
          type="button"
          size="sm"
          className="mt-3 h-9 w-full rounded-lg text-[12px]"
          disabled={!selectedModuleId || assigning}
          onClick={onAssign}
        >
          {assigning ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <BookOpen className="mr-1.5 size-3.5" />}
          Assign to {repFirst}
        </Button>
        {assignFlash ? (
          <p className="mt-2 text-center text-[12px] text-emerald-600 dark:text-emerald-400">Assigned successfully</p>
        ) : null}
      </SidebarSection>

      <SidebarSection title="Team context" description="Rep vs team average · last 30 days" className="mt-6">
        {teamContext ? (
          <>
            <ul className="space-y-4">
              {teamContext.team_dimensions.map((row) => {
                const repAvg = row.rep_average ?? 0
                const teamAvg = row.team_average ?? 0
                return (
                  <li key={row.key}>
                    <span className="mb-2 block text-[12px] font-medium text-[color:var(--t1)]">{row.label}</span>
                    <div className="grid grid-cols-[3rem_1fr] items-center gap-x-2 gap-y-1.5">
                      <span className="text-[10px] text-[color:var(--t2)]">Rep</span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s1)]">
                        <div
                          className="h-full rounded-full bg-[color:var(--blue)]"
                          style={{ width: `${Math.min(100, repAvg)}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-[color:var(--t2)]">Team</span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s1)]">
                        <div
                          className="h-full rounded-full bg-[color:color-mix(in_oklab,var(--t2)_55%,var(--s2))]"
                          style={{ width: `${Math.min(100, teamAvg)}%` }}
                        />
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <p className="text-[12px] text-[color:var(--t2)]">Loading benchmarks…</p>
        )}
      </SidebarSection>

      {session.rep_feedback?.trim() ? (
        <SidebarSection title="Rep notes" className="mt-6">
          <p className="flex gap-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
            <MessageSquare className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
            {session.rep_feedback}
          </p>
        </SidebarSection>
      ) : null}
    </aside>
  )
}

export type ManagerPostCallReviewProps = {
  session: UnifiedSession
  repRecentSessions?: UnifiedSession[]
  orgSessions?: UnifiedSession[]
  onSessionUpdate?: (session: UnifiedSession) => void
  onRetryTranscript?: () => void
  showTranscriptRetry?: boolean
}

export function ManagerPostCallReview({
  session,
  repRecentSessions = [],
  orgSessions = [],
  onSessionUpdate,
  onRetryTranscript,
  showTranscriptRetry = false,
}: ManagerPostCallReviewProps) {
  const { getToken } = useAuthStore()
  const [tab, setTab] = useState<ManagerTab>('performance')
  const [notes, setNotes] = useState(session.manager_coaching_notes || '')
  const [managerScoreInput, setManagerScoreInput] = useState(
    session.manager_score != null ? String(session.manager_score) : '',
  )
  const [flagged, setFlagged] = useState(Boolean(session.flagged_for_1on1))
  const [saving, setSaving] = useState(false)
  const [flagBusy, setFlagBusy] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [assignFlash, setAssignFlash] = useState(false)
  const [moduleOptions, setModuleOptions] = useState<HatchModuleSuggestion[]>([])
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null)
  const [teamContext, setTeamContext] = useState<CoachingContext | null>(null)

  const view = resolveCallCoachingReportView(session)
  const aiScore = normalizeCoachingScore(view?.rep.overall_score)

  const dimensions = useMemo(
    () => (view ? resolvePerformanceDimensions(session, view) : []),
    [session, view],
  )

  const trends = useMemo(
    () =>
      buildDimensionTrends(
        repRecentSessions.length ? repRecentSessions : [session],
        session.id,
      ),
    [repRecentSessions, session],
  )

  const teamAverages = useMemo(
    () => computeOrgDimensionAverages(orgSessions.length ? orgSessions : repRecentSessions),
    [orgSessions, repRecentSessions],
  )

  useEffect(() => {
    setNotes(session.manager_coaching_notes || '')
    setManagerScoreInput(session.manager_score != null ? String(session.manager_score) : '')
    setFlagged(Boolean(session.flagged_for_1on1))
  }, [session])

  useEffect(() => {
    if (!dimensions.length) return
    void fetchHatchCoursesForLibrary()
      .then((courses) => {
        const modules = courses.flatMap((c) =>
          (c.hatch_module_outline ?? []).map((m) => ({ id: m.id, title: m.title })),
        )
        const ranked = rankHatchModules(dimensions, modules, 4)
        setModuleOptions(ranked)
        setSelectedModuleId(ranked.find((m) => m.moduleId)?.moduleId ?? null)
      })
      .catch(() => {
        setModuleOptions(rankHatchModules(dimensions, [], 4))
      })
  }, [dimensions])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const token = await getToken()
      if (!token || cancelled) return
      try {
        const ctx = await getCoachingContext(session.id, { token })
        if (!cancelled) setTeamContext(ctx)
      } catch {
        if (!cancelled) setTeamContext(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [session.id, getToken])

  const persistReview = useCallback(
    async (patch: Parameters<typeof updateManagerReview>[1]) => {
      const token = await getToken()
      if (!token) return null
      const updated = await updateManagerReview(session.id, patch, { token })
      onSessionUpdate?.(updated)
      return updated
    },
    [getToken, session.id, onSessionUpdate],
  )

  const handleSaveNotes = async () => {
    setSaving(true)
    try {
      const scoreRaw = managerScoreInput.trim()
      await persistReview({
        manager_coaching_notes: notes,
        manager_score: scoreRaw !== '' ? Number(scoreRaw) : undefined,
        clear_manager_score: scoreRaw === '',
      })
      setSavedFlash(true)
      window.setTimeout(() => setSavedFlash(false), 2500)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleFlag = async () => {
    setFlagBusy(true)
    try {
      const next = !flagged
      await persistReview({ flagged_for_1on1: next })
      setFlagged(next)
    } finally {
      setFlagBusy(false)
    }
  }

  const handleAssignModule = async () => {
    if (!selectedModuleId || !session.sales_rep_id) return
    const mod = moduleOptions.find((m) => m.moduleId === selectedModuleId)
    setAssigning(true)
    try {
      const res = await fetch(`/api/modules/${selectedModuleId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rep_ids: [session.sales_rep_id],
          module_title: mod?.title ?? 'Module',
        }),
      })
      if (res.ok) {
        setAssignFlash(true)
        window.setTimeout(() => setAssignFlash(false), 2500)
      }
    } finally {
      setAssigning(false)
    }
  }

  const noTranscript =
    view?.rep.summary === 'No transcript captured.' || view?.meeting.summary === 'No transcript captured.'

  if (!view) {
    return (
      <ReportEmptyState
        message="Review is not ready yet."
        icon={<Sparkles className="size-5 shrink-0 text-[color:var(--t3)]" aria-hidden />}
      />
    )
  }

  const repLabel = session.sales_rep_name?.split(' ')[0] || 'Rep'

  return (
    <div className="space-y-6">
      <ManagerReviewHeader
        session={session}
        aiScore={aiScore}
        managerScoreInput={managerScoreInput}
        onManagerScoreChange={setManagerScoreInput}
        flagged={flagged}
        onToggleFlag={() => void handleToggleFlag()}
        flagBusy={flagBusy}
      />

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <div className={cn(PANEL, 'min-w-0 flex-1 overflow-hidden')}>
          <div className="border-b border-[color:var(--line2)] px-5 pt-1">
            <PageSectionTabBar
              tabs={MANAGER_TABS}
              active={tab}
              onChange={setTab}
              ariaLabel="Call review"
              className="gap-6"
            />
          </div>

          <div className="p-5 lg:p-6">
            {showTranscriptRetry && noTranscript && onRetryTranscript ? (
              <div className="mb-4">
                <TranscriptRetryButton onClick={onRetryTranscript} />
              </div>
            ) : null}

            {tab === 'performance' ? (
              <PerformanceTab session={session} dimensions={dimensions} variant="manager" />
            ) : null}
            {tab === 'transcript' ? (
              <TranscriptTab session={session} repLabel={repLabel} variant="manager" />
            ) : null}
          </div>
        </div>

        <CoachingSidebar
          session={session}
          notes={notes}
          onNotesChange={setNotes}
          onSave={() => void handleSaveNotes()}
          saving={saving}
          savedFlash={savedFlash}
          modules={moduleOptions}
          selectedModuleId={selectedModuleId}
          onSelectModule={setSelectedModuleId}
          onAssign={() => void handleAssignModule()}
          assigning={assigning}
          assignFlash={assignFlash}
          teamContext={teamContext}
        />
      </div>
    </div>
  )
}
