'use client'

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  BadgeDollarSign,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  Fuel,
  Gauge,
  Lock,
  Menu,
  MessageCircleQuestion,
  MessageSquare,
  Mic,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  RotateCcw,
  Unlock,
  X,
} from 'lucide-react'
import type { HighlightCard, PlayerCourse } from '@/lib/course-schema'
import type { CourseBlueprint } from '@/types/course-blueprint'
import { isAccord2026Blueprint } from '@/fixtures/accord-2026.blueprint'
import { ACCORD_2026_PHOTOS } from '@/lib/course/accordStudio'
import type { PlayerProgress } from '@/lib/course-schema'
import { emptyProgress, parseStoredScore, readLocalProgress, scoreKey, stepKey, writeLocalProgress } from '@/lib/course/lmsProgress'
import { PLAYER_THEME_STYLE } from '@/components/course-player/playerTheme'
import { CourseLab } from '@/components/course-player/labs/LabRegistry'
import { Color360Viewer } from '@/components/course-player/Color360Viewer'
import { ModelStudioPanel } from '@/components/course-player/ModelStudioPanel'
import { ObjectionDeck } from '@/components/course-player/ObjectionDeck'
import { KnowledgeCheckPanel, knowledgeCheckPassed } from '@/components/course-player/KnowledgeCheckPanel'
import { ModuleRoleplayPanel } from '@/components/course-player/ModuleRoleplayPanel'
import { LessonTutorPanel, TUTOR_DEFAULT_WIDTH, TUTOR_MAX_WIDTH, TUTOR_MIN_WIDTH } from '@/components/course-player/LessonTutorPanel'
import { VehicleViewerDialog } from '@/components/course-player/VehicleViewerDialog'
import { VerifyBadge } from '@/components/course-player/VerifyBadge'
import { resolveModelStudio } from '@/lib/course/modelStudio'
import { trimKey } from '@/lib/course/vehicleStudio'
import { selectedTrim, TrimLessonCard, TrimPicker } from '@/components/course-player/TrimPicker'
import { startCapstoneVoiceSession } from '@/features/hatch-learning/api'
import { authFetch } from '@/lib/api/authFetch'
import { cn } from '@/lib/utils'

const LAST_STEP = 4

function moduleComplete(progress: PlayerProgress, moduleIndex: number) {
  return [0, 1, 2, 3, 4].every((step) => progress.completedSteps.includes(stepKey(moduleIndex, step)))
}

function moduleUnlocked(progress: PlayerProgress, moduleIndex: number) {
  if (progress.unlockedAllDemo || moduleIndex === 1) return true
  return moduleComplete(progress, moduleIndex - 1)
}

function stepUnlocked(progress: PlayerProgress, moduleIndex: number, stepIndex: number) {
  if (!moduleUnlocked(progress, moduleIndex)) return false
  if (progress.unlockedAllDemo || stepIndex === 0) return true
  return progress.completedSteps.includes(stepKey(moduleIndex, stepIndex - 1))
}

const RAIL_COLLAPSE_KEY = 'sn.lms.railCollapsed'
const TUTOR_COLLAPSE_KEY = 'sn.lms.tutorCollapsed'
const TUTOR_WIDTH_KEY = 'sn.lms.tutorWidth'

const SPEC_ICON = {
  price: BadgeDollarSign,
  mpg: Gauge,
  power: Fuel,
  screen: Monitor,
} as const

const SPEC_TONE = {
  price: 'text-[color:var(--blue)]',
  mpg: 'text-[color:var(--g)]',
  power: 'text-[color:var(--a)]',
  screen: 'text-[color:var(--pu)]',
} as const

function SpecStrip({ specs }: { specs: PlayerCourse['specs'] }) {
  if (!specs.length) return null
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {specs.map((spec) => {
        const Icon = SPEC_ICON[spec.kind]
        return (
          <div key={spec.label} className="rounded-[12px] bg-[color:var(--s3)] px-3 py-2.5">
            <div className={cn('flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide', SPEC_TONE[spec.kind])}>
              <Icon className="size-3.5" />
              {spec.label}
            </div>
            <p className="mt-1 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">{spec.value}</p>
          </div>
        )
      })}
    </div>
  )
}

function HighlightCardView({ card }: { card: HighlightCard }) {
  return (
    <li className="rounded-[14px] bg-[color:var(--s3)] px-4 py-3.5 transition-colors duration-150">
      <div className="flex flex-wrap items-center gap-1.5">
        <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{card.title}</p>
        {card.appliesTo ? (
          <span className="rounded-md bg-[color:var(--s1)] px-1.5 py-0.5 text-[11px] font-semibold text-[color:var(--t2)]">
            {card.appliesTo}
          </span>
        ) : null}
      </div>
      {card.then || card.now ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {card.then ? (
            <p className="rounded-md bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)]">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Last year</span>
              <span className="mt-1 block leading-snug">{card.then}</span>
            </p>
          ) : null}
          {card.now ? (
            <p className="rounded-md bg-[color:var(--bt)] px-3 py-2 text-sn-sm text-[color:var(--t1)]">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">This year</span>
              <span className="mt-1 block leading-snug">{card.now}</span>
            </p>
          ) : null}
        </div>
      ) : card.body && card.body !== card.title ? (
        <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">{card.body}</p>
      ) : null}
      {card.body && (card.then || card.now) ? (
        <p className="mt-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">{card.body}</p>
      ) : null}
      <VerifyBadge show={Boolean(card.unverified)} />
    </li>
  )
}

