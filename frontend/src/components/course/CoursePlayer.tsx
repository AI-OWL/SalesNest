'use client'

import { useEffect, useMemo, useState } from 'react'
import { CourseModuleRail } from '@/components/course/CourseModuleRail'
import { FlashcardsTab } from '@/components/course/FlashcardsTab'
import { LearnExplainers } from '@/components/course/LearnExplainers'
import { PhotoExplorerTab } from '@/components/course/PhotoExplorerTab'
import { PodcastTab } from '@/components/course/PodcastTab'
import { RoleplayTab } from '@/components/course/RoleplayTab'
import { TrimExplorer } from '@/components/course/TrimExplorer'
import { courseBlueprintSchema } from '@/schemas/course-blueprint.schema'
import type { CourseBlueprint, CourseLesson, PlayerTab, RepMode } from '@/types/course-blueprint'
import { authFetch } from '@/lib/api/authFetch'
import { attachVehicleStudio, displayLearnBody, shortModuleTitle } from '@/lib/course/vehicleStudio'
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref'
import { cn } from '@/lib/utils'

const TABS: { id: PlayerTab; label: string }[] = [
  { id: 'learn', label: 'Learn' },
  { id: 'photo', label: 'Photo Hotspots' },
  { id: 'podcast', label: 'Podcast' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'test', label: 'Test' },
  { id: 'practice', label: 'Roleplay' },
]

function findLesson(blueprint: CourseBlueprint, lessonId: string): { lesson: CourseLesson; moduleId: string } | null {
  for (const mod of blueprint.modules) {
    const hit = mod.lessons.find((lesson) => lesson.id === lessonId)
    if (hit) return { lesson: hit, moduleId: mod.id }
  }
  return null
}

type LessonProgress = { lessonId: string; status: string; needsRetry: boolean }

