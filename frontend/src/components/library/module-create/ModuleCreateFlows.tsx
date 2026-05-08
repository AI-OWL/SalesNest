'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Upload as UploadIcon } from 'lucide-react'
import type { LearningTrack } from '@/types/module'
import type { TrainingModule } from '@/types/module'
import { cn } from '@/lib/utils'
import {
  fetchDnaModuleGenerationJobStatus,
  generateCourseModulesFromDna,
  type DnaModuleGenerationQueuedPayload,
  type DnaModuleGenerationSyncPayload,
  type ModulePreview,
} from '@/features/hatch-admin/api'
import {
  ChatBubble,
  FlowInput,
  FlowLabel,
  FlowTextarea,
  InfoBanner,
  RadioOption,
  SectionCard,
  StepBar,
  TagPill,
} from '@/components/library/module-create/CreateFlowPrimitives'
import {
  DnaAdditionalContextField,
  DnaAudienceCardGrid,
  DnaHorizontalStepper,
  DnaSkillChipGrid,
  DnaStepOneFooter,
  DNA_SKILL_PRESETS,
  type DnaAttachmentItem,
} from '@/components/library/module-create/dnaCreateModuleSpec'
import { buildDnaExtraContextBundle, DNA_CONTEXT_MAX_FILES, extractTextFromContextFile } from '@/lib/library/extractDnaContextFile'
import { getModuleProxyAuthHeaders } from '@/lib/library/moduleProxyAuth'

type JobJson =
  | { status: 'running' | 'queued'; progress_pct: number; current_step: number }
  | { status: 'complete'; module: TrainingModule }
  | { status: 'failed'; error: string }

function mapBackendCourse(data: { id?: string; modules?: ModulePreview[] | null }): TrainingModule {
  const nowIso = new Date().toISOString()
  const modules = Array.isArray(data.modules) ? data.modules : []
  const first = modules[0]
  if (!first) {
    throw new Error('No modules generated')
  }

  return {
    id: first.id,
    hatch_course_id: data.id,
    title: first.title,
    description: first.description ?? '',
    type_label: 'AI generated',
    category: 'custom',
    status: 'draft',
    lesson_count: first.content_blocks.length,
    estimated_minutes: Math.max(5, first.content_blocks.length * 5),
    lessons: first.content_blocks.map((block, index) => ({
      id: block.id,
      title: block.title ?? `Lesson ${index + 1}`,
      type: 'reading',
      duration_minutes: 5,
      order: index + 1,
    })),
    assigned_reps: [],
    created_by: 'AI',
    created_at: nowIso,
    updated_at: nowIso,
    built_from_dna_at: nowIso,
  }
}

function isQueuedDnaResponse(
  payload: DnaModuleGenerationSyncPayload | DnaModuleGenerationQueuedPayload,
): payload is DnaModuleGenerationQueuedPayload {
  return 'queued' in payload && payload.queued === true
}