export function CoursePlayerShell({
  course,
  blueprint,
  backHref,
  catalogHref: _catalogHref,
  initialLessonId,
  embed = false,
}: {
  course: PlayerCourse
  blueprint: CourseBlueprint
  backHref: string
  catalogHref?: string
  initialLessonId?: string | null
  embed?: boolean
}) {
  const startModule = Math.max(
    1,
    course.modules.find((mod) => initialLessonId && mod.sourceLessonIds.includes(initialLessonId))?.index || 1,
  )
  const [moduleIndex, setModuleIndex] = useState(startModule)
  const [stepIndex, setStepIndex] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [tutorCollapsed, setTutorCollapsed] = useState(false)
  const [tutorOpenMobile, setTutorOpenMobile] = useState(false)
  const [tutorWidth, setTutorWidth] = useState(TUTOR_DEFAULT_WIDTH)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [openMods, setOpenMods] = useState<Record<number, boolean>>({ [startModule]: true })
  const [progress, setProgress] = useState<PlayerProgress>(emptyProgress)
  const [saveState, setSaveState] = useState<'Saved' | 'Syncing…'>('Saved')
  const [hydrated, setHydrated] = useState(false)
  const [certView, setCertView] = useState<'final' | 'roleplay' | null>(null)
  const [roleplayError, setRoleplayError] = useState<string | null>(null)
  const [startingRoleplay, setStartingRoleplay] = useState(false)
  const router = useRouter()

  const current = course.modules[moduleIndex - 1]
  const step = current.steps[stepIndex]
  const totalSteps = course.modules.length * 5
  const lastModuleIndex = course.modules.length
  const completedCount = progress.completedSteps.length
  const pct = Math.round((completedCount / totalSteps) * 100)
  const quizId = `${current.id}-quiz`
  const questionBank = useMemo(() => step.questionBank || step.questions || [], [step.questionBank, step.questions])
  const selectedTrimId =
    progress.selectedTrimId || (blueprint.trims?.[0] ? trimKey(blueprint.trims[0], 0) : null)
  const activeTrim = selectedTrim(blueprint.trims || [], selectedTrimId)
  const capstoneUnlocked = progress.unlockedAllDemo || moduleComplete(progress, lastModuleIndex)
  const finalQuizId = 'capstone-final'
  const finalQuestions = useMemo(() => course.capstone?.questions || [], [course.capstone?.questions])
  const finalScore = useMemo(() => {
    if (!finalQuestions.length) return 0
    const correct = finalQuestions.filter((question) => progress.quizAnswers[question.id] === question.correctIndex).length
    return Math.round((correct / finalQuestions.length) * 100)
  }, [finalQuestions, progress.quizAnswers])

  const persist = useCallback(
    (next: PlayerProgress) => {
      setProgress(next)
      setSaveState('Syncing…')
      writeLocalProgress(course.id, next)
      window.setTimeout(() => setSaveState('Saved'), 280)
    },
    [course.id],
  )

  useEffect(() => {
    const local = readLocalProgress(course.id)
    setProgress(local)
    setRailCollapsed(window.localStorage.getItem(RAIL_COLLAPSE_KEY) === '1')
    setTutorCollapsed(window.localStorage.getItem(TUTOR_COLLAPSE_KEY) === '1')
    const storedTutorWidth = Number(window.localStorage.getItem(TUTOR_WIDTH_KEY) || TUTOR_DEFAULT_WIDTH)
    if (Number.isFinite(storedTutorWidth)) {
      setTutorWidth(Math.min(TUTOR_MAX_WIDTH, Math.max(TUTOR_MIN_WIDTH, storedTutorWidth)))
    }
    setHydrated(true)
    const params = new URLSearchParams(window.location.search)
    const sessionId = params.get('session_id')
    const roleplayModule = Number(params.get('lms_rp') || '')
    if (sessionId && roleplayModule >= 1 && roleplayModule <= course.modules.length) {
      void authFetch<{ overall_score?: number | null; score?: number | null; feedback?: string | null }>(
        `/api/training/sessions/${encodeURIComponent(sessionId)}`,
      ).then((sessionRes) => {
        const raw = sessionRes.data?.overall_score ?? sessionRes.data?.score
        if (typeof raw !== 'number') return
        const score = Math.round(raw)
        setModuleIndex(roleplayModule)
        setStepIndex(4)
        setOpenMods((prev) => ({ ...prev, [roleplayModule]: true }))
        setProgress((prev) => {
          const next = {
            ...prev,
            scores: { ...prev.scores, [`m${roleplayModule}-roleplay`]: score },
            roleplayAnalysis: {
              ...prev.roleplayAnalysis,
              [`m${roleplayModule}-roleplay`]: {
                score,
                passed: score >= 80,
                feedback: sessionRes.data?.feedback || 'Voice role play scored. Review the call analysis, then continue if you reached 80%.',
                scores: { overall: score },
                violations: [],
              },
            },
          }
          writeLocalProgress(course.id, next)
          return next
        })
        void authFetch(`/api/courses/${encodeURIComponent(course.id)}/player-score`, {
          method: 'POST',
          body: JSON.stringify({
            moduleIndex: roleplayModule,
            kind: 'roleplay',
            score,
            passed: score >= 80,
          }),
        })
      })
    }
    void authFetch<{ lessons: { lessonId: string; status: string; needsRetry?: boolean }[] }>(
      `/api/courses/${encodeURIComponent(course.id)}/progress`,
    ).then((res) => {
      if (!res.data?.lessons?.length) return
      const doneLessons = new Set(res.data.lessons.filter((row) => row.status === 'complete').map((row) => row.lessonId))
      setProgress((prev) => {
        const completed = new Set(prev.completedSteps)
        const scores = { ...prev.scores }
        for (const mod of course.modules) {
          if (mod.sourceLessonIds.some((id) => doneLessons.has(id))) {
            completed.add(stepKey(mod.index, 0))
          }
        }
        for (const row of res.data?.lessons || []) {
          const score = parseStoredScore(row.status)
          if (score == null) continue
          const match = /^lms\.m(\d+)\.(quiz|apply|kc|roleplay)$/.exec(row.lessonId)
          if (!match) continue
          const moduleIndex = Number(match[1])
          const kind = match[2] as 'quiz' | 'apply' | 'kc' | 'roleplay'
          scores[scoreKey(moduleIndex, kind)] = score
          const quizId = `lms-m${moduleIndex}-quiz`
          if (kind === 'quiz') scores[`${quizId}-quiz`] = score
          if (kind === 'apply') scores[`${quizId}-apply`] = score
          if (kind === 'roleplay') scores[`m${moduleIndex}-roleplay`] = score
          if (kind === 'kc' && score >= 80) completed.add(stepKey(moduleIndex, 3))
          if (kind === 'roleplay' && score >= 80 && !row.needsRetry) completed.add(stepKey(moduleIndex, 4))
        }
        const next = { ...prev, completedSteps: Array.from(completed), scores }
        writeLocalProgress(course.id, next)
        return next
      })
    })
  }, [course.id, course.modules])

  const goTo = useCallback(
    (nextModule: number, nextStep: number) => {
      if (!stepUnlocked(progress, nextModule, nextStep)) return
      setModuleIndex(nextModule)
      setStepIndex(nextStep)
      setViewerOpen(false)
      setDrawerOpen(false)
      setCertView(null)
      setOpenMods((prev) => ({ ...prev, [nextModule]: true }))
    },
    [progress],
  )

  const toggleRail = () => {
    setRailCollapsed((value) => {
      const next = !value
      window.localStorage.setItem(RAIL_COLLAPSE_KEY, next ? '1' : '0')
      return next
    })
  }

  const toggleTutor = () => {
    setTutorCollapsed((value) => {
      const next = !value
      window.localStorage.setItem(TUTOR_COLLAPSE_KEY, next ? '1' : '0')
      return next
    })
  }

  const resizeTutor = (width: number) => {
    setTutorWidth(width)
    window.localStorage.setItem(TUTOR_WIDTH_KEY, String(Math.round(width)))
  }

  const persistScore = (kind: 'quiz' | 'apply' | 'kc' | 'roleplay', score: number, passed: boolean) => {
    void authFetch(`/api/courses/${encodeURIComponent(course.id)}/player-score`, {
      method: 'POST',
      body: JSON.stringify({ moduleIndex, kind, score, passed }),
    })
  }

  const canAdvance = (() => {
    if (stepIndex === 3) return knowledgeCheckPassed(progress, quizId)
    if (stepIndex === 4) return (progress.scores[`m${moduleIndex}-roleplay`] || 0) >= 80
    return true
  })()

  const advance = () => {
    if (stepIndex === 3 && !knowledgeCheckPassed(progress, quizId)) return
    if (stepIndex === 4 && (progress.scores[`m${moduleIndex}-roleplay`] || 0) < 80) return
    const key = stepKey(moduleIndex, stepIndex)
    const completedSteps = progress.completedSteps.includes(key)
      ? progress.completedSteps
      : [...progress.completedSteps, key]
    const nextProgress = {
      ...progress,
      completedSteps,
      checkedClosing: moduleIndex === lastModuleIndex && stepIndex === LAST_STEP ? true : progress.checkedClosing,
    }
    persist(nextProgress)
    if (stepIndex === 3) {
      persistScore('kc', Math.round(((progress.scores[`${quizId}-quiz`] || 0) + (progress.scores[`${quizId}-apply`] || 0)) / 2), true)
    }
    const lessonId = current.sourceLessonIds[0]
    if (lessonId) {
      void authFetch(`/api/courses/${encodeURIComponent(course.id)}/lessons/${encodeURIComponent(lessonId)}/complete`, {
        method: 'POST',
      })
    }
    if (moduleIndex === lastModuleIndex && stepIndex === LAST_STEP) {
      setCertView('final')
      return
    }
    if (stepIndex < LAST_STEP) {
      setStepIndex(stepIndex + 1)
      setViewerOpen(false)
      return
    }
    setModuleIndex(moduleIndex + 1)
    setStepIndex(0)
    setViewerOpen(false)
    setOpenMods((prev) => ({ ...prev, [moduleIndex + 1]: true }))
  }

  const retreat = () => {
    if (stepIndex > 0) {
      setModuleIndex(moduleIndex)
      setStepIndex(stepIndex - 1)
      setViewerOpen(false)
      return
    }
    if (moduleIndex > 1) {
      setModuleIndex(moduleIndex - 1)
      setStepIndex(LAST_STEP)
      setViewerOpen(false)
      setOpenMods((prev) => ({ ...prev, [moduleIndex - 1]: true }))
    }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key === 'Escape') {
        setDrawerOpen(false)
        setViewerOpen(false)
      }
      if (event.key === 'ArrowRight') advance()
      if (event.key === 'ArrowLeft') retreat()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const explorer =
    blueprint.modules.flatMap((mod) => mod.lessons).find((lesson) => lesson.visualExplorer)?.visualExplorer ||
    (isAccord2026Blueprint(blueprint) ? ACCORD_2026_PHOTOS : null)
  const studio = useMemo(() => resolveModelStudio(blueprint), [blueprint])

  const rail = (collapsed: boolean) => (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-[color:var(--border-subtle)] bg-[color:var(--bg-surface)]',
        collapsed ? 'w-[72px]' : 'w-80',
      )}
    >
      <div className={cn('shrink-0 border-b border-[color:var(--border-subtle)]', collapsed ? 'px-2 py-3' : 'px-4 py-4')}>
        <div className="flex items-start justify-between gap-2">
          {collapsed ? (
            <Link
              href={backHref}
              className="flex size-8 items-center justify-center rounded-md text-[color:var(--text-muted)] hover:bg-[color:var(--s3)]"
              aria-label="Back to curriculum"
            >
              <span className="text-sn-xs font-semibold">{course.title.slice(0, 1)}</span>
            </Link>
          ) : (
            <div className="min-w-0">
              <Link
                href={backHref}
                className="inline-flex items-center gap-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
              >
                <ChevronLeft className="size-3.5" />
                Curriculum
              </Link>
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--text-muted)]">
                Sales training course
              </p>
              <h1 className="mt-1 text-sn-base font-semibold leading-snug text-[color:var(--text-primary)]">{course.title}</h1>
            </div>
          )}
          <button
            type="button"
            onClick={toggleRail}
            className="hidden size-8 shrink-0 items-center justify-center rounded-md text-[color:var(--text-muted)] hover:bg-[color:var(--s3)] lg:inline-flex"
            aria-label={collapsed ? 'Open course sidebar' : 'Collapse course sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>
        {collapsed ? null : (
          <div className="mt-3">
            <div className="flex items-center justify-between text-sn-xs">
              <span className={cn('font-semibold tabular-nums', pct === 100 ? 'text-[color:var(--g)]' : 'text-[color:var(--blue)]')}>
                {pct}% completed
              </span>
              <span className="tabular-nums text-[color:var(--text-muted)]">
                {completedCount}/{totalSteps} steps
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
              <div
                className={cn('h-full rounded-full', pct === 100 ? 'bg-[color:var(--g)]' : 'bg-[color:var(--blue)]')}
                style={{ width: `${Math.max(pct, pct > 0 ? pct : 0)}%` }}
              />
            </div>
          </div>
        )}
      </div>
      <nav className={cn('min-h-0 flex-1 overflow-y-auto', collapsed ? 'px-2 py-2' : 'px-3 py-2')} aria-label="Course modules">
        {course.modules.map((mod) => {
          const unlocked = moduleUnlocked(progress, mod.index)
          const done = moduleComplete(progress, mod.index)
          const expanded = !collapsed && (openMods[mod.index] ?? mod.index === moduleIndex)
          const currentMod = mod.index === moduleIndex
          return (
            <div key={mod.id} className="mb-0.5">
              <button
                type="button"
                aria-expanded={expanded}
                disabled={!unlocked}
                title={mod.title}
                onClick={() => {
                  if (collapsed) {
                    if (unlocked) goTo(mod.index, 0)
                    return
                  }
                  setOpenMods((prev) => ({ ...prev, [mod.index]: !expanded }))
                  if (unlocked) goTo(mod.index, 0)
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-[10px] text-left',
                  collapsed ? 'justify-center px-0 py-2' : 'px-2 py-2',
                  unlocked ? 'hover:bg-[color:var(--s3)]' : 'cursor-not-allowed',
                  currentMod ? 'bg-[color:var(--bt)]' : '',
                )}
              >
                <span
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums',
                    done
                      ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
                      : currentMod
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                        : 'bg-[color:var(--s4)] text-[color:var(--text-secondary)]',
                    !unlocked && 'opacity-70',
                  )}
                >
                  {done ? <Check className="size-3.5" /> : mod.index}
                </span>
                {collapsed ? null : (
                  <>
                    <span
                      className={cn(
                        'min-w-0 flex-1 truncate text-sn-sm font-semibold',
                        unlocked ? 'text-[color:var(--text-primary)]' : 'text-[color:var(--text-muted)]',
                      )}
                    >
                      {mod.title}
                    </span>
                    {!unlocked ? (
                      <Lock className="size-3.5 shrink-0 text-[color:var(--text-muted)]" />
                    ) : (
                      <ChevronDown
                        className={cn(
                          'size-3.5 shrink-0 text-[color:var(--text-muted)] transition-transform',
                          expanded ? '' : '-rotate-90',
                        )}
                      />
                    )}
                  </>
                )}
              </button>
              {expanded ? (
                <div className="mb-1 ml-3 mt-0.5 space-y-0.5">
                  {mod.steps.map((item) => {
                    const complete = progress.completedSteps.includes(stepKey(mod.index, item.index))
                    const active = mod.index === moduleIndex && item.index === stepIndex
                    const open = stepUnlocked(progress, mod.index, item.index)
                    return (
                      <button
                        key={item.label}
                        type="button"
                        disabled={!open}
                        onClick={() => goTo(mod.index, item.index)}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-sn-xs',
                          active
                            ? 'bg-[color:var(--bt)] font-semibold text-[color:var(--blue)]'
                            : open
                              ? 'text-[color:var(--text-secondary)] hover:bg-[color:var(--s3)]'
                              : 'cursor-not-allowed text-[color:var(--text-muted)]',
                        )}
                      >
                        {active ? (
                          <span className="size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" />
                        ) : complete ? (
                          <Check className="size-3.5 shrink-0 text-[color:var(--g)]" />
                        ) : open ? (
                          <span className="size-1.5 shrink-0 rounded-full bg-[color:var(--s4)]" />
                        ) : (
                          <Lock className="size-3.5 shrink-0" />
                        )}
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </div>
          )
        })}
        {collapsed ? null : (
          <div className="mt-2 border-t border-[color:var(--border-subtle)] pt-2">
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">Certification</p>
            {(
              [
                ['final', 'Final Test', MessageSquare],
                ['roleplay', 'Role Play', Mic],
              ] as const
            ).map(([id, label, Icon]) => {
              const open = id === 'final' ? capstoneUnlocked : capstoneUnlocked && Boolean(progress.quizSubmitted[finalQuizId]) && finalScore >= 80
              const done = progress.completedSteps.includes(id === 'final' ? 'capstone-test' : 'capstone-roleplay')
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!open}
                  onClick={() => {
                    setCertView(id)
                    setDrawerOpen(false)
                  }}
                  className={cn(
                    'mt-0.5 flex w-full items-center gap-2 rounded-[10px] px-2 py-2 text-left text-sn-xs',
                    certView === id
                      ? 'bg-[color:var(--put)] font-semibold text-[color:var(--pu)]'
                      : open
                        ? 'text-[color:var(--text-secondary)] hover:bg-[color:var(--s3)]'
                        : 'cursor-not-allowed text-[color:var(--text-muted)]',
                  )}
                >
                  {done ? <Check className="size-3.5 text-[color:var(--g)]" /> : open ? <Icon className="size-3.5" /> : <Lock className="size-3.5" />}
                  {label}
                </button>
              )
            })}
          </div>
        )}
      </nav>
      <div className={cn('shrink-0 space-y-2 border-t border-[color:var(--border-subtle)]', collapsed ? 'p-2' : 'p-3')}>
        <button
          type="button"
          onClick={() => persist({ ...progress, unlockedAllDemo: true })}
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] text-sn-xs font-semibold text-[color:var(--text-primary)] hover:bg-[color:var(--s3)]',
            collapsed ? 'px-0 py-2' : 'px-3 py-2.5',
          )}
          aria-label="Demo: Unlock All"
        >
          <Unlock className="size-3.5" />
          {collapsed ? null : 'Demo: Unlock All'}
        </button>
        <button
          type="button"
          onClick={() => {
            persist(emptyProgress())
            setModuleIndex(1)
            setStepIndex(0)
            setOpenMods({ 1: true })
          }}
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] text-sn-xs font-semibold text-[color:var(--text-primary)] hover:bg-[color:var(--s3)]',
            collapsed ? 'px-0 py-2' : 'px-3 py-2.5',
          )}
          aria-label="Reset Progress"
        >
          <RotateCcw className="size-3.5" />
          {collapsed ? null : 'Reset Progress'}
        </button>
      </div>
    </aside>
  )

  return (
    <div
      className={cn(
        'flex h-full min-h-0 w-full overflow-hidden bg-[color:var(--bg-canvas)] text-[color:var(--text-primary)]',
        embed ? 'h-[100dvh]' : 'min-h-0 flex-1',
      )}
      style={PLAYER_THEME_STYLE as CSSProperties}
    >
      <div className="hidden h-full lg:flex">{rail(railCollapsed)}</div>
      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close modules" className="absolute inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <div className="relative h-full w-80 max-w-[88vw]">{rail(false)}</div>
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-b border-[color:var(--border-subtle)] bg-[color:var(--bg-surface)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-md p-2 hover:bg-[color:var(--s3)] lg:hidden"
              aria-label="Open modules"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu className="size-4" />
            </button>
            <Link
              href={backHref}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:bg-[color:var(--bt)] lg:hidden"
            >
              <ChevronLeft className="size-3.5" />
              Curriculum
            </Link>
            <p className="min-w-0 flex-1 truncate text-sn-sm text-[color:var(--text-secondary)]">
              {certView ? (
                <>
                  <span className="font-semibold text-[color:var(--pu)]">Certification</span>
                  {' / '}
                  {certView === 'final' ? 'Final Test' : 'Role Play'}
                </>
              ) : (
                <>
                  <span className="font-semibold text-[color:var(--blue)]">Module {current.index}</span>
                  {' / '}
                  {current.title}
                  {' / '}
                  {step.label}
                </>
              )}
            </p>
            <span className="inline-flex items-center gap-1 text-sn-xs tabular-nums text-[color:var(--text-muted)]">
              <Clock className="size-3.5" />
              {current.durationMinutes}m
            </span>
            {!course.verifiedSpecs ? <VerifyBadge show /> : null}
            <button
              type="button"
              onClick={() => setViewerOpen(true)}
              className="inline-flex items-center gap-1 rounded-md bg-[color:var(--bt)] px-2 py-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:bg-[color:var(--bb)]"
            >
              Open 360
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.matchMedia('(min-width: 1024px)').matches) toggleTutor()
                else setTutorOpenMobile(true)
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:bg-[color:var(--bt)]"
            >
              {tutorCollapsed ? <PanelRightOpen className="size-3.5" /> : <MessageCircleQuestion className="size-3.5" />}
              Tutor
            </button>
            {drawerOpen ? (
              <button type="button" className="lg:hidden" aria-label="Close modules" onClick={() => setDrawerOpen(false)}>
                <X className="size-4" />
              </button>
            ) : null}
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <div
              className={cn('h-full', pct === 100 ? 'bg-[color:var(--g)]' : 'bg-[color:var(--accent)]')}
              style={{ width: `${((moduleIndex - 1) * 5 + stepIndex + 1) * (100 / totalSteps)}%` }}
            />
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 lg:px-8">
          <div className="w-full">
            <section className="rounded-[14px] border border-[color:var(--border-subtle)] bg-[color:var(--bg-surface)] p-5 lg:p-6">
              {certView === 'final' ? (
                <div>
                  <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--pu)]">Final certification</p>
                  <h2 className="mt-1 text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--text-primary)]">Final test</h2>
                  <p className="mt-2 text-sn-sm text-[color:var(--text-secondary)]">
                    Ten questions, one from each module. Score 80% to unlock the role play.
                  </p>
                  <div className="mt-4 space-y-3">
                    {progress.quizSubmitted[finalQuizId] ? (
                      <p className={cn('text-sn-sm font-semibold', finalScore >= 80 ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]')}>
                        Score {finalScore}%. {finalScore >= 80 ? 'Passed. Continue to the role play.' : 'Score 80% to unlock the role play.'}
                      </p>
                    ) : null}
                    {progress.quizSubmitted[finalQuizId] && finalScore < 80 ? (
                      <button
                        type="button"
                        onClick={() => persist({ ...progress, quizSubmitted: { ...progress.quizSubmitted, [finalQuizId]: false } })}
                        className="text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
                      >
                        Retake final test
                      </button>
                    ) : null}
                    {finalQuestions.map((question) => {
                      const chosen = progress.quizAnswers[question.id]
                      const submitted = Boolean(progress.quizSubmitted[finalQuizId])
                      return (
                        <div key={question.id} className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-3">
                          <p className="text-sn-sm font-medium text-[color:var(--text-primary)]">{question.prompt}</p>
                          <div className="mt-2 space-y-1">
                            {question.choices.map((choice, index) => {
                              const selected = chosen === index
                              const correct = submitted && index === question.correctIndex
                              const wrong = submitted && selected && index !== question.correctIndex
                              return (
                                <button
                                  key={choice}
                                  type="button"
                                  disabled={submitted}
                                  onClick={() =>
                                    persist({
                                      ...progress,
                                      quizAnswers: { ...progress.quizAnswers, [question.id]: index },
                                    })
                                  }
                                  className={cn(
                                    'block w-full rounded-md px-3 py-2 text-left text-sn-sm hover:bg-[color:var(--s3)]',
                                    selected ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent)]' : 'text-[color:var(--text-secondary)]',
                                    correct && 'bg-[color:var(--gt)] text-[color:var(--g)]',
                                    wrong && 'bg-[color:var(--rt)] text-[color:var(--r)]',
                                  )}
                                >
                                  {choice}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : certView === 'roleplay' ? (
                <div>
                  <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--pu)]">Voice role play</p>
                  <h2 className="mt-1 text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--text-primary)]">
                    {course.capstone?.roleplay.title || 'Lot conversation'}
                  </h2>
                  <p className="mt-2 text-sn-sm text-[color:var(--text-secondary)]">{course.capstone?.roleplay.goal}</p>
                  <div className="mt-4 rounded-[12px] bg-[color:var(--put)] px-4 py-3">
                    <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--pu)]">
                      {course.capstone?.roleplay.persona}
                    </p>
                    <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--text-primary)]">
                      “{course.capstone?.roleplay.openingLine}”
                    </p>
                  </div>
                  <p className="mt-3 text-sn-xs text-[color:var(--text-muted)]">
                    Same voice engine as Training Hub scenario role plays. Scoring and the report appear after you hang up.
                  </p>
                  {roleplayError ? <p className="mt-2 text-sn-xs text-[color:var(--a)]">{roleplayError}</p> : null}
                </div>
              ) : (
                <>
              <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                Module {current.index} · {step.label}
              </p>
              <h2 className="mt-1 text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--text-primary)]">{step.heading}</h2>
              <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--text-secondary)]">{step.summary}</p>

              {stepIndex === 0 ? (
                <div className="mt-4 space-y-4">
                  <TrimPicker
                    trims={blueprint.trims || []}
                    selectedTrimId={selectedTrimId}
                    onSelectTrim={(trimId) => persist({ ...progress, selectedTrimId: trimId })}
                  />
                  {activeTrim ? <TrimLessonCard trim={activeTrim} moduleIndex={current.index} /> : null}
                  {current.index === 1 ? (
                    <ModelStudioPanel
                      studio={studio}
                      blueprint={blueprint}
                      moduleIndex={current.index}
                      selectedTrim={activeTrim}
                    />
                  ) : null}
                  {current.index <= 2 ? (
                    <Color360Viewer
                      studio={studio}
                      trimId={activeTrim?.id || null}
                      compact
                      onOpen={() => setViewerOpen(true)}
                    />
                  ) : null}
                  {current.index === 1 || current.index === 7 ? <SpecStrip specs={course.specs} /> : null}
                  {current.index > 1 && current.index <= 7 ? (
                    <ModelStudioPanel
                      studio={studio}
                      blueprint={blueprint}
                      moduleIndex={current.index}
                      selectedTrim={activeTrim}
                      scoped
                    />
                  ) : null}
                  <div>
                    <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                      {current.index === 1 ? 'What changed' : current.title}
                    </p>
                    <ul className="mt-2 grid gap-2.5">
                      {step.highlights.map((card, index) => (
                        <HighlightCardView key={`${card.title}-${index}`} card={card} />
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              {stepIndex === 1 ? (
                <div className="mt-4 space-y-4">
                  {activeTrim ? (
                    <p className="text-sn-xs font-semibold text-[color:var(--blue)]">Talking about the {activeTrim.name}</p>
                  ) : null}
                  <div>
                    <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                      Recommended showroom language
                    </p>
                    <h3 className="mt-1 text-sn-lg font-bold text-[color:var(--text-primary)]">Say This on the Lot</h3>
                    <blockquote className="mt-3 rounded-[12px] bg-[color:var(--bt)] px-4 py-3 text-sn-sm leading-relaxed text-[color:var(--text-primary)]">
                      “{activeTrim?.sayThis || step.talkTrack}”
                    </blockquote>
                  </div>
                  <ObjectionDeck levels={step.talkObjectionLevels} fallback={step.talkObjections} />
                </div>
              ) : null}

              {stepIndex === 2 && step.labId ? (
                <div className="mt-4">
                  <CourseLab
                    labId={step.labId}
                    blueprint={blueprint}
                    selectedTrimId={selectedTrimId}
                    onSelectTrim={(trimId) => persist({ ...progress, selectedTrimId: trimId })}
                  />
                </div>
              ) : null}

              {stepIndex === 3 ? (
                <div className="mt-4">
                  <KnowledgeCheckPanel
                    quizId={quizId}
                    bank={questionBank}
                    matches={step.matches || []}
                    blanks={step.blanks || []}
                    highlights={step.highlights}
                    progress={progress}
                    onChange={(next) => {
                      persist(next)
                      const quizScore = next.scores[`${quizId}-quiz`]
                      const applyScore = next.scores[`${quizId}-apply`]
                      if (typeof quizScore === 'number') persistScore('quiz', quizScore, quizScore >= 80)
                      if (typeof applyScore === 'number') persistScore('apply', applyScore, applyScore >= 80)
                    }}
                    onReviewLesson={() => setStepIndex(0)}
                  />
                </div>
              ) : null}

              {stepIndex === 4 && step.roleplay ? (
                <div className="mt-4">
                  <ModuleRoleplayPanel
                    courseId={course.id}
                    lessonId={current.sourceLessonIds[0] || null}
                    moduleIndex={current.index}
                    prompt={step.roleplay}
                    progress={progress}
                    scoreId={`m${moduleIndex}-roleplay`}
                    onChange={persist}
                  />
                </div>
              ) : null}
                </>
              )}
            </section>
          </div>
        </div>

        <VehicleViewerDialog
          open={viewerOpen}
          onClose={() => setViewerOpen(false)}
          studio={studio}
          trimId={activeTrim?.id || null}
          glbUrl={course.glbUrl}
          explorer={explorer}
        />

        <footer className="shrink-0 border-t border-[color:var(--border-subtle)] bg-[color:var(--bg-surface)] px-5 py-3 lg:px-8">
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (certView === 'roleplay') {
                  setCertView('final')
                  return
                }
                if (certView === 'final') {
                  setCertView(null)
                  setModuleIndex(lastModuleIndex)
                  setStepIndex(LAST_STEP)
                  return
                }
                retreat()
              }}
              disabled={!certView && moduleIndex === 1 && stepIndex === 0}
              className="rounded-lg border border-[color:var(--border-subtle)] px-3 py-2 text-sn-sm font-semibold text-[color:var(--text-secondary)] hover:bg-[color:var(--s3)] disabled:opacity-40"
            >
              Previous
            </button>
            <div className="text-center text-sn-xs text-[color:var(--text-muted)]">
              <p>
                {certView
                  ? certView === 'final'
                    ? `Final test · after Module ${lastModuleIndex}`
                    : `Role play · after Module ${lastModuleIndex}`
                  : `Step ${stepIndex + 1} of 5 · Module ${moduleIndex} of ${lastModuleIndex}`}
              </p>
              <p aria-live="polite">{hydrated ? saveState : 'Syncing…'}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (certView === 'final') {
                  if (!progress.quizSubmitted[finalQuizId]) {
                    persist({ ...progress, quizSubmitted: { ...progress.quizSubmitted, [finalQuizId]: true } })
                    return
                  }
                  if (finalScore < 80) return
                  persist({
                    ...progress,
                    completedSteps: progress.completedSteps.includes('capstone-test')
                      ? progress.completedSteps
                      : [...progress.completedSteps, 'capstone-test'],
                  })
                  setCertView('roleplay')
                  return
                }
                if (certView === 'roleplay') {
                  setStartingRoleplay(true)
                  setRoleplayError(null)
                  const enrollmentId = new URLSearchParams(window.location.search).get('enrollment_id')
                  void startCapstoneVoiceSession({ courseId: course.id, enrollmentId }).then((res) => {
                    setStartingRoleplay(false)
                    if (res.data?.session_id) {
                      persist({
                        ...progress,
                        completedSteps: progress.completedSteps.includes('capstone-roleplay')
                          ? progress.completedSteps
                          : [...progress.completedSteps, 'capstone-roleplay'],
                      })
                      router.push(`/training/${res.data.session_id}?mode=hatch_capstone`)
                      return
                    }
                    setRoleplayError(res.error || 'Could not start the voice role play. Try again from Training Hub.')
                  })
                  return
                }
                advance()
              }}
              disabled={
                startingRoleplay ||
                (certView === 'final' && Boolean(progress.quizSubmitted[finalQuizId]) && finalScore < 80) ||
                (!certView && (stepIndex === 3 || stepIndex === 4) && !canAdvance)
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--accent)] px-3 py-2 text-sn-sm font-semibold text-white hover:bg-[color:var(--accent-hover)] disabled:opacity-40"
            >
              {!certView && progress.completedSteps.includes(stepKey(moduleIndex, stepIndex)) ? <Check className="size-4" /> : null}
              {certView === 'final'
                ? !progress.quizSubmitted[finalQuizId]
                  ? 'Submit answers'
                  : 'Start Role Play'
                : certView === 'roleplay'
                  ? startingRoleplay
                    ? 'Starting call…'
                    : 'Start Voice Role Play'
                  : stepIndex === 3 && !knowledgeCheckPassed(progress, quizId)
                    ? 'Finish knowledge check'
                    : stepIndex === 4 && (progress.scores[`m${moduleIndex}-roleplay`] || 0) < 80
                      ? 'Score role play to continue'
                      : moduleIndex === lastModuleIndex && stepIndex === LAST_STEP
                        ? 'Continue to Final Test'
                        : 'Complete & Continue'}
            </button>
          </div>
        </footer>
      </div>
      <div className="hidden h-full lg:flex" style={{ width: tutorCollapsed ? 48 : tutorWidth }}>
        <LessonTutorPanel
          courseId={course.id}
          module={current}
          step={step}
          collapsed={tutorCollapsed}
          width={tutorWidth}
          onToggle={toggleTutor}
          onResize={resizeTutor}
        />
      </div>
      {tutorOpenMobile ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close tutor" className="absolute inset-0 bg-black/40" onClick={() => setTutorOpenMobile(false)} />
          <div className="absolute inset-y-0 right-0 h-full w-80 max-w-[88vw]">
            <LessonTutorPanel
              courseId={course.id}
              module={current}
              step={step}
              collapsed={false}
              width={320}
              onToggle={() => setTutorOpenMobile(false)}
              onResize={() => undefined}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