export function CoursePlayer({
  courseId,
  moduleId,
  lessonId,
  lessonKey,
  lessonHrefs,
  blueprint: raw,
}: {
  courseId: string
  moduleId: string
  lessonId: string
  lessonKey?: string | null
  lessonHrefs?: Record<string, string>
  blueprint: unknown
}) {
  const parsed = useMemo(() => courseBlueprintSchema.safeParse(raw), [raw])
  const blueprint = useMemo(() => {
    const base = parsed.success ? (parsed.data as CourseBlueprint) : (raw as CourseBlueprint)
    return base?.modules ? attachVehicleStudio(base) : base
  }, [parsed, raw])
  const [repMode, setRepMode] = useState<RepMode>('new_hire')
  const [tab, setTab] = useState<PlayerTab>('learn')
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [progress, setProgress] = useState<Record<string, LessonProgress>>({})
  const resolved = useMemo(() => {
    if (!blueprint?.modules) return null
    const hit = findLesson(blueprint, lessonKey || lessonId) || findLesson(blueprint, lessonId)
    if (hit) return hit
    const firstModule = blueprint.modules[0]
    const firstLesson = firstModule?.lessons[0]
    return firstLesson ? { lesson: firstLesson, moduleId: firstModule.id } : null
  }, [blueprint, lessonId, lessonKey])

  useEffect(() => {
    void authFetch<{ lessons: LessonProgress[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/progress`,
    ).then((res) => {
      if (!res.data?.lessons) return
      const next: Record<string, LessonProgress> = {}
      for (const row of res.data.lessons) next[row.lessonId] = row
      setProgress(next)
    })
  }, [courseId, lessonId])

  if (!parsed.success && !blueprint?.modules) {
    return <p className="p-6 text-sn-sm text-[color:var(--t2)]">This course blueprint could not be loaded.</p>
  }

  const lesson = resolved?.lesson
  const guided = repMode === 'new_hire'
  const currentModule = blueprint.modules.find((mod) => mod.id === resolved?.moduleId)
  const hasStudio = Boolean(blueprint.trims?.length) || blueprint.status === 'upcoming_unverified'
  const learnBody = lesson
    ? displayLearnBody(lesson.learn.body, blueprint.disclosure, Boolean(blueprint.trims?.length))
    : ''
  const keyPoints = (lesson?.learn.keyPoints || []).filter(
    (point) => point !== blueprint.disclosure && !/\$\d{2,3},\d{3} MSRP/.test(point),
  )
  const hrefFor = (id: string) =>
    lessonHrefs?.[id] ||
    `/library/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}?lesson=${encodeURIComponent(id)}`

  return (
    <div className="flex min-h-0 w-full bg-[color:var(--bg)] pb-24">
      <CourseModuleRail
        blueprint={blueprint}
        currentModuleId={resolved?.moduleId}
        currentLessonId={lesson?.id}
        lessonHrefs={Object.fromEntries(
          blueprint.modules.flatMap((mod) => mod.lessons.map((item) => [item.id, hrefFor(item.id)])),
        )}
        progress={progress}
        open={open}
        onToggle={(id, expanded) => setOpen((prev) => ({ ...prev, [id]: !expanded }))}
        backHref={libraryCourseDetailHref(courseId)}
      />
      <div className="min-w-0 flex-1 px-5 py-5 sm:px-7">
        <div className="lg:hidden">
          <label className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
            Lesson
            <select
              className="mt-1 h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)]"
              value={lesson?.id || ''}
              onChange={(event) => {
                window.location.href = hrefFor(event.target.value)
              }}
            >
              {blueprint.modules.map((mod) => (
                <optgroup key={mod.id} label={`${mod.code} · ${shortModuleTitle(mod.title, blueprint.vehicleQuery)}`}>
                  {mod.lessons.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-3 lg:mt-0">
          <div>
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {currentModule ? shortModuleTitle(currentModule.title, blueprint.vehicleQuery) : blueprint.vehicleQuery}
              {blueprint.status === 'upcoming_unverified' ? ' · Upcoming / unverified' : ''}
            </p>
            <h1 className="mt-1 text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--t1)]">
              {lesson?.title || 'Lesson'}
            </h1>
            {currentModule?.objective ? (
              <p className="mt-1 max-w-2xl text-sn-sm text-[color:var(--t2)]">{currentModule.objective}</p>
            ) : null}
          </div>
          <div className="flex rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5">
            {(
              [
                ['new_hire', 'Guided'],
                ['existing_rep', 'Unassisted'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRepMode(id)}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
                  repMode === id ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {blueprint.disclosure ? (
          <p className="mt-3 rounded-[10px] bg-[color:var(--s1)] px-3 py-2 text-sn-xs text-[color:var(--t2)]">
            {blueprint.disclosure}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-1 border-b border-[color:var(--line2)] pb-2">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
                tab === item.id ? 'bg-[color:var(--s3)] text-[color:var(--t1)]' : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-5">
          {!lesson ? (
            <p className="text-sn-sm text-[color:var(--t2)]">Select a lesson from the module list.</p>
          ) : tab === 'learn' ? (
            <div className="space-y-5">
              <section className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
                <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">{lesson.learn.headline}</h2>
                {learnBody ? (
                  <p className="mt-2 whitespace-pre-wrap text-sn-sm leading-relaxed text-[color:var(--t2)]">{learnBody}</p>
                ) : null}
                {keyPoints.length ? (
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {keyPoints.map((point) => (
                      <li
                        key={point}
                        className="rounded-[10px] bg-[color:var(--s3)] px-3 py-2 text-sn-sm text-[color:var(--t2)]"
                      >
                        {point}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {guided && lesson.learn.guidedHints.length ? (
                  <p className="mt-3 text-sn-xs text-[color:var(--t3)]">{lesson.learn.guidedHints.join(' ')}</p>
                ) : null}
              </section>
              {hasStudio ? <TrimExplorer blueprint={blueprint} /> : null}
              <LearnExplainers explainers={lesson.explainers} watchLinks={lesson.watchLinks} />
            </div>
          ) : tab === 'photo' ? (
            <PhotoExplorerTab explorer={lesson.visualExplorer} />
          ) : tab === 'podcast' ? (
            <PodcastTab brief={lesson.podcastBrief} lessonKey={lesson.id} />
          ) : tab === 'flashcards' ? (
            <FlashcardsTab cards={lesson.flashcards} courseId={courseId} />
          ) : tab === 'test' ? (
            <div className="space-y-4">
              {lesson.test.questions.map((question) => (
                <div key={question.id} className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
                  <p className="text-sn-sm font-medium text-[color:var(--t1)]">{question.prompt}</p>
                  <div className="mt-2 space-y-1">
                    {question.choices.map((choice, index) => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: index }))}
                        className={cn(
                          'block w-full rounded-md px-3 py-2 text-left text-sn-sm hover:bg-[color:var(--s3)]',
                          answers[question.id] === index ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'text-[color:var(--t2)]',
                        )}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                  {answers[question.id] != null ? (
                    <p className="mt-2 text-sn-xs text-[color:var(--t3)]">{question.explanation}</p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <RoleplayTab
              courseId={courseId}
              lessonId={lesson.id}
              practice={lesson.practice}
              faqs={lesson.faqs}
              repMode={repMode}
            />
          )}
        </div>
      </div>
    </div>
  )
}