function useJobPoll(
  jobId: string | null,
  active: boolean,
  onTick: (j: JobJson) => void,
  onComplete: (m: TrainingModule) => void,
  onFailed: () => void,
) {
  const onTickRef = useRef(onTick)
  const onCompleteRef = useRef(onComplete)
  const onFailedRef = useRef(onFailed)
  onTickRef.current = onTick
  onCompleteRef.current = onComplete
  onFailedRef.current = onFailed

  useEffect(() => {
    if (!jobId || !active) return
    let cancelled = false
    const poll = async () => {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`)
      if (!res.ok || cancelled) return
      const j = (await res.json()) as JobJson
      if (cancelled) return
      onTickRef.current(j)
      if (j.status === 'complete') onCompleteRef.current(j.module)
      if (j.status === 'failed') onFailedRef.current()
    }
    void poll()
    const id = window.setInterval(poll, 3000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [jobId, active])
}

const WIZARD_Q1_QUICK = [
  'New reps → handle cold call objections',
  'All reps → improve discovery depth',
  'Senior reps → sharpen closing',
  'Managers → coach their team better',
] as const

const WIZARD_CHALLENGES = [
  'Asking about budget too late or awkwardly',
  'Not identifying the real decision-maker',
  'Talking too much, not listening enough',
  'Losing control when prospects push back',
  "Handling the 'send me info' brush-off",
  'Not following up effectively',
] as const

const UPLOAD_GOALS = [
  'Key objections and responses',
  'Talking points and scripts',
  'Product feature highlights',
  'Competitor comparisons',
  'Pricing guidance',
  'Customer success stories',
  'Process steps or frameworks',
  'Discovery questions',
] as const

const UPLOAD_AUDIENCE = ['New hires', 'Experienced reps', 'Managers', 'All reps'] as const

export type FlowFinishAction = 'draft' | 'live' | 'edit'

type Base = {
  onCancel: () => void
  /** Close during async build — no abandon confirm; parent shows toast and dismisses. */
  onCloseWhileBuilding: () => void
  onBuildingPhaseChange: (building: boolean) => void
  onDirty: (v: boolean) => void
  pushToast: (text: string, kind: 'success' | 'info' | 'error' | 'building') => void
  onFinished: (module: TrainingModule, action: FlowFinishAction) => void | Promise<void>
  tracks: LearningTrack[]
}

export type DnaCreateFlowProps = Base & {
  /** Prefill “Who is this for?” (e.g. deep-linked from workspace cohort cards). */
  initialAudience?: 'new_hire' | 'experienced' | 'manager' | null
}

export function DnaCreateFlow({
  onCancel,
  onCloseWhileBuilding,
  onBuildingPhaseChange,
  onDirty,
  pushToast,
  onFinished,
  tracks,
  initialAudience = null,
}: DnaCreateFlowProps) {
  const [step, setStep] = useState(1)
  const [audience, setAudience] = useState<'new_hire' | 'experienced' | 'manager' | null>(
    () => initialAudience ?? null,
  )
  const [skills, setSkills] = useState<string[]>([])
  const [extra, setExtra] = useState('')
  const [generated, setGenerated] = useState<TrainingModule | null>(null)
  const [titleEdit, setTitleEdit] = useState('')
  const [trackId, setTrackId] = useState<string>('')
  const [jobFailed, setJobFailed] = useState(false)
  const [addingCustomSkill, setAddingCustomSkill] = useState(false)
  const [customSkillDraft, setCustomSkillDraft] = useState('')
  const [contextAttachments, setContextAttachments] = useState<DnaAttachmentItem[]>([])

  const presetSkillLabels = DNA_SKILL_PRESETS.map((p) => p.label)

  useEffect(() => {
    onBuildingPhaseChange(step === 2)
  }, [step, onBuildingPhaseChange])

  useEffect(() => {
    const step1Dirty =
      audience != null || skills.length > 0 || extra.length > 0 || contextAttachments.length > 0
    onDirty(step === 3 || (step === 1 && step1Dirty))
  }, [step, audience, skills, extra, contextAttachments.length, onDirty])

  const handleContextFilesSelected = useCallback(async (files: File[]) => {
    let pairs: { id: string; file: File }[] = []
    setContextAttachments((prev) => {
      const slots = DNA_CONTEXT_MAX_FILES - prev.length
      const slice = Array.from(files).slice(0, Math.max(0, slots))
      if (!slice.length) return prev
      pairs = slice.map((file) => ({ id: crypto.randomUUID(), file }))
      const stubs = pairs.map(({ id, file }) => ({
        id,
        name: file.name,
        size: file.size,
        status: 'parsing' as const,
        text: '',
      }))
      return [...prev, ...stubs]
    })
    if (!pairs.length) return
    await Promise.all(
      pairs.map(async ({ id, file }) => {
        const r = await extractTextFromContextFile(file)
        setContextAttachments((prev) =>
          prev.map((row) => {
            if (row.id !== id) return row
            if ('error' in r) return { ...row, status: 'error', text: '', error: r.error }
            const t = r.text.trim()
            if (!t) return { ...row, status: 'error', text: '', error: 'No usable text extracted.' }
            return { ...row, status: 'ready', text: t }
          }),
        )
      }),
    )
  }, [])

  const removeContextAttachment = useCallback((id: string) => {
    setContextAttachments((prev) => prev.filter((a) => a.id !== id))
  }, [])

  const startGenerate = async () => {
    if (!audience) return
    setStep(2)
    setJobFailed(false)

    try {
      const { data, error } = await generateCourseModulesFromDna()

      if (error || !data) {
        pushToast(error ?? 'Generation failed — please try again.', 'error')
        setJobFailed(true)
        setStep(1)
        return
      }

      let coursePayload: { modules?: ModulePreview[] | null } = data as DnaModuleGenerationSyncPayload

      const logDna = (msg: string, extra?: Record<string, unknown>) => {
        if (extra) {
          console.log(`[DnaCreateFlow][dna_generation] ${msg}`, extra)
        } else {
          console.log(`[DnaCreateFlow][dna_generation] ${msg}`)
        }
      }

      if (isQueuedDnaResponse(data)) {
        pushToast('Generation queued — preparing your module.', 'building')
        logDna('POST returned async queue', {
          job_id: data.job_id,
          status_url: data.status_url,
          poll_interval_ms: 3000,
        })

        // OpenAI + DB can exceed a few minutes; SQS mode also requires a worker process.
        const pollIntervalMs = 3000
        const maxAttempts = 600 // ~30 minutes
        let courseLoaded = false
        let consecutivePollErrors = 0
        let queuedPollStreak = 0
        let workerHintShown = false
        let lastReportedStatus = ''
        // ~2 min at 3s interval — usually means no consumer is draining SQS locally.
        const queuedPollsBeforeWorkerHint = 40
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, pollIntervalMs))
          const statusRes = await fetchDnaModuleGenerationJobStatus(data.job_id)
          if (statusRes.error || !statusRes.data) {
            consecutivePollErrors += 1
            console.warn('[DnaCreateFlow][dna_generation] job status poll failed', {
              attempt: attempt + 1,
              consecutive_errors: consecutivePollErrors,
              error: statusRes.error,
            })
            if (consecutivePollErrors >= 8) {
              throw new Error(
                statusRes.error ??
                  'Could not read generation status. Check your connection and try again.',
              )
            }
            continue
          }
          consecutivePollErrors = 0
          const status = (statusRes.data.status || '').toLowerCase()
          if (status !== lastReportedStatus) {
            lastReportedStatus = status
            logDna(`job status → ${status || '(empty)'}`, {
              job_id: data.job_id,
              course_id: statusRes.data.course_id ?? null,
              modules_count: statusRes.data.modules_count ?? null,
              attempt: attempt + 1,
            })
          } else if ((attempt + 1) % 10 === 0) {
            logDna('poll heartbeat', {
              job_id: data.job_id,
              status,
              attempt: attempt + 1,
              max_attempts: maxAttempts,
            })
          }
          if (status === 'queued') {
            queuedPollStreak += 1
            if (!workerHintShown && queuedPollStreak >= queuedPollsBeforeWorkerHint) {
              workerHintShown = true
              console.warn(
                '[DnaCreateFlow][dna_generation] still queued ~2min — if using SQS locally, run DNA module worker (see toast)',
                { job_id: data.job_id, queued_poll_streak: queuedPollStreak },
              )
              pushToast(
                'Still queued ~2 min — if you use SQS on localhost, run the DNA module worker from the backend folder (python -m app.features.hatch_admin.dna_module_generation_worker).',
                'info',
              )
            }
          } else {
            queuedPollStreak = 0
          }
          if (status === 'failed') {
            throw new Error(statusRes.data.error || 'Generation failed')
          }
          if (status === 'succeeded' && statusRes.data.course_id) {
            logDna('job succeeded; fetching course for preview', {
              course_id: statusRes.data.course_id,
              modules_count: statusRes.data.modules_count,
            })
            const courseHeaders = await getModuleProxyAuthHeaders()
            const courseRes = await fetch(`/api/modules/${encodeURIComponent(statusRes.data.course_id)}`, {
              headers: courseHeaders,
            })
            if (!courseRes.ok) {
              throw new Error('Module generated but failed to load course details')
            }
            coursePayload = (await courseRes.json()) as { modules?: ModulePreview[] | null }
            const nMods = Array.isArray(coursePayload.modules) ? coursePayload.modules.length : 0
            logDna('course JSON loaded', { course_id: statusRes.data.course_id, modules_in_response: nMods })
            courseLoaded = true
            break
          }
        }
        if (!courseLoaded) {
          console.warn('[DnaCreateFlow][dna_generation] stopped polling after max wait', {
            job_id: data.job_id,
            minutes: Math.round((maxAttempts * pollIntervalMs) / 60000),
            last_status: lastReportedStatus,
          })
          pushToast(
            `Still running after ${Math.round((maxAttempts * pollIntervalMs) / 60000)} min (job ${data.job_id.slice(0, 8)}…). If you use SQS locally, run the DNA module worker in backend; otherwise check Library shortly.`,
            'info',
          )
          setJobFailed(false)
          setStep(1)
          return
        }
      } else {
        const sync = data as DnaModuleGenerationSyncPayload
        logDna('POST returned synchronous payload', {
          course_id: sync.course_id,
          count: sync.count,
          modules_len: Array.isArray(sync.modules) ? sync.modules.length : 0,
        })
      }

      const m = mapBackendCourse(coursePayload)
      logDna('mapped first module for review UI', { module_id: m.id, title: m.title, lesson_count: m.lesson_count })
      setGenerated(m)
      setTitleEdit(m.title)
      setStep(3)
      pushToast('Module ready — review and publish.', 'info')
    } catch (err) {
      console.error('[DnaCreateFlow] startGenerate error', err)
      pushToast('Something went wrong — please try again.', 'error')
      setJobFailed(true)
      setStep(1)
    }
  }

  const publishCourse = async (action: 'draft' | 'live') => {
    if (!generated) return
    try {
      if (action === 'live') {
        // POST to backend to mark course as active/published
        const courseId = generated.hatch_course_id ?? generated.id
        const res = await fetch(`/api/modules/${encodeURIComponent(courseId)}`, {
          method: 'PATCH',
          headers: await getModuleProxyAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ status: 'live', title: titleEdit.trim() || generated.title }),
        })
        if (!res.ok) {
          pushToast('Publish failed — please try again.', 'error')
          return
        }
      }
      await onFinished({ ...generated, title: titleEdit.trim() || generated.title, status: action }, action)
    } catch (err) {
      console.error('[DnaCreateFlow] publishCourse error', err)
      pushToast('Something went wrong.', 'error')
    }
  }

  // ─── Step 1: Configure ───────────────────────────────────────────────────
  if (step === 1) {
    return (
      <div className="text-white">
        <DnaHorizontalStepper current={1} />
        <div className="space-y-10 sm:space-y-12">
          <DnaAudienceCardGrid selected={audience} onSelect={setAudience} />
          <DnaSkillChipGrid
            skills={skills}
            presetLabels={presetSkillLabels}
            maxSkills={3}
            onToggle={(label) =>
              setSkills((prev) =>
                prev.includes(label)
                  ? prev.filter((x) => x !== label)
                  : prev.length < 3
                    ? [...prev, label]
                    : prev,
              )
            }
            customDraft={customSkillDraft}
            addingCustom={addingCustomSkill}
            onCustomDraftChange={setCustomSkillDraft}
            onStartAddCustom={() => setAddingCustomSkill(true)}
            onCancelAddCustom={() => {
              setAddingCustomSkill(false)
              setCustomSkillDraft('')
            }}
            onCommitCustom={() => {
              const t = customSkillDraft.trim()
              if (!t || skills.length >= 3) return
              if (skills.includes(t)) return
              setSkills((prev) => [...prev, t])
              setCustomSkillDraft('')
              setAddingCustomSkill(false)
            }}
          />
          <DnaAdditionalContextField
            value={extra}
            maxLen={300}
            onChange={setExtra}
            attachments={contextAttachments}
            onRemoveAttachment={removeContextAttachment}
            onFilesSelected={(picked) => void handleContextFilesSelected(picked)}
          />
          <DnaStepOneFooter
            canGenerate={Boolean(audience) && !contextAttachments.some((a) => a.status === 'parsing')}
            onCancel={onCancel}
            onGenerate={() => void startGenerate()}
          />
        </div>
      </div>
    )
  }

  // ─── Step 2: Building ────────────────────────────────────────────────────
  if (step === 2) {
    const label = skills[0] && audience ? `${skills[0]} — ${audience.replace(/_/g, ' ')}` : 'your module'
    return (
      <div className="text-white">
        <DnaHorizontalStepper current={2} />
        <h2 className="mt-2 text-[24px] font-semibold tracking-tight text-white sm:text-[26px]">
          Building your module…
        </h2>
        <p className="mt-2 text-[14px] text-[#B0B7C0]">
          Usually about a minute. Hang tight — this uses your real Company DNA.
        </p>
        <div className="mt-6 rounded-xl border border-[#32343A] bg-[#2A2B2F] p-6">
          <p className="text-[14px] font-medium text-white">
            AI is building &quot;{label}&quot;…
          </p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#32343A]">
            <div className="h-full w-full animate-pulse bg-[#3772FF]" />
          </div>
          <ol className="mt-5 space-y-2.5 text-[12px] text-[#B0B7C0]">
            {[
              'Reading company DNA profile',
              'Identifying key objections from call recordings',
              'Writing lesson scripts and voice scenarios',
              'Creating scoring rubric',
              'Final review and formatting',
            ].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-current opacity-70" />
                {t}
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-4 rounded-xl border border-[#1F4E7A] bg-[#102030] px-5 py-3.5 text-[12px] leading-snug text-[#7DD3FC]">
          Generating real course modules from your Company DNA via OpenAI…
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <span className="inline-flex items-center gap-2 rounded-lg border border-[#32343A] bg-[#1C1D21] px-3 py-2 text-[12px] text-[#B0B7C0]">
            <Loader2 className="size-3.5 animate-spin text-[#3772FF]" aria-hidden />
            Waiting for OpenAI…
          </span>
        </div>
      </div>
    )
  }

  // ─── Step 3: Review ──────────────────────────────────────────────────────
  const mod = generated!
  return (
    <div className="text-white">
      <DnaHorizontalStepper current={3} />
      <h2 className="mt-2 text-[24px] font-semibold tracking-tight text-white sm:text-[26px]">
        Your course is ready — review it
      </h2>
      <p className="mt-2 text-[14px] text-[#B0B7C0]">
        Edit the title, then save as draft or publish to your team.
      </p>
      <div className="mt-6 overflow-hidden rounded-xl border border-[#32343A] bg-[#2A2B2F]">
        <div className="px-6 py-5">
          <p className="mb-1.5 text-[11px] font-medium text-[#B0B7C0]">Course title</p>
          <FlowInput
            value={titleEdit}
            onChange={(e) => setTitleEdit(e.target.value)}
            className="border-[#32343A] bg-[#1C1D21] text-white focus:border-[#3772FF] focus:ring-2 focus:ring-[#3772FF]/25"
          />
          <p className="mt-2 text-[11px] text-[#B0B7C0]">
            {mod.lesson_count} modules · AI generated from Company DNA
          </p>
          <span className="mt-2 inline-block rounded-md bg-[#123A31] px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
            AI · DNA
          </span>
        </div>
        <ul className="divide-y divide-[#32343A]/90">
          {mod.lessons.map((lesson, i) => (
            <li key={lesson.id} className="flex items-center gap-3 px-6 py-3">
              <span className="w-5 text-[11px] font-semibold text-[#B0B7C0]">{i + 1}</span>
              <span className="flex-1 text-[12px] font-medium text-white">{lesson.title}</span>
              <span className="rounded bg-[#1B2F55] px-1.5 py-0.5 text-[10px] font-semibold text-[#93C5FD]">
                {lesson.type === 'voice_drill' ? 'Voice drill' : 'Reading'}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          className="rounded-lg border border-[#32343A] bg-[#2A2B2F] px-3.5 py-2.5 text-[12px] font-medium text-[#B0B7C0] transition-colors hover:bg-[#303136] hover:text-white"
          onClick={() => void onFinished(mod, 'edit')}
        >
          Edit in full editor
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-lg border border-[#32343A] bg-[#2A2B2F] px-3.5 py-2.5 text-[12px] font-medium text-white transition-colors hover:bg-[#303136]"
            onClick={() => void publishCourse('draft')}
          >
            Save as draft
          </button>
          <button
            type="button"
            className="rounded-lg bg-[#3772FF] px-3.5 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#2F63DC]"
            onClick={() => void publishCourse('live')}
          >
            Publish to team →
          </button>
        </div>
      </div>
    </div>
  )
}

export function WizardCreateFlow({
  onCancel,
  onCloseWhileBuilding,
  onBuildingPhaseChange,
  onDirty,
  pushToast,
  onFinished,
  tracks: _tracks,
}: Base) {
  const [step, setStep] = useState(1)
  const [q1, setQ1] = useState('')
  const [q1Quick, setQ1Quick] = useState<string | null>(null)
  const [q2, setQ2] = useState('')
  const [q2c, setQ2c] = useState<string | null>(null)
  const [q3u, setQ3u] = useState('')
  const [q3comp, setQ3comp] = useState('')
  const [q3vp, setQ3vp] = useState('')
  const [q3len, setQ3len] = useState<'short' | 'standard' | 'deep'>('standard')
  const [jobId, setJobId] = useState<string | null>(null)
  const [progress, setProgress] = useState({ pct: 0, cur: 1 })
  const [generated, setGenerated] = useState<TrainingModule | null>(null)
  const [titleEdit, setTitleEdit] = useState('')
  const [jobFailed, setJobFailed] = useState(false)

  useEffect(() => {
    onBuildingPhaseChange(step === 4)
  }, [step, onBuildingPhaseChange])

  useEffect(() => {
    const formDirty =
      q1.length > 0 ||
      q1Quick != null ||
      q2.length > 0 ||
      q2c != null ||
      q3u.length > 0 ||
      q3comp.length > 0 ||
      q3vp.length > 0
    onDirty(step === 5 || (step >= 1 && step <= 3 && (formDirty || step > 1)))
  }, [q1, q1Quick, q2, q2c, q3u, q3comp, q3vp, step, onDirty])

  useJobPoll(
    jobId,
    step === 4 && Boolean(jobId) && !generated && !jobFailed,
    useCallback((j: JobJson) => {
      if (j.status === 'running' || j.status === 'queued') {
        setProgress({ pct: j.progress_pct, cur: j.current_step })
      }
    }, []),
    useCallback(
      (m) => {
        setGenerated(m)
        setTitleEdit(m.title)
        setStep(5)
      },
      [],
    ),
    useCallback(() => {
      setJobFailed(true)
      pushToast('Something went wrong — please try again.', 'error')
    }, [pushToast]),
  )

  const startBuild = async () => {
    const res = await fetch('/api/modules/generate-from-wizard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q1_who_and_goal: q1,
        q1_quick_pick: q1Quick,
        q2_challenge: q2 + (q2c ? `\nContext: ${q2c}` : ''),
        q2_challenge_category: q2c,
        q3_unique_angle: q3u,
        q3_competitor: q3comp,
        q3_value_prop: q3vp,
        q3_length: q3len,
        workspace_id: 'local',
      }),
    })
    if (!res.ok) {
      pushToast('Could not start build.', 'error')
      return
    }
    const { job_id } = (await res.json()) as { job_id: string }
    setJobId(job_id)
    setStep(4)
  }

  const patchStatus = async (status: 'draft' | 'live') => {
    if (!generated) return
    const courseId = generated.hatch_course_id ?? generated.id
    const res = await fetch(`/api/modules/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      headers: await getModuleProxyAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status, title: titleEdit.trim() || generated.title }),
    })
    if (!res.ok) return
    await onFinished((await res.json()) as TrainingModule, status)
  }

  const labels = ['Who & goal', 'Challenge', 'Your edge', 'Building', 'Review']

  if (step === 1) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch · Question 1 of 3</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">Who is this for and what&apos;s the goal?</h2>
        <p className="mt-1.5 text-[13px] text-[color:var(--t1)]/[0.62]">Be specific — the more detail, the better the module.</p>
        <StepBar labels={labels} current={1} />
        <ChatBubble variant="ai">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">Question 1</p>
          <p className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">
            Who is this training for, and what should they do better after completing it?
          </p>
          <p className="mt-1 text-[11px] text-[color:var(--blue)]/80">
            Examples: new hires handling price objections, experienced reps improving discovery…
          </p>
        </ChatBubble>
        <SectionCard title="Your answer">
          <FlowTextarea rows={3} maxLen={500} value={q1} onChange={(e) => setQ1(e.target.value)} />
        </SectionCard>
        <SectionCard title="Or pick a starting point">
          <div className="flex flex-wrap gap-1.5">
            {WIZARD_Q1_QUICK.map((t) => (
              <TagPill
                key={t}
                label={t}
                selected={q1Quick === t}
                onToggle={() => {
                  setQ1Quick((v) => (v === t ? null : t))
                  if (q1Quick !== t) setQ1(t)
                }}
              />
            ))}
          </div>
        </SectionCard>
        <div className="mt-4 flex justify-end gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t3)]" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            disabled={q1.trim().length < 10 && !q1Quick}
            className="rounded-md bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
            onClick={() => setStep(2)}
          >
            Next question →
          </button>
        </div>
      </>
    )
  }

  if (step === 2) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch · Question 2 of 3</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">What&apos;s the biggest challenge they face?</h2>
        <StepBar labels={labels} current={2} />
        <ChatBubble variant="user">
          <p className="text-[12px] text-[color:var(--t1)]">{q1.length > 120 ? `${q1.slice(0, 120)}…` : q1}</p>
        </ChatBubble>
        <ChatBubble variant="ai">
          <p className="text-[10px] font-semibold uppercase text-[color:var(--blue)]">Question 2</p>
          <p className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">
            What&apos;s the biggest challenge they face in these conversations?
          </p>
        </ChatBubble>
        <SectionCard title="Your answer">
          <FlowTextarea rows={3} maxLen={500} value={q2} onChange={(e) => setQ2(e.target.value)} />
        </SectionCard>
        <SectionCard title="Does any of these apply?" sub="Pick one to add context.">
          <div className="flex flex-col gap-2">
            {WIZARD_CHALLENGES.map((c) => (
              <RadioOption key={c} selected={q2c === c} onSelect={() => setQ2c(c)} title={c} />
            ))}
          </div>
        </SectionCard>
        <div className="mt-4 flex justify-between gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t2)]" onClick={() => setStep(1)}>
            ← Back
          </button>
          <button
            type="button"
            disabled={q2.trim().length < 10 && !q2c}
            className="rounded-md bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
            onClick={() => setStep(3)}
          >
            Next question →
          </button>
        </div>
      </>
    )
  }

  if (step === 3) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch · Question 3 of 3</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">What makes your approach unique?</h2>
        <StepBar labels={labels} current={3} />
        <SectionCard title="What&apos;s your edge? (optional but powerful)">
          <FlowTextarea rows={3} maxLen={500} value={q3u} onChange={(e) => setQ3u(e.target.value)} />
        </SectionCard>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <FlowLabel>Primary competitor (optional)</FlowLabel>
            <FlowInput value={q3comp} onChange={(e) => setQ3comp(e.target.value)} placeholder="e.g. Acme Corp" />
          </div>
          <div>
            <FlowLabel>Your main value prop</FlowLabel>
            <FlowInput value={q3vp} onChange={(e) => setQ3vp(e.target.value)} placeholder="e.g. 3× faster implementation" />
          </div>
        </div>
        <SectionCard title="Preferred module length">
          <div className="flex flex-col gap-2">
            <RadioOption
              selected={q3len === 'short'}
              onSelect={() => setQ3len('short')}
              title="Short"
              sub="3–5 lessons · ~20 min"
            />
            <RadioOption
              selected={q3len === 'standard'}
              onSelect={() => setQ3len('standard')}
              title="Standard"
              sub="6–8 lessons · ~40 min"
            />
            <RadioOption
              selected={q3len === 'deep'}
              onSelect={() => setQ3len('deep')}
              title="Deep"
              sub="10+ lessons · 60+ min"
            />
          </div>
        </SectionCard>
        <div className="mt-4 flex justify-between gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t2)]" onClick={() => setStep(2)}>
            ← Back
          </button>
          <button
            type="button"
            className="rounded-md bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white"
            onClick={() => void startBuild()}
          >
            Build my module →
          </button>
        </div>
      </>
    )
  }

  if (step === 4) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch · Step 4 of 5</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">Building your module…</h2>
        <p className="mt-1.5 text-[13px] text-[color:var(--t1)]/[0.62]">Usually about a minute. You can close this and come back.</p>
        <StepBar labels={labels} current={4} />
        <div className="rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
          <div className="h-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div className="h-full bg-[color:var(--blue)] transition-all" style={{ width: `${progress.pct}%` }} />
          </div>
        </div>
        <InfoBanner>You can close this window — we&apos;ll notify you when the module is ready.</InfoBanner>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]" onClick={onCloseWhileBuilding}>
            Close — notify me when done
          </button>
          <span className="inline-flex items-center gap-2 rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px] text-[color:var(--t3)]">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Waiting…
          </span>
        </div>
      </>
    )
  }

  const mod = generated!
  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch · Step 5 of 5</p>
      <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">Review</h2>
      <StepBar labels={labels} current={5} />
      <FlowLabel>Title</FlowLabel>
      <FlowInput value={titleEdit} onChange={(e) => setTitleEdit(e.target.value)} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className="rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px] text-[color:var(--t2)]"
          onClick={() => void onFinished(mod, 'edit')}
        >
          Edit in full editor
        </button>
        <button type="button" className="rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px]" onClick={() => void patchStatus('draft')}>
          Save as draft
        </button>
        <button type="button" className="rounded-md bg-[color:var(--g)] px-3 py-2 text-[12px] font-semibold text-white" onClick={() => void patchStatus('live')}>
          Publish →
        </button>
      </div>
    </>
  )
}

