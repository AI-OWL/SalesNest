'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Upload } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { AssignPanel } from '@/features/course-builder/AssignPanel'
import { ConnectorMark } from '@/features/course-builder/ConnectorMarks'
import { ReviewWorkbench } from '@/features/course-builder/ReviewWorkbench'
import { TagChips } from '@/features/course-builder/TagChips'
import {
  browseConnector,
  createDraft,
  disconnectConnector,
  getDraft,
  getReadiness,
  importConnector,
  ingestUrl,
  listConnectors,
  listSources,
  patchDraft,
  startConnectorOauth,
  streamGenerate,
  uploadSource,
  type ConnectorAccount,
  type ConnectorItem,
  type CourseModule,
  type CourseSource,
} from '@/features/course-builder/api'
import {
  courseScopeSchema,
  type CourseScope,
  type GroundingConfig,
  type MediaConfig,
} from '@/features/course-builder/schemas'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire } from '@/lib/companyDnaQuery'
import { cn } from '@/lib/utils'

const STEPS = ['Scope', 'Sources & RAG', 'Media & Brand', 'Review & Assign']
const DRAFT_KEY = 'sn-course-builder-draft'
const DURATIONS = [15, 30, 60, 120, 180]

const DEFAULT_SCOPE: CourseScope = {
  title: '',
  goal: '',
  audience: 'intermediate',
  audience_custom: '',
  prerequisites: [],
  must_include: [],
  out_of_scope: ['Invented APR', 'Unverified incentives'],
  duration_minutes: 60,
  module_count: 5,
}

const DEFAULT_GROUNDING: GroundingConfig = {
  grounding_mode: 'hybrid',
  allowed_domains: [],
  blocked_domains: [],
  recency: 'current_year',
  require_citations: true,
}

const DEFAULT_MEDIA: MediaConfig = {
  visual_style: 'clean_technical',
  diagrams: true,
  images: true,
  quizzes: true,
  labs: false,
  pause_for_review: true,
  brand_name: '',
  brand_notes: '',
}

export function CourseBuilderStudio({ onClose }: { onClose?: () => void }) {
  const router = useRouter()
  const reduceMotion = useReducedMotion()
  const [step, setStep] = useState(0)
  const [scope, setScope] = useState<CourseScope>(DEFAULT_SCOPE)
  const [grounding, setGrounding] = useState<GroundingConfig>(DEFAULT_GROUNDING)
  const [media, setMedia] = useState<MediaConfig>(DEFAULT_MEDIA)
  const [courseId, setCourseId] = useState<string | null>(null)
  const [sources, setSources] = useState<CourseSource[]>([])
  const [connectors, setConnectors] = useState<ConnectorAccount[]>([])
  const [urlDraft, setUrlDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [events, setEvents] = useState<string[]>([])
  const [generating, setGenerating] = useState(false)
  const [modules, setModules] = useState<CourseModule[]>([])
  const [connectOpen, setConnectOpen] = useState(false)
  const [browseProvider, setBrowseProvider] = useState<string | null>(null)
  const [browseItems, setBrowseItems] = useState<ConnectorItem[]>([])
  const [browseQuery, setBrowseQuery] = useState('')
  const [selectedItems, setSelectedItems] = useState<string[]>([])
  const [readiness, setReadiness] = useState({ chunks: 0, coverage: 0, failed: 0, canGenerate: true, reason: '' })

  const { data: dna } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
  })

  const refreshSources = useCallback(async (id: string) => {
    const [sourceRes, readyRes, connectorRes] = await Promise.all([
      listSources(id),
      getReadiness(id),
      listConnectors(),
    ])
    if (sourceRes.data) setSources(sourceRes.data)
    if (connectorRes.data) setConnectors(connectorRes.data)
    if (readyRes.data) {
      setReadiness({
        chunks: readyRes.data.indexed_chunk_count,
        coverage: readyRes.data.citation_coverage,
        failed: readyRes.data.failed_source_count,
        canGenerate: readyRes.data.can_generate,
        reason: readyRes.data.block_reason || '',
      })
    }
  }, [])

  useEffect(() => {
    const saved = window.sessionStorage.getItem(DRAFT_KEY)
    if (saved) setCourseId(saved)
  }, [])

  useEffect(() => {
    if (!courseId) return
    window.sessionStorage.setItem(DRAFT_KEY, courseId)
    void refreshSources(courseId)
    void getDraft(courseId).then((res) => {
      if (!res.data) return
      if (res.data.scope?.title) setScope((prev) => ({ ...prev, ...res.data!.scope }))
      if (res.data.grounding_mode) {
        setGrounding((prev) => ({ ...prev, grounding_mode: res.data!.grounding_mode }))
      }
    })
  }, [courseId, refreshSources])

  const approved = modules.length > 0 && modules.every((module) => module.approval_status === 'approved')

  async function ensureDraft(): Promise<string | null> {
    const parsed = courseScopeSchema.safeParse(scope)
    if (!parsed.success) {
      setError('Add a course title and a measurable learning goal.')
      return null
    }
    if (courseId) {
      await patchDraft(courseId, { scope: parsed.data, grounding, media })
      return courseId
    }
    const res = await createDraft(parsed.data)
    if (res.error || !res.data?.id) {
      setError(res.error || 'Could not create draft. Apply the course builder migration if tables are missing.')
      return null
    }
    setCourseId(res.data.id)
    await patchDraft(res.data.id, { grounding, media })
    return res.data.id
  }

  async function next() {
    setError(null)
    if (step === 0) {
      const parsed = courseScopeSchema.safeParse(scope)
      if (!parsed.success) {
        setError('Add a course title and a measurable learning goal.')
        return
      }
    }
    if (step === 1) {
      if (grounding.grounding_mode === 'closed_book' && readiness.chunks <= 0) {
        setError('Closed book needs at least one indexed source before generation.')
        return
      }
    }
    setBusy(true)
    const id = await ensureDraft()
    setBusy(false)
    if (!id) return
    if (step < STEPS.length - 1) setStep(step + 1)
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    const id = await ensureDraft()
    if (!id) return
    for (const file of Array.from(files)) {
      setSources((prev) => [
        ...prev,
        {
          id: `tmp-${file.name}`,
          course_draft_id: id,
          source_type: 'upload',
          title: file.name,
          ingestion_status: 'queued',
          chunk_count: 0,
        },
      ])
      const res = await uploadSource(id, file)
      if (res.error) setError(res.error)
    }
    await refreshSources(id)
  }

  async function addUrl() {
    const id = await ensureDraft()
    if (!id || !urlDraft.trim()) return
    const res = await ingestUrl(id, urlDraft.trim(), grounding.allowed_domains, grounding.blocked_domains)
    if (res.error) setError(res.error)
    setUrlDraft('')
    await refreshSources(id)
  }

  async function generate() {
    const id = await ensureDraft()
    if (!id) return
    if (grounding.grounding_mode === 'closed_book' && readiness.chunks <= 0) {
      setError('Closed book needs at least one indexed source.')
      return
    }
    setGenerating(true)
    setEvents([])
    setError(null)
    await streamGenerate(
      id,
      (event) => {
        if (typeof event.message === 'string') setEvents((prev) => [...prev, event.message as string])
        if (event.type === 'course_complete') {
          setGenerating(false)
          router.push(`/courses/${id}/review`)
        }
        if (event.status === 'error') {
          setGenerating(false)
          setError(String(event.message || 'Generation failed'))
        }
      },
      (message) => {
        setGenerating(false)
        setError(message)
      },
    )
  }

  async function openBrowse(provider: string) {
    setBrowseProvider(provider)
    setSelectedItems([])
    const res = await browseConnector(provider, browseQuery)
    if (res.error) setError(res.error)
    setBrowseItems(res.data?.items || [])
  }

  function hydrateDna() {
    if (!dna) return
    setScope((prev) => ({
      ...prev,
      title: prev.title || `${dna.company_name} sales training`,
      goal:
        prev.goal ||
        `By the end, the learner can explain ${dna.company_name} value using approved company facts.`,
      must_include: prev.must_include.length ? prev.must_include : (dna.value_propositions || []).slice(0, 4),
    }))
    setMedia((prev) => ({ ...prev, brand_name: prev.brand_name || dna.company_name }))
  }

  const fade = useMemo(
    () =>
      reduceMotion
        ? { initial: false, animate: { opacity: 1, y: 0 } }
        : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } },
    [reduceMotion],
  )

  return (
    <div className="flex w-full flex-col gap-4 xl:flex-row">
      <div className="min-w-0 flex-1 space-y-4">
        <div>
          <h1 className="text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--t1)]">Create a course</h1>
          <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
            Scope the course, ground it in sources, then review citations before you assign it.
          </p>
        </div>
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((label, index) => (
            <li
              key={label}
              className={cn(
                'rounded-full px-3 py-1 text-sn-xs font-semibold',
                index === step
                  ? 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-2 ring-[color:var(--blue)]/30'
                  : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
              )}
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>

        <AnimatePresence mode="wait">
          <motion.div key={step} {...fade} transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}>
            {step === 0 ? (
              <div className="space-y-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
                <button
                  type="button"
                  onClick={hydrateDna}
                  className="text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
                >
                  Hydrate from Company DNA
                </button>
                <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
                  Course title
                  <input
                    value={scope.title}
                    onChange={(event) => setScope({ ...scope, title: event.target.value })}
                    className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm"
                  />
                </label>
                <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
                  Learning goal
                  <textarea
                    value={scope.goal}
                    onChange={(event) => setScope({ ...scope, goal: event.target.value })}
                    rows={3}
                    className="mt-1 w-full rounded-lg border border-[color:var(--line2)] px-3 py-2 text-sn-sm"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
                    Audience
                    <select
                      value={scope.audience}
                      onChange={(event) =>
                        setScope({ ...scope, audience: event.target.value as CourseScope['audience'] })
                      }
                      className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm"
                    >
                      <option value="beginner">Beginner</option>
                      <option value="intermediate">Intermediate</option>
                      <option value="advanced">Advanced</option>
                    </select>
                  </label>
                  <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
                    Custom audience
                    <input
                      value={scope.audience_custom || ''}
                      onChange={(event) => setScope({ ...scope, audience_custom: event.target.value })}
                      className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm"
                    />
                  </label>
                </div>
                <TagChips label="Prerequisites" values={scope.prerequisites} onChange={(prerequisites) => setScope({ ...scope, prerequisites })} />
                <TagChips label="Must include" values={scope.must_include} onChange={(must_include) => setScope({ ...scope, must_include })} />
                <TagChips label="Out of scope" values={scope.out_of_scope} onChange={(out_of_scope) => setScope({ ...scope, out_of_scope })} />
                <div>
                  <p className="text-sn-xs font-semibold text-[color:var(--t2)]">Duration</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {DURATIONS.map((minutes) => (
                      <button
                        key={minutes}
                        type="button"
                        onClick={() => setScope({ ...scope, duration_minutes: minutes })}
                        className={cn(
                          'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
                          scope.duration_minutes === minutes
                            ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                            : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
                        )}
                      >
                        {minutes} min
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
                  Modules · {scope.module_count}
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={scope.module_count}
                    onChange={(event) => setScope({ ...scope, module_count: Number(event.target.value) })}
                    className="mt-2 w-full accent-[color:var(--blue)]"
                  />
                </label>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="space-y-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      ['closed_book', 'Closed book', 'Indexed sources only'],
                      ['hybrid', 'Hybrid', 'Sources plus allowed web'],
                      ['open_web', 'Open web', 'Web research with domain rules'],
                    ] as const
                  ).map(([id, title, detail]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setGrounding({ ...grounding, grounding_mode: id })}
                      className={cn(
                        'rounded-[14px] border px-3 py-3 text-left hover:bg-[color:var(--s3)]',
                        grounding.grounding_mode === id
                          ? 'border-[color:var(--bb)] bg-[color:var(--bt)]'
                          : 'border-[color:var(--line2)]',
                      )}
                    >
                      <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{title}</p>
                      <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{detail}</p>
                    </button>
                  ))}
                </div>
                <label
                  className="block cursor-pointer rounded-[14px] border border-dashed border-[color:var(--line2)] px-4 py-6 text-center hover:bg-[color:var(--s3)]"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    void onFiles(event.dataTransfer.files)
                  }}
                >
                  <Upload className="mx-auto size-5 text-[color:var(--t3)]" />
                  <p className="mt-2 text-sn-sm text-[color:var(--t2)]">Drop PDF, DOCX, MD, TXT, or CSV files</p>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.docx,.md,.txt,.csv"
                    className="sr-only"
                    onChange={(event) => void onFiles(event.target.files)}
                  />
                </label>
                <ul className="space-y-1">
                  {sources.map((source) => (
                    <li key={source.id} className="flex items-center justify-between rounded-lg bg-[color:var(--s3)] px-3 py-2 text-sn-xs">
                      <span className="text-[color:var(--t1)]">{source.title}</span>
                      <span
                        className={cn(
                          source.ingestion_status === 'failed'
                            ? 'text-[color:var(--r)]'
                            : source.ingestion_status === 'ready'
                              ? 'text-[color:var(--g)]'
                              : 'text-[color:var(--t3)]',
                        )}
                      >
                        {source.ingestion_status === 'ready'
                          ? `Indexed · ${source.chunk_count} chunks`
                          : source.ingestion_status}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <input
                    value={urlDraft}
                    onChange={(event) => setUrlDraft(event.target.value)}
                    placeholder="https://"
                    className="h-10 flex-1 rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void addUrl()}
                    className="h-10 rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm font-semibold hover:bg-[color:var(--s3)]"
                  >
                    Import URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setConnectOpen(true)}
                    className="h-10 rounded-lg bg-[color:var(--blue)] px-3 text-sn-sm font-semibold text-white"
                  >
                    Connect tool
                  </button>
                </div>
                <TagChips label="Allowed domains" values={grounding.allowed_domains} onChange={(allowed_domains) => setGrounding({ ...grounding, allowed_domains })} />
                <TagChips label="Blocked domains" values={grounding.blocked_domains} onChange={(blocked_domains) => setGrounding({ ...grounding, blocked_domains })} />
                {grounding.grounding_mode === 'closed_book' && readiness.chunks <= 0 ? (
                  <p className="text-sn-sm text-[color:var(--a)]">
                    Closed book has 0 indexed chunks. Upload a file or import a connector item to continue.
                  </p>
                ) : null}
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['clean_technical', 'Clean technical'],
                      ['minimal_editorial', 'Minimal editorial'],
                      ['corporate_branded', 'Corporate branded'],
                      ['illustrated', 'Illustrated'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMedia({ ...media, visual_style: id })}
                      className={cn(
                        'rounded-[14px] border px-3 py-3 text-left text-sn-sm font-semibold hover:bg-[color:var(--s3)]',
                        media.visual_style === id
                          ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                          : 'border-[color:var(--line2)] text-[color:var(--t1)]',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {(
                  [
                    ['diagrams', 'Diagrams'],
                    ['images', 'Reference images'],
                    ['quizzes', 'Quizzes and flashcards'],
                    ['labs', 'Labs'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-sn-sm">
                    <input
                      type="checkbox"
                      checked={media[key]}
                      onChange={(event) => setMedia({ ...media, [key]: event.target.checked })}
                    />
                    {label}
                  </label>
                ))}
                <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
                  Brand name
                  <input
                    value={media.brand_name || ''}
                    onChange={(event) => setMedia({ ...media, brand_name: event.target.value })}
                    className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm"
                  />
                </label>
                <label className="flex items-center gap-2 text-sn-sm">
                  <input
                    type="checkbox"
                    checked={media.pause_for_review}
                    onChange={(event) => setMedia({ ...media, pause_for_review: event.target.checked })}
                  />
                  Pause for module review
                </label>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-4">
                <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void generate()}
                    className="h-10 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white disabled:opacity-40"
                  >
                    {generating ? 'Generating…' : 'Generate cited modules'}
                  </button>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-[color:var(--s3)]">
                    <div
                      className="h-full bg-[color:var(--blue)] transition-[width] duration-300"
                      style={{ width: `${Math.min(100, events.length * 18)}%` }}
                    />
                  </div>
                  <ul className="mt-2 space-y-1 text-sn-xs text-[color:var(--t2)]">
                    {events.map((event) => (
                      <li key={event}>{event}</li>
                    ))}
                  </ul>
                </div>
                {courseId ? <ReviewWorkbench courseId={courseId} onModules={setModules} /> : null}
                {courseId ? <AssignPanel courseId={courseId} modulesApproved={approved} /> : null}
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>

        {error ? <p className="text-sn-sm text-[color:var(--r)]">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
            className="h-10 rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm font-semibold text-[color:var(--t2)] hover:bg-[color:var(--s3)] disabled:opacity-40"
          >
            Back
          </button>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void next()}
              className="h-10 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white hover:opacity-90"
            >
              Next
            </button>
          ) : null}
          {onClose ? (
            <button type="button" onClick={onClose} className="h-10 rounded-lg px-3 text-sn-sm text-[color:var(--t2)] hover:bg-[color:var(--s3)]">
              Cancel
            </button>
          ) : null}
        </div>
      </div>

      <aside className="w-full shrink-0 xl:sticky xl:top-4 xl:w-[320px]">
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
          <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">Course readiness and grounding</h2>
          <dl className="mt-3 space-y-2 text-sn-sm">
            <div className="flex justify-between">
              <dt className="text-[color:var(--t2)]">Indexed chunks</dt>
              <dd className="tabular-nums font-semibold text-[color:var(--t1)]">{readiness.chunks}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[color:var(--t2)]">Citation coverage</dt>
              <dd className="tabular-nums font-semibold text-[color:var(--t1)]">{Math.round(readiness.coverage)}%</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[color:var(--t2)]">Failed sources</dt>
              <dd className={cn('tabular-nums font-semibold', readiness.failed ? 'text-[color:var(--r)]' : 'text-[color:var(--t1)]')}>
                {readiness.failed}
              </dd>
            </div>
          </dl>
          <ul className="mt-3 space-y-1">
            {connectors.map((connector) => (
              <li key={connector.provider} className="flex items-center justify-between text-sn-xs">
                <span className="flex items-center gap-2 text-[color:var(--t2)]">
                  <ConnectorMark provider={connector.provider} />
                  {connector.provider.replace('_', ' ')}
                </span>
                <span className={connector.status === 'expired' ? 'text-[color:var(--a)]' : 'text-[color:var(--t3)]'}>
                  {connector.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {connectOpen ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-lg rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sn-base font-semibold">Connect a tool</h2>
              <button type="button" onClick={() => setConnectOpen(false)} className="text-sn-sm text-[color:var(--t2)]">
                Close
              </button>
            </div>
            <ul className="mt-3 space-y-2">
              {connectors.map((connector) => (
                <li key={connector.provider} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-[color:var(--s3)]">
                  <span className="flex items-center gap-2 text-sn-sm">
                    <ConnectorMark provider={connector.provider} />
                    {connector.provider.replace('_', ' ')}
                  </span>
                  <span className="flex gap-1">
                    {connector.status === 'connected' ? (
                      <>
                        <button type="button" className="text-sn-xs font-semibold text-[color:var(--blue)]" onClick={() => void openBrowse(connector.provider)}>
                          Browse and import
                        </button>
                        <button
                          type="button"
                          className="text-sn-xs text-[color:var(--t2)]"
                          onClick={() => {
                            void disconnectConnector(connector.provider).then(() => {
                              if (courseId) void refreshSources(courseId)
                            })
                          }}
                        >
                          Disconnect
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="text-sn-xs font-semibold text-[color:var(--blue)]"
                        onClick={() => {
                          void startConnectorOauth(connector.provider).then((res) => {
                            if (res.data?.url) window.location.href = res.data.url
                            else setError(res.data?.message || res.error || 'Reconnect this connector to continue.')
                          })
                        }}
                      >
                        {connector.status === 'expired' ? 'Reconnect' : 'Connect'}
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {browseProvider ? (
              <div className="mt-4 border-t border-[color:var(--line2)] pt-3">
                <input
                  value={browseQuery}
                  onChange={(event) => setBrowseQuery(event.target.value)}
                  placeholder="Search files"
                  className="h-10 w-full rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm"
                />
                <button type="button" className="mt-2 text-sn-xs font-semibold text-[color:var(--blue)]" onClick={() => void openBrowse(browseProvider)}>
                  Search
                </button>
                <ul className="mt-2 max-h-48 space-y-1 overflow-auto">
                  {browseItems.map((item) => (
                    <li key={item.external_id}>
                      <label className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-[color:var(--s3)]">
                        <span className="text-sn-xs">
                          {item.title}
                          {item.modified_at ? ` · ${item.modified_at.slice(0, 10)}` : ''}
                        </span>
                        <input
                          type="checkbox"
                          checked={selectedItems.includes(item.external_id)}
                          onChange={(event) =>
                            setSelectedItems((prev) =>
                              event.target.checked
                                ? [...prev, item.external_id]
                                : prev.filter((id) => id !== item.external_id),
                            )
                          }
                        />
                      </label>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="h-9 rounded-lg bg-[color:var(--blue)] px-3 text-sn-xs font-semibold text-white"
                    onClick={() => {
                      if (!courseId || !browseProvider) return
                      const items = browseItems.filter((item) => selectedItems.includes(item.external_id))
                      void importConnector(browseProvider, courseId, items).then(() => refreshSources(courseId))
                    }}
                  >
                    Import selected
                  </button>
                  <button
                    type="button"
                    className="h-9 px-3 text-sn-xs"
                    onClick={() => {
                      if (!courseId || !browseProvider) return
                      void importConnector(browseProvider, courseId, [], true)
                      setBrowseProvider(null)
                    }}
                  >
                    Cancel import
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