export function UploadCreateFlow({
  onCancel,
  onCloseWhileBuilding,
  onBuildingPhaseChange,
  onDirty,
  pushToast,
  onFinished,
  tracks: _tracks,
}: Base) {
  const [step, setStep] = useState(1)
  const [method, setMethod] = useState<'file' | 'paste' | 'blank' | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [paste, setPaste] = useState('')
  const [pageCount, setPageCount] = useState(0)
  const [goals, setGoals] = useState<string[]>([])
  const [aud, setAud] = useState<string[]>([])
  const [outcome, setOutcome] = useState('')
  const [format, setFormat] = useState<'mixed' | 'voice_only' | 'reading_only'>('mixed')
  const [jobId, setJobId] = useState<string | null>(null)
  const [progress, setProgress] = useState({ pct: 0, cur: 1 })
  const [generated, setGenerated] = useState<TrainingModule | null>(null)
  const [titleEdit, setTitleEdit] = useState('')
  const [jobFailed, setJobFailed] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    onBuildingPhaseChange(step === 3)
  }, [step, onBuildingPhaseChange])

  useEffect(() => {
    const step1Touched = method != null || file != null || paste.length > 0
    onDirty(step === 4 || step === 2 || (step === 1 && step1Touched))
  }, [method, file, paste, step, onDirty])

  useJobPoll(
    jobId,
    step === 3 && Boolean(jobId) && !generated && !jobFailed,
    useCallback((j: JobJson) => {
      if (j.status === 'running' || j.status === 'queued') setProgress({ pct: j.progress_pct, cur: j.current_step })
    }, []),
    useCallback((m) => {
      setGenerated(m)
      setTitleEdit(m.title)
      setStep(4)
    }, []),
    useCallback(() => {
      setJobFailed(true)
      pushToast('Something went wrong — please try again.', 'error')
    }, [pushToast]),
  )

  const createBlank = async () => {
    const res = await fetch('/api/modules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'New module', description: '', category: 'custom' }),
    })
    if (!res.ok) {
      pushToast('Could not create module.', 'error')
      return
    }
    const m = (await res.json()) as TrainingModule
    await onFinished(m, 'edit')
  }

  const analyzeFile = async () => {
    if (!file) return
    const fd = new FormData()
    fd.set('file', file)
    const res = await fetch('/api/files/analyze', { method: 'POST', body: fd })
    const j = res.ok ? await res.json() : { page_count: 1 }
    setPageCount(Number(j.page_count) || 1)
  }

  useEffect(() => {
    if (step === 2 && method === 'file' && file) void analyzeFile()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when entering step 2 with file
  }, [step, method, file])

  const runGenerate = async () => {
    const fd = new FormData()
    if (file) fd.set('file', file)
    fd.set('pastedText', paste)
    fd.set('extract_goals', JSON.stringify(goals))
    fd.set('audience', JSON.stringify(aud))
    fd.set('outcome', outcome)
    fd.set('format', format)
    const res = await fetch('/api/modules/generate-from-file', { method: 'POST', body: fd })
    if (!res.ok) {
      pushToast('Could not start generation.', 'error')
      return
    }
    const { job_id } = (await res.json()) as { job_id: string }
    setJobId(job_id)
    setStep(3)
  }

  const patchStatus = async (status: 'draft' | 'live') => {
    if (!generated) return
    const courseId = generated.hatch_course_id ?? generated.id
    const res = await fetch(`/api/modules/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      headers: await getModuleProxyAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status, title: titleEdit.trim() || generated.title }),
    })
    if (!res.ok) return
    await onFinished((await res.json()) as TrainingModule, status)
  }

  const uploadStepLabels = ['Content', 'Shape', 'Build', 'Review'] as const

  if (step === 1) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Upload or build · Step 1 of 3</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">How would you like to add content?</h2>
        <StepBar labels={[...uploadStepLabels]} current={1} />
        <div className="flex flex-col gap-2">
          <RadioOption
            selected={method === 'file'}
            onSelect={() => setMethod('file')}
            title="Upload a file — AI processes it"
            sub="PDF, Word, PowerPoint, or text."
          />
          {method === 'file' ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex flex-col items-center rounded-[10px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)] px-5 py-8 text-center transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]"
            >
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-[color:var(--s4)]">
                <UploadIcon className="size-4 text-[color:var(--t2)]" />
              </span>
              <span className="text-[13px] font-medium text-[color:var(--t1)]">Drop a file or click to browse</span>
              <span className="mt-1 text-[11px] text-[color:var(--t3)]">Max 50MB</span>
              {file ? (
                <span className="mt-3 rounded-md border border-[color:var(--line)] bg-[color:var(--s2)] px-2 py-1 text-[11px] text-[color:var(--t1)]">
                  {file.name}
                </span>
              ) : null}
            </button>
          ) : null}
          <RadioOption
            selected={method === 'paste'}
            onSelect={() => setMethod('paste')}
            title="Paste text or a script"
            sub="Playbooks, scripts, or notes."
          />
          {method === 'paste' ? (
            <FlowTextarea rows={6} maxLen={5000} value={paste} onChange={(e) => setPaste(e.target.value)} />
          ) : null}
          <RadioOption
            selected={method === 'blank'}
            onSelect={() => {
              setMethod('blank')
              void createBlank()
            }}
            title="Start with a blank module"
            sub="Build lessons one by one."
          />
        </div>
        <div className="mt-4 flex justify-between gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t3)]" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            disabled={
              !method ||
              method === 'blank' ||
              (method === 'file' && !file) ||
              (method === 'paste' && paste.length < 50)
            }
            className="rounded-md bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
            onClick={() => {
              if (method && method !== 'blank') setStep(2)
            }}
          >
            Next: shape the module →
          </button>
        </div>
      </>
    )
  }

  if (step === 2) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Upload or build · Step 2 of 3</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">Shape how AI uses your content</h2>
        <StepBar labels={[...uploadStepLabels]} current={2} />
        {method === 'file' && file ? (
          <InfoBanner>
            AI found {pageCount || '…'} pages in {file.name}. Adjust goals below.
          </InfoBanner>
        ) : (
          <InfoBanner>AI detected key sections in your pasted content.</InfoBanner>
        )}
        <SectionCard title="What should AI extract?" sub="Select all that apply.">
          <div className="flex flex-wrap gap-1.5">
            {UPLOAD_GOALS.map((g) => (
              <TagPill key={g} label={g} selected={goals.includes(g)} onToggle={() => setGoals((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g]))} />
            ))}
          </div>
        </SectionCard>
        <SectionCard title="Who is this module for?" sub="Pick up to 2.">
          <div className="flex flex-wrap gap-1.5">
            {UPLOAD_AUDIENCE.map((a) => (
              <TagPill
                key={a}
                label={a}
                selected={aud.includes(a)}
                disabled={!aud.includes(a) && aud.length >= 2}
                onToggle={() => setAud((p) => (p.includes(a) ? p.filter((x) => x !== a) : p.length < 2 ? [...p, a] : p))}
              />
            ))}
          </div>
        </SectionCard>
        <SectionCard title="Outcome">
          <FlowTextarea rows={2} maxLen={300} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
        </SectionCard>
        <SectionCard title="Lesson format">
          <div className="flex flex-col gap-2">
            <RadioOption selected={format === 'mixed'} onSelect={() => setFormat('mixed')} title="Mix of reading + voice" sub="Default" />
            <RadioOption selected={format === 'voice_only'} onSelect={() => setFormat('voice_only')} title="Voice practice only" />
            <RadioOption selected={format === 'reading_only'} onSelect={() => setFormat('reading_only')} title="Reading only" />
          </div>
        </SectionCard>
        <div className="mt-4 flex justify-between gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t2)]" onClick={() => setStep(1)}>
            ← Back
          </button>
          <button
            type="button"
            disabled={goals.length === 0 || aud.length === 0}
            className="rounded-md bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
            onClick={() => void runGenerate()}
          >
            Generate module →
          </button>
        </div>
      </>
    )
  }

  if (step === 3) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Upload or build · Step 3</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">Generating…</h2>
        <StepBar labels={[...uploadStepLabels]} current={3} />
        <div className="rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
          <div className="h-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div className="h-full bg-[color:var(--blue)] transition-all" style={{ width: `${progress.pct}%` }} />
          </div>
        </div>
        <div className="mt-3">
          <InfoBanner>You can close this window — the module will appear in your Library as a draft when ready.</InfoBanner>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]" onClick={onCloseWhileBuilding}>
            Close — notify me when done
          </button>
          <span className="inline-flex items-center gap-2 rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px] text-[color:var(--t3)]">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Waiting…
          </span>
        </div>
      </>
    )
  }

  const mod = generated!
  return (
    <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Upload or build · Review</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">Review</h2>
        <StepBar labels={[...uploadStepLabels]} current={4} />
        <span className="mb-2 inline-block rounded-md bg-[color:var(--bt)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
          {method === 'file' ? 'From file' : 'From text'}
        </span>
        <FlowLabel>Title</FlowLabel>
        <FlowInput value={titleEdit} onChange={(e) => setTitleEdit(e.target.value)} />
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" className="rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px]" onClick={() => void onFinished(mod, 'edit')}>
            Edit in full editor
          </button>
          <button type="button" className="rounded-md border px-3 py-2 text-[12px]" onClick={() => void patchStatus('draft')}>
            Save draft
          </button>
          <button type="button" className="rounded-md bg-[color:var(--g)] px-3 py-2 text-[12px] font-semibold text-white" onClick={() => void patchStatus('live')}>
            Publish →
          </button>
        </div>
    </>
  )
}
