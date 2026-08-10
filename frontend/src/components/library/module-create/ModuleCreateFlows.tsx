'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, FileText, Loader2, MessageSquareText, Plus, Star, Upload as UploadIcon } from 'lucide-react'
import type { LearningTrack } from '@/types/module'
import type { TrainingModule } from '@/types/module'
import { cn } from '@/lib/utils'
import { buildDnaExtraContextBundle, DNA_CONTEXT_MAX_FILES, extractTextFromContextFile } from '@/lib/library/extractDnaContextFile'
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
import { CourseBuildChecklist } from '@/components/ui/course-build-checklist'
import { LIBRARY_COURSE_BUILD_STEPS, libCourseProgressFromJob } from '@/lib/library/courseBuildChecklist'
import {
  clearLibraryCourseJob,
  saveLibraryCourseJob,
} from '@/lib/library/libraryCourseGenerationJob'
import { useLibraryCourseJobPoll } from '@/lib/library/useLibraryCourseJobPoll'
import { humanizeCourseGenerationError } from '@/lib/library/courseGenerationErrors'
import { getOnboardingRagSessionId } from '@/features/onboarding/rag/onboardingRagSession'
import { LIBRARY_PRIMARY_AUDIENCE_CHIPS, type LibraryPrimaryAudienceTag } from '@/lib/library/libraryAudienceLabels'
import { extractCourseTitleForLibraryJob, extractOutcomeFromWizardBrief } from '@/lib/library/wizardBriefParse'
import { LibraryHatchCourseJobReviewPanel } from '@/components/library/module-create/LibraryHatchCourseJobReviewPanel'
import { verifyLibraryCourseExists } from '@/lib/library/fetchLibraryCourseById'
import { postLibraryHatchWizardExtractDocument, postLibraryHatchWizardStep, postStartLibraryCourseJob } from '@/lib/api/companyDna'
import {
  HATCH_BRIEF_PREVIEW,
  HATCH_MAX_STEPS,
  assistantContentForTranscript,
  buildPendingUi,
  buildUserTurnContent,
  parseHatchBriefLines,
  type HatchPendingUi,
} from '@/lib/library/hatchWizardTurns'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire } from '@/lib/companyDnaQuery'
import type {
  CompanyDnaWire,
  HatchUiKindWire,
  LibraryCourseJobStatusWire,
  LibraryHatchWizardMessageWire,
  LibraryHatchWizardOptionWire,
  LibraryHatchWizardStepResponseWire,
} from '@/types/companyDna'

type JobJson =
  | { status: 'running' | 'queued'; progress_pct: number; current_step: number }
  | { status: 'complete'; module: TrainingModule }
  | { status: 'failed'; error: string }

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

const UPLOAD_AUDIENCE = ['New hires', 'Experienced reps', 'Existing reps', 'Managers', 'All reps'] as const

export type FlowFinishAction = 'draft' | 'live' | 'edit'

type Base = {
  onCancel: () => void
  /** Close during async build , no abandon confirm; parent shows toast and dismisses. */
  onCloseWhileBuilding: () => void
  onBuildingPhaseChange: (building: boolean) => void
  onDirty: (v: boolean) => void
  pushToast: (text: string, kind: 'success' | 'info' | 'error' | 'building') => void
  onFinished: (module: TrainingModule, action: FlowFinishAction) => void | Promise<void>
  /** After AI multi-module course is persisted in the library mock. */
  onFinishedCourse?: (courseId: string) => void | Promise<void>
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
  const [audience, setAudience] = useState<'new_hire' | 'experienced' | 'manager' | null>(() => initialAudience ?? null)
  const [skills, setSkills] = useState<string[]>([])
  const [extra, setExtra] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [progress, setProgress] = useState({ pct: 0, cur: 1 })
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

  useJobPoll(
    jobId,
    step === 2 && Boolean(jobId) && !generated && !jobFailed,
    useCallback((j: JobJson) => {
      if (j.status === 'running' || j.status === 'queued') {
        setProgress({ pct: j.progress_pct, cur: j.current_step })
      }
    }, []),
    useCallback(
      (m) => {
        setGenerated(m)
        setTitleEdit(m.title)
        setStep(3)
        pushToast('Module ready , review and save.', 'info')
      },
      [pushToast],
    ),
    useCallback(() => {
      setJobFailed(true)
      pushToast('Something went wrong , please try again.', 'error')
    }, [pushToast]),
  )

  const startGenerate = async () => {
    if (!audience) return
    const readyFiles = contextAttachments
      .filter((a) => a.status === 'ready')
      .map((a) => ({ name: a.name, text: a.text }))
    const extra_context = buildDnaExtraContextBundle(extra, readyFiles)
    const res = await fetch('/api/modules/generate-from-dna', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audience,
        skills,
        extra_context,
        workspace_id: 'local',
      }),
    })
    if (!res.ok) {
      pushToast('Could not start generation.', 'error')
      return
    }
    const { job_id } = (await res.json()) as { job_id: string }
    setJobId(job_id)
    setStep(2)
  }

  const patchStatus = async (status: 'draft' | 'live') => {
    if (!generated) return
    const res = await fetch(`/api/modules/${generated.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, title: titleEdit.trim() || generated.title }),
    })
    if (!res.ok) {
      pushToast('Save failed.', 'error')
      return
    }
    const m = (await res.json()) as TrainingModule
    await onFinished(m, status)
  }

  if (step === 1) {
    return (
      <div className="text-[color:var(--t1)]">
        <DnaHorizontalStepper current={1} />
        <div className="space-y-10 sm:space-y-12">
          <DnaAudienceCardGrid selected={audience} onSelect={setAudience} />
          <DnaSkillChipGrid
            skills={skills}
            presetLabels={presetSkillLabels}
            maxSkills={3}
            onToggle={(label) =>
              setSkills((prev) =>
                prev.includes(label) ? prev.filter((x) => x !== label) : prev.length < 3 ? [...prev, label] : prev,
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

  if (step === 2) {
<<<<<<< HEAD
    const label = skills[0] && audience ? `${skills[0]} , ${audience.replace(/_/g, ' ')}` : 'your module'
=======
    const label = skills[0] && audience ? `${skills[0]}: ${audience.replace(/_/g, ' ')}` : 'your module'
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
    return (
      <div className="text-[color:var(--t1)]">
        <DnaHorizontalStepper current={2} />
        <h2 className="mt-2 text-[24px] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[26px]">
          Building your module…
        </h2>
        <p className="mt-2 text-[14px] text-[color:var(--t2)]">Usually about a minute. You can close this and come back.</p>
        <div className="mt-6 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-6">
          <p className="text-[14px] font-medium text-[color:var(--t1)]">Hatch is building “{label}”…</p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[color:var(--line2)]">
            <div
              className="h-full bg-[color:var(--blue)] transition-all duration-300"
              style={{ width: `${progress.pct}%` }}
            />
          </div>
          <ol className="mt-5 space-y-2.5 text-[12px] text-[color:var(--t2)]">
            {[
              'Reading company DNA profile',
              'Identifying key objections from call recordings',
              'Writing lesson scripts and voice scenarios',
              'Creating scoring rubric',
              'Final review and formatting',
            ].map((t, i) => (
              <li key={t} className={cn('flex items-center gap-2', i + 1 < progress.cur && 'text-[color:var(--g)]')}>
                <span className="size-1.5 rounded-full bg-current opacity-70" />
                {t}
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-4 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-5 py-3.5 text-[12px] leading-snug text-[color:var(--t2)]">
          You can close this window , the module will appear in your Library as a draft when ready.
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            className="text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
            onClick={onCloseWhileBuilding}
          >
            Close , notify me when done
          </button>
          <span className="inline-flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-[12px] text-[color:var(--t2)]">
            <Loader2 className="size-3.5 animate-spin text-[color:var(--blue)]" aria-hidden />
            Waiting…
          </span>
        </div>
      </div>
    )
  }

  const mod = generated!
  return (
    <div className="text-[color:var(--t1)]">
      <DnaHorizontalStepper current={3} />
      <h2 className="mt-2 text-[24px] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[26px]">
        Your module is ready , review it
      </h2>
      <p className="mt-2 text-[14px] text-[color:var(--t2)]">Edit the title, then save or publish.</p>
      <div className="mt-6 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
        <div className="px-6 py-5">
          <p className="mb-1.5 text-[11px] font-medium text-[color:var(--t2)]">Module title</p>
          <FlowInput
            value={titleEdit}
            onChange={(e) => setTitleEdit(e.target.value)}
            className="border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:var(--bb)]"
          />
          <p className="mt-2 text-[11px] text-[color:var(--t2)]">
            {mod.lesson_count} lessons · ~{mod.estimated_minutes} min · Voice Hatch scored
          </p>
          <span className="mt-2 inline-block rounded-md bg-[color:var(--gt)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--g)]">
            Hatch generated
          </span>
        </div>
        <ul className="divide-y divide-[color:var(--line2)]">
          {mod.lessons.map((lesson, i) => (
            <li key={lesson.id} className="flex items-center gap-3 px-6 py-3">
              <span className="w-5 text-[11px] font-semibold text-[color:var(--t3)]">{i + 1}</span>
              <span className="flex-1 text-[12px] font-medium text-[color:var(--t1)]">{lesson.title}</span>
              <span className="rounded bg-[color:var(--bt)] px-1.5 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
                {lesson.type === 'voice_drill' ? 'Voice drill' : lesson.type === 'ai_scored' ? 'Hatch scored' : 'Reading'}
              </span>
              <span className="text-[11px] text-[color:var(--t3)]">{lesson.duration_minutes}m</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-[11px] font-medium text-[color:var(--t2)]">Assign to track</p>
          <select
            className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 text-[13px] text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:var(--bb)]"
            value={trackId}
            onChange={(e) => setTrackId(e.target.value)}
          >
            <option value="">No track</option>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-2.5 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
          onClick={() => void onFinished(mod, 'edit')}
        >
          Edit in full editor
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-2.5 text-[12px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]"
            onClick={() => void patchStatus('draft')}
          >
            Save as draft
          </button>
          <button
            type="button"
            className="rounded-lg bg-[color:var(--blue)] px-3.5 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
            onClick={() => void patchStatus('live')}
          >
            Publish module →
          </button>
        </div>
      </div>
    </div>
  )
}

function clipText(s: string, max: number) {
  const t = s.trim()
  if (t.length <= max) return t
  return `${t.slice(0, max - 1)}…`
}

function HatchCoachDnaPreview({
  wire,
  docExcerptPreview,
  queryLoading,
}: {
  wire: CompanyDnaWire | undefined
  docExcerptPreview?: string
  queryLoading: boolean
}) {
  if (queryLoading && !wire) {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {[0, 1, 2, 3].map((k) => (
          <div key={k} className="h-[4.5rem] animate-pulse rounded-xl bg-[color:var(--s4)]/55" />
        ))}
      </div>
    )
  }
  if (!wire) {
    return (
      <p className="rounded-xl border border-dashed border-[color:var(--line)] bg-[color:var(--s3)]/35 px-3 py-3 text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
        Company DNA isn&apos;t available yet. You can still add notes below , the coach will use your upload and answers.
      </p>
    )
  }
  const overall = Math.min(100, Math.max(0, Math.round(Number(wire.health_scores?.overall) || 0)))
  const product = (wire.product_description || '').trim()
  const icp = (wire.icp?.description || '').trim()
  const vps = (wire.value_propositions || []).filter(Boolean).slice(0, 2)

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/45 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Workspace</p>
          <p className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{wire.company_name || 'Your company'}</p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
              <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${overall}%` }} />
            </div>
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">{overall}%</span>
          </div>
        </div>
        <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/45 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Offer snapshot</p>
          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t1)]">{product ? clipText(product, 200) : '·'}</p>
        </div>
      </div>
      {(icp || vps.length > 0) && (
        <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/35 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Buyer lens</p>
          {icp ? <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">{clipText(icp, 220)}</p> : null}
          {vps.length > 0 ? (
            <ul className="mt-2 space-y-1 text-[11px] leading-snug text-[color:var(--t3)]">
              {vps.map((vp, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-[color:var(--blue)]" aria-hidden>
                    ·
                  </span>
                  <span className="min-w-0">{clipText(String(vp), 120)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
      {docExcerptPreview ? (
        <div className="rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)]/35 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">From your file</p>
          <p className="mt-1 text-[11px] leading-relaxed text-[color:var(--t2)]">{clipText(docExcerptPreview, 280)}</p>
        </div>
      ) : null}
    </div>
  )
}

function HatchCoachBootLoading({
  wire,
  docExcerptPreview,
  queryLoading,
}: {
  wire: CompanyDnaWire | undefined
  docExcerptPreview?: string
  queryLoading: boolean
}) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/20 p-3">
        <HatchCoachDnaPreview wire={wire} docExcerptPreview={docExcerptPreview} queryLoading={queryLoading} />
      </div>
      <div className="space-y-2 px-1">
        {[72, 48, 68].map((w, i) => (
          <div key={i} className="h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <motion.div
              className="h-full rounded-full bg-[color:var(--blue)]/40"
              initial={{ width: '12%' }}
              animate={{ width: `${w}%` }}
              transition={{
                duration: 1.1,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
                delay: i * 0.15,
              }}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-col items-center gap-3 pt-1">
        <div className="relative">
          <span className="absolute inset-0 animate-ping rounded-full bg-[color:var(--blue)]/25" aria-hidden />
          <Loader2 className="relative size-8 animate-spin text-[color:var(--blue)]" aria-hidden />
        </div>
        <p className="max-w-[36ch] text-center text-[12px] leading-relaxed text-[color:var(--t2)]">
          Compressing DNA + your notes into the first question…
        </p>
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
  onFinished: _onFinished,
  onFinishedCourse,
  tracks: _tracks,
}: Base) {
  type Phase = 'pick' | 'doc' | 'dialogue' | 'building' | 'review'

  const [phase, setPhase] = useState<Phase>('pick')
  const [wizardMode, setWizardMode] = useState<'goals' | 'document' | null>(null)
  const [dialogueSession, setDialogueSession] = useState(0)
  const [messages, setMessages] = useState<LibraryHatchWizardMessageWire[]>([])
  const [documentExcerpt, setDocumentExcerpt] = useState('')
  const [pendingUi, setPendingUi] = useState<HatchPendingUi | null>(null)
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([])
  const [scaleValue, setScaleValue] = useState<number | null>(null)
  const [answerDraft, setAnswerDraft] = useState('')
  const [bootstrapLoading, setBootstrapLoading] = useState(false)
  const [bootstrapError, setBootstrapError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [sufficient, setSufficient] = useState(false)
  const [generationBrief, setGenerationBrief] = useState('')
  const [moduleLength, setModuleLength] = useState<'short' | 'standard' | 'deep'>('standard')
  const [libraryCourseJobId, setLibraryCourseJobId] = useState<string | null>(null)
  const [libCourseProgress, setLibCourseProgress] = useState({
    pct: 0,
    label: '' as string | undefined,
    checklistIndex: 0,
  })
  const [courseReviewId, setCourseReviewId] = useState<string | null>(null)
  const [libraryAudienceTag, setLibraryAudienceTag] = useState<LibraryPrimaryAudienceTag>('mixed')
  const [jobFailed, setJobFailed] = useState(false)
  const [showFullBrief, setShowFullBrief] = useState(false)
  const [prepNotes, setPrepNotes] = useState('')
  const attachRef = useRef<HTMLInputElement>(null)
  const docInputRef = useRef<HTMLInputElement>(null)

  const userTurns = messages.filter((m) => m.role === 'user').length
  const briefLines = parseHatchBriefLines(generationBrief)

  useEffect(() => {
    setShowFullBrief(false)
  }, [generationBrief])
  const progressPct = sufficient ? 100 : Math.min(94, 8 + (userTurns / HATCH_MAX_STEPS) * 86)

  useEffect(() => {
    onBuildingPhaseChange(phase === 'building')
  }, [phase, onBuildingPhaseChange])

  useEffect(() => {
    const dirty =
      phase !== 'pick' ||
      documentExcerpt.length > 0 ||
      messages.length > 0 ||
      answerDraft.length > 0 ||
      prepNotes.trim().length > 0
    onDirty(phase === 'review' || phase === 'building' || dirty)
  }, [phase, documentExcerpt, messages.length, answerDraft, prepNotes, onDirty])

  const hatchStepKey = `${messages.length}|${pendingUi?.headline ?? ''}|${pendingUi?.uiKind ?? ''}|${sufficient ? 1 : 0}`
  useEffect(() => {
    setSelectedOptionIds([])
    setScaleValue(null)
    setAnswerDraft('')
  }, [hatchStepKey])

  const dnaCoachQuery = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
    enabled: phase === 'dialogue' && wizardMode != null,
    retry: 1,
  })

  const runCoachBootstrap = useCallback(async () => {
    if (!wizardMode) return
    const sid = dialogueSession
    setBootstrapLoading(true)
    setBootstrapError(null)
    const note = prepNotes.trim()
    const base = documentExcerpt.trim()
    const mergedExcerpt = note
      ? `${base ? `${base}\n\n` : ''}--- Manager note (this module) ---\n${note}`.slice(0, 48000)
      : documentExcerpt
    const r = await postLibraryHatchWizardStep({
      messages: [],
      document_excerpt: mergedExcerpt,
      mode: wizardMode,
      module_length: moduleLength,
    })
    if (sid !== dialogueSession) {
      setBootstrapLoading(false)
      return
    }
    setBootstrapLoading(false)
    if (r.error || !r.data) {
      setBootstrapError(r.error ?? 'Could not reach the coach. Check your connection and try again.')
      return
    }
    setDocumentExcerpt(mergedExcerpt.slice(0, 48000))
    setPrepNotes('')
    const d = r.data
    if (d.sufficient) {
      setSufficient(true)
      setGenerationBrief(d.generation_brief || '')
      setPendingUi(null)
      setMessages([{ role: 'assistant', content: d.assistant_message || 'We have enough to generate from your document.' }])
      return
    }
    setSufficient(false)
    setPendingUi(buildPendingUi(d))
    setMessages([{ role: 'assistant', content: assistantContentForTranscript(d) }])
  }, [wizardMode, dialogueSession, documentExcerpt, moduleLength, prepNotes])

  useLibraryCourseJobPoll(
    libraryCourseJobId,
    phase === 'building' && Boolean(libraryCourseJobId) && !courseReviewId && !jobFailed,
    useCallback((j: LibraryCourseJobStatusWire) => {
      setLibCourseProgress(libCourseProgressFromJob(j))
    }, []),
    useCallback(
      async (j) => {
        setLibraryCourseJobId(null)
        clearLibraryCourseJob()
        const courseId = (j.course_id ?? '').trim()
        if (!courseId) {
          pushToast('Course generation finished but no course id was returned.', 'error')
          setPhase('dialogue')
          return
        }
        const verified = await verifyLibraryCourseExists(courseId)
        if (!verified.exists) {
          pushToast(verified.error ?? 'Course was not saved to your library.', 'error')
          setPhase('dialogue')
          return
        }
        setCourseReviewId(courseId)
        setPhase('review')
        window.dispatchEvent(new CustomEvent('library-modules-changed'))
        const n = j.module_count ?? 0
        const ready = j.modules_with_lessons ?? 0
        if (n > 0 && ready === 0) {
          pushToast(j.content_warning || 'Course outline saved , open the course to finish lesson content.', 'info')
        } else {
          pushToast(`Hatch course ready with ${n} draft module${n === 1 ? '' : 's'}.`, 'success')
        }
      },
      [pushToast],
    ),
    useCallback(
      (msg) => {
        setLibraryCourseJobId(null)
        clearLibraryCourseJob()
        setPhase('dialogue')
        setSufficient(true)
        setJobFailed(true)
        pushToast(humanizeCourseGenerationError(msg), 'error')
      },
      [pushToast],
    ),
  )

  const resetToPick = () => {
    setPhase('pick')
    setWizardMode(null)
    setDialogueSession((s) => s + 1)
    setMessages([])
    setDocumentExcerpt('')
    setPendingUi(null)
    setAnswerDraft('')
    setBootstrapLoading(false)
    setBootstrapError(null)
    setSufficient(false)
    setGenerationBrief('')
    setPrepNotes('')
    setLibraryCourseJobId(null)
    setCourseReviewId(null)
    setLibCourseProgress({ pct: 0, label: undefined, checklistIndex: 0 })
    setLibraryAudienceTag('mixed')
    setJobFailed(false)
  }

  const goGoals = () => {
    setWizardMode('goals')
    setDialogueSession((s) => s + 1)
    setMessages([])
    setDocumentExcerpt('')
    setPendingUi(null)
    setBootstrapLoading(false)
    setBootstrapError(null)
    setSufficient(false)
    setGenerationBrief('')
    setPrepNotes('')
    setLibraryCourseJobId(null)
    setCourseReviewId(null)
    setLibCourseProgress({ pct: 0, label: undefined, checklistIndex: 0 })
    setLibraryAudienceTag('mixed')
    setJobFailed(false)
    setPhase('dialogue')
  }

  const goDocument = () => {
    setWizardMode('document')
    setPhase('doc')
  }

  const mergeExcerpt = (fileName: string, excerpt: string) => {
    const head = `\n\n--- Reference: ${fileName} ---\n`
    setDocumentExcerpt((prev) => `${prev}${head}${excerpt}`.slice(0, 48000))
  }

  const handleDocFile = async (file: File | undefined) => {
    if (!file) return
    setExtracting(true)
    const r = await postLibraryHatchWizardExtractDocument(file)
    setExtracting(false)
    if (r.error || !r.data?.excerpt) {
      pushToast(r.error ?? 'Could not read that file.', 'error')
      return
    }
    mergeExcerpt(r.data.file_name || file.name, r.data.excerpt)
    if (r.data.truncated) pushToast('Long document trimmed for the coach.', 'info')
    setDialogueSession((s) => s + 1)
    setMessages([])
    setPendingUi(null)
    setBootstrapLoading(false)
    setBootstrapError(null)
    setSufficient(false)
    setGenerationBrief('')
    setPrepNotes('')
    setPhase('dialogue')
    pushToast('Document ready , answer a few follow-ups.', 'success')
  }

  const handleAttach = async (file: File | undefined) => {
    if (!file) return
    setExtracting(true)
    const r = await postLibraryHatchWizardExtractDocument(file)
    setExtracting(false)
    if (r.error || !r.data?.excerpt) {
      pushToast(r.error ?? 'Could not read that file.', 'error')
      return
    }
    mergeExcerpt(r.data.file_name || file.name, r.data.excerpt)
    pushToast('Attached , your next answer can reference it.', 'info')
    if (attachRef.current) attachRef.current.value = ''
  }

  const reviseFromReady = async () => {
    const trimmed =
      messages.length > 0 && messages[messages.length - 1]?.role === 'assistant' ? messages.slice(0, -1) : messages
    setSubmitting(true)
    const r = await postLibraryHatchWizardStep({
      messages: trimmed,
      document_excerpt: documentExcerpt,
      mode: wizardMode ?? 'goals',
      module_length: moduleLength,
    })
    setSubmitting(false)
    if (r.error || !r.data) {
      pushToast(r.error ?? 'Could not reload questions.', 'error')
      return
    }
    const d = r.data
    setGenerationBrief('')
    if (d.sufficient) {
      setSufficient(true)
      setGenerationBrief(d.generation_brief || '')
      setPendingUi(null)
      setMessages([...trimmed, { role: 'assistant', content: d.assistant_message || 'Ready to generate.' }])
      return
    }
    setSufficient(false)
    setPendingUi(buildPendingUi(d))
    setMessages([...trimmed, { role: 'assistant', content: assistantContentForTranscript(d) }])
  }

  const submitAnswer = async () => {
    if (!pendingUi || wizardMode == null) return
    const body = buildUserTurnContent(pendingUi, selectedOptionIds, scaleValue, answerDraft)
    if (!body) return
    setSubmitting(true)
    setBootstrapError(null)
    const nextMsgs: LibraryHatchWizardMessageWire[] = [...messages, { role: 'user', content: body }]
    const r = await postLibraryHatchWizardStep({
      messages: nextMsgs,
      document_excerpt: documentExcerpt,
      mode: wizardMode,
      module_length: moduleLength,
    })
    setSubmitting(false)
    if (r.error || !r.data) {
      pushToast(r.error ?? 'Something went wrong.', 'error')
      return
    }
    const d = r.data
    if (d.sufficient) {
      setMessages([...nextMsgs, { role: 'assistant', content: d.assistant_message || 'Great , ready to generate your module.' }])
      setGenerationBrief(d.generation_brief || '')
      setSufficient(true)
      setPendingUi(null)
    } else {
      setMessages([...nextMsgs, { role: 'assistant', content: assistantContentForTranscript(d) }])
      setSufficient(false)
      setPendingUi(buildPendingUi(d))
    }
  }

  const canContinue =
    Boolean(pendingUi) &&
    !submitting &&
    !bootstrapLoading &&
    (() => {
      if (!pendingUi) return false
      const p = pendingUi
      if (p.uiKind === 'interstitial') return true
      if (p.uiKind === 'scale') return scaleValue != null || answerDraft.trim().length >= 4
      if (p.uiKind === 'free_text') return answerDraft.trim().length >= 4
      if (p.uiKind === 'multi_select') {
        if (answerDraft.trim().length >= 4 && selectedOptionIds.length === 0) return true
        const ok =
          selectedOptionIds.length >= p.minSelections && selectedOptionIds.length <= p.maxSelections
        if (answerDraft.trim().length >= 4 && !ok) return true
        return ok
      }
      if (p.uiKind === 'single_select' || p.uiKind === 'subtopics') {
        return selectedOptionIds.length === 1 || answerDraft.trim().length >= 4
      }
      return false
    })()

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

  const questionAnimKey = pendingUi
    ? `${messages.length}-${pendingUi.uiKind}-${pendingUi.headline.slice(0, 24)}`
    : `${messages.length}-boot`

  const startBuild = async () => {
    const transcript = messages.map((m) => `${m.role}: ${m.content}`).join('\n\n')
    const userBlob = messages
      .filter((m) => m.role === 'user')
      .map((m) => m.content)
      .join('\n---\n')
    const pastedParts = [documentExcerpt.trim(), transcript.slice(0, 12000)].filter(Boolean)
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
    try {
      const ragSessionId = getOnboardingRagSessionId()
      if (ragSessionId) fd.set('rag_session_id', ragSessionId)
    } catch {
      /* optional */
    }
    setCourseReviewId(null)
    setLibraryCourseJobId(null)
    setLibCourseProgress({ pct: 2, label: 'Starting job…', checklistIndex: 0 })
    setPhase('building')
    const started = await postStartLibraryCourseJob(fd)
    if (started.error || !started.data?.job_id) {
      pushToast(started.error || 'Could not start course generation.', 'error')
      setPhase('dialogue')
      setSufficient(true)
      return
    }
    setJobFailed(false)
    setLibraryCourseJobId(started.data.job_id)
    if (started.data.course_id) {
      saveLibraryCourseJob({
        jobId: started.data.job_id,
        courseId: started.data.course_id,
        startedAt: Date.now(),
      })
      window.dispatchEvent(new CustomEvent('library-modules-changed'))
    }
  }

  if (phase === 'pick') {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch</p>
          <h2 className="text-[20px] font-semibold tracking-tight text-[color:var(--t1)]">How should we capture your playbook?</h2>
          <p className="max-w-[56ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
            SalesNest compresses onboarding for new hires, ramping reps, and product launches into realistic drills. Start
            with intent, or drop in a brief , we only ask the signals Company DNA does not already cover (up to{' '}
            {HATCH_MAX_STEPS} beats).
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={goGoals}
            className="group flex flex-col items-start gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 text-left transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s3)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] text-[color:var(--blue)]">
              <MessageSquareText className="size-5" aria-hidden />
            </span>
            <span className="text-[15px] font-semibold text-[color:var(--t1)]">Guided signals</span>
            <span className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              Tap cards, rate readiness, or type , the coach adapts each question to your team and DNA.
            </span>
          </button>
          <button
            type="button"
            onClick={goDocument}
            className="group flex flex-col items-start gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 text-left transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s3)]"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] text-[color:var(--blue)]">
              <FileText className="size-5" aria-hidden />
            </span>
            <span className="text-[15px] font-semibold text-[color:var(--t1)]">Source file first</span>
            <span className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              Upload talk tracks, ethics memos, or SKU notes , we extract on the server, then ask only what is missing.
            </span>
          </button>
        </div>
        <div className="flex justify-end">
          <button type="button" className="text-[12px] text-[color:var(--t3)] hover:text-[color:var(--t1)]" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'doc') {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch · Document</p>
          <h2 className="text-[20px] font-semibold tracking-tight text-[color:var(--t1)]">Upload your source material</h2>
          <p className="max-w-[56ch] text-[14px] text-[color:var(--t2)]">PDF or Word (.docx) , we extract text on the backend (same pipeline as course generation).</p>
        </div>
        <input ref={docInputRef} type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => void handleDocFile(e.target.files?.[0])} />
        <button
          type="button"
          disabled={extracting}
          onClick={() => docInputRef.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-[color:var(--line)] bg-[color:var(--s2)] px-6 py-12 text-center transition-colors hover:border-[color:var(--bb)] disabled:opacity-50"
        >
          {extracting ? (
            <>
              <Loader2 className="size-8 animate-spin text-[color:var(--blue)]" aria-hidden />
              <span className="text-[13px] text-[color:var(--t2)]">Reading your document…</span>
            </>
          ) : (
            <>
              <UploadIcon className="size-8 text-[color:var(--blue)] opacity-90" aria-hidden />
              <span className="text-[14px] font-medium text-[color:var(--t1)]">Drop or choose a file</span>
              <span className="text-[12px] text-[color:var(--t3)]">PDF or DOCX · Max 6 MB</span>
            </>
          )}
        </button>
        <div className="flex justify-between gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]" onClick={resetToPick}>
            ← Back
          </button>
          <button type="button" className="text-[12px] text-[color:var(--t3)] hover:text-[color:var(--t1)]" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'dialogue') {
    const p = pendingUi
    const showCustomRow = Boolean(p && p.uiKind !== 'interstitial')
    const selectKind = p && (p.uiKind === 'single_select' || p.uiKind === 'subtopics' || p.uiKind === 'multi_select')

    return (
      <div className="space-y-6">
        <div className="mx-auto w-full max-w-lg space-y-1 sm:max-w-xl">
          <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.14em] text-[color:var(--t3)]">
            <span>Hatch · {wizardMode === 'document' ? 'Source path' : 'Guided signals'}</span>
            <span className="text-[color:var(--blue)]">{sufficient ? 'Ready' : `Signal ${userTurns + 1} / ${HATCH_MAX_STEPS}`}</span>
          </div>
          <div className={cn('overflow-hidden rounded-full bg-[color:var(--s4)]', sufficient ? 'h-1' : 'h-1.5')}>
            <div
              className={cn(
                'h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500 ease-out',
                sufficient && 'opacity-75',
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {userTurns > 0 && !sufficient ? (
          <div className="mx-auto flex max-w-xl flex-wrap justify-center gap-1.5 px-1">
            {messages
              .filter((m) => m.role === 'user')
              .slice(-4)
              .map((m, i) => (
                <span
                  key={`${i}-${m.content.slice(0, 20)}`}
                  className="max-w-[min(100%,280px)] truncate rounded-full border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-1 text-[11px] text-[color:var(--t2)]"
                  title={m.content}
                >
                  {m.content.length > 72 ? `${m.content.slice(0, 72)}…` : m.content}
                </span>
              ))}
          </div>
        ) : null}

        <AnimatePresence mode="wait">
          {!sufficient ? (
            <motion.div
              key={questionAnimKey}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-xl sm:max-w-2xl"
            >
              <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 shadow-[0_24px_70px_-28px_rgba(0,0,0,0.55)] sm:p-8">
                {bootstrapLoading && messages.length === 0 ? (
                  <HatchCoachBootLoading
                    wire={dnaCoachQuery.data}
                    docExcerptPreview={documentExcerpt.trim() || undefined}
                    queryLoading={dnaCoachQuery.isLoading}
                  />
                ) : null}

                {!bootstrapLoading && messages.length === 0 && bootstrapError ? (
                  <div className="space-y-5 py-1">
                    <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/20 p-3 sm:p-4">
                      <HatchCoachDnaPreview
                        wire={dnaCoachQuery.data}
                        docExcerptPreview={documentExcerpt.trim() || undefined}
                        queryLoading={dnaCoachQuery.isLoading}
                      />
                    </div>
                    <div className="rounded-xl border border-red-500/25 bg-red-500/[0.08] px-4 py-3 text-[13px] leading-relaxed text-red-100/90">
                      {bootstrapError}
                    </div>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-center sm:gap-3">
                      <button
                        type="button"
                        className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]"
                        onClick={resetToPick}
                      >
                        Start over
                      </button>
                      <button
                        type="button"
                        className="rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg shadow-[color:var(--blue)]/15 transition-opacity hover:opacity-95"
                        onClick={() => void runCoachBootstrap()}
                      >
                        Try again
                      </button>
                    </div>
                  </div>
                ) : null}

                {!bootstrapLoading && messages.length === 0 && !bootstrapError && !p ? (
                  <div className="space-y-5">
                    <div className="text-center">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">
                        {wizardMode === 'document' ? 'Hatch · Source path' : 'Hatch · Guided signals'}
                      </p>
                      <h3 className="mt-2 text-balance text-[clamp(1.15rem,2.4vw,1.5rem)] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
                        Ground the coach in Company DNA
                      </h3>
                      <p className="mx-auto mt-2 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                        Below is what we send with your first turn. Add anything this module should emphasise , optional, but
                        it sharpens signal 1.
                      </p>
                    </div>
                    <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/20 p-3 sm:p-4">
                      <HatchCoachDnaPreview
                        wire={dnaCoachQuery.data}
                        docExcerptPreview={documentExcerpt.trim() || undefined}
                        queryLoading={dnaCoachQuery.isLoading}
                      />
                    </div>
                    <div className="space-y-2">
                      <p className="text-[11px] font-medium text-[color:var(--t2)]">
                        Additional context <span className="font-normal text-[color:var(--t3)]">(optional)</span>
                      </p>
                      <FlowTextarea
                        rows={4}
                        maxLen={2000}
                        placeholder="e.g. This team is SDRs in APAC , stress objection handling more than pricing."
                        value={prepNotes}
                        onChange={(e) => setPrepNotes(e.target.value)}
                        className="min-h-[100px]"
                      />
                    </div>
                    <div className="flex flex-col-reverse gap-2 border-t border-[color:var(--line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        className="rounded-xl border border-[color:var(--line)] bg-transparent px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)]"
                        onClick={resetToPick}
                      >
                        Start over
                      </button>
                      <button
                        type="button"
                        disabled={bootstrapLoading}
                        onClick={() => void runCoachBootstrap()}
                        className="rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg shadow-[color:var(--blue)]/15 transition-opacity disabled:opacity-40"
                      >
                        Start first question
                      </button>
                    </div>
                  </div>
                ) : null}

                {p ? (
                  <div className="space-y-6">
                    <div className="text-center">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">
                        {p.uiKind === 'interstitial' ? 'Checkpoint' : 'Your next signal'}
                      </p>
                      <h3 className="mt-2 text-balance text-[clamp(1.25rem,2.5vw,1.65rem)] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
                        {p.headline}
                      </h3>
                      {p.uiKind === 'free_text' && p.suggestedReplies.length > 0 ? (
                        <div className="mx-auto mt-4 flex max-w-[52rem] flex-wrap justify-center gap-2">
                          {p.suggestedReplies.map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="rounded-full border border-[color:var(--line)] bg-[color:var(--bt)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--blue)] transition-colors hover:border-[color:var(--blue)]/50 hover:bg-[color:var(--s3)]"
                              onClick={() => setAnswerDraft(s)}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {p.subline ? (
                        <p
                          className={cn(
                            'mx-auto max-w-[52ch] text-[14px] leading-relaxed text-[color:var(--t2)]',
                            p.uiKind === 'free_text' && p.suggestedReplies.length > 0 ? 'mt-4' : 'mt-2',
                          )}
                        >
                          {p.subline}
                        </p>
                      ) : null}
                    </div>

                    {p.uiKind === 'interstitial' && p.question ? (
                      <p className="text-center text-[14px] leading-relaxed text-[color:var(--t1)]/[0.85]">{p.question}</p>
                    ) : null}

                    {p.uiKind === 'free_text' ? (
                      <div className="space-y-3">
                        <FlowTextarea
                          rows={5}
                          maxLen={2000}
                          placeholder={p.placeholder}
                          value={answerDraft}
                          onChange={(e) => setAnswerDraft(e.target.value)}
                          className="min-h-[120px]"
                        />
                      </div>
                    ) : null}

                    {p.uiKind === 'single_select' || p.uiKind === 'subtopics' ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {p.options.map((opt) => {
                          const sel = selectedOptionIds.includes(opt.id)
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => toggleOption(opt.id)}
                              className={cn(
                                'relative flex flex-col gap-1 rounded-xl border p-4 text-left transition-all duration-200',
                                sel
                                  ? 'border-[color:var(--blue)] bg-[color:var(--bt)] ring-2 ring-[color:var(--blue)]/25'
                                  : 'border-[color:var(--line)] bg-[color:var(--s3)] hover:border-[color:var(--bb)] hover:bg-[color:var(--s4)]',
                              )}
                            >
                              {opt.recommended && p.uiKind === 'subtopics' ? (
                                <span className="mb-0.5 inline-flex w-fit items-center rounded-full bg-amber-500/18 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-100/95">
                                  Coach pick
                                </span>
                              ) : null}
                              <span className="pr-8 text-[14px] font-semibold text-[color:var(--t1)]">{opt.title}</span>
                              {opt.subtitle ? (
                                <span className="text-[12px] leading-snug text-[color:var(--t3)]">{opt.subtitle}</span>
                              ) : null}
                              {sel ? (
                                <span
                                  className={cn(
                                    'absolute inline-flex h-7 w-7 items-center justify-center rounded-full bg-[color:var(--blue)] text-white shadow-md',
                                    opt.recommended && p.uiKind === 'subtopics' ? 'bottom-3 right-3 top-auto' : 'right-3 top-3',
                                  )}
                                >
                                  <Check className="size-4" strokeWidth={2.5} aria-hidden />
                                </span>
                              ) : null}
                            </button>
                          )
                        })}
                      </div>
                    ) : null}

                    {p.uiKind === 'multi_select' ? (
                      <div className="space-y-2">
                        <p className="text-center text-[12px] text-[color:var(--t3)]">
                          Select {p.minSelections === p.maxSelections ? `${p.minSelections}` : `${p.minSelections}, ${p.maxSelections}`}{' '}
                          , stack rank what slows the team.
                        </p>
                        <div className="flex flex-col gap-2">
                          {p.options.map((opt) => {
                            const sel = selectedOptionIds.includes(opt.id)
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => toggleOption(opt.id)}
                                className={cn(
                                  'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-all',
                                  sel
                                    ? 'border-[color:var(--blue)] bg-[color:var(--bt)] ring-1 ring-[color:var(--blue)]/30'
                                    : 'border-[color:var(--line)] bg-[color:var(--s3)] hover:bg-[color:var(--s4)]',
                                )}
                              >
                                <span>
                                  <span className="block text-[14px] font-medium text-[color:var(--t1)]">{opt.title}</span>
                                  {opt.subtitle ? (
                                    <span className="mt-0.5 block text-[12px] text-[color:var(--t3)]">{opt.subtitle}</span>
                                  ) : null}
                                </span>
                                <span
                                  className={cn(
                                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border',
                                    sel ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white' : 'border-[color:var(--line)] bg-[color:var(--s2)]',
                                  )}
                                >
                                  {sel ? <Check className="size-4" strokeWidth={2.5} aria-hidden /> : null}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : null}

                    {p.uiKind === 'scale' ? (
                      <div className="space-y-4">
                        <div className="flex justify-center gap-2 sm:gap-3">
                          {Array.from({ length: p.scaleMax }, (_, i) => i + 1).map((n) => {
                            const active = scaleValue != null && n <= scaleValue
                            return (
                              <button
                                key={n}
                                type="button"
                                aria-label={`${n} of ${p.scaleMax}`}
                                onClick={() => setScaleValue(n)}
                                className="rounded-lg p-1 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
                              >
                                <Star
                                  className={cn(
                                    'size-9 sm:size-10',
                                    active ? 'fill-amber-400 text-amber-300' : 'text-[color:var(--t3)]',
                                  )}
                                  strokeWidth={active ? 0 : 1.35}
                                  aria-hidden
                                />
                              </button>
                            )
                          })}
                        </div>
                        <p className="text-center text-[12px] text-[color:var(--t3)]">Tap a star, or add a short note below.</p>
                      </div>
                    ) : null}

                    {showCustomRow && selectKind ? (
                      <div className="rounded-xl border border-dashed border-[color:var(--line)] bg-[color:var(--s3)]/35 p-3 sm:p-4">
                        <div className="flex items-start gap-2">
                          <Plus className="mt-1 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-medium text-[color:var(--t3)]">Different angle</p>
                            <FlowTextarea
                              rows={2}
                              maxLen={600}
                              placeholder={p.placeholder}
                              value={answerDraft}
                              onChange={(e) => setAnswerDraft(e.target.value)}
                              className="mt-1 min-h-[56px] border-transparent bg-transparent px-0 py-1"
                            />
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {p.uiKind === 'scale' ? (
                      <FlowTextarea
                        rows={2}
                        maxLen={400}
                        placeholder="Optional context on prior coaching or ramp…"
                        value={answerDraft}
                        onChange={(e) => setAnswerDraft(e.target.value)}
                      />
                    ) : null}

                    <div className="flex flex-col gap-3 border-t border-[color:var(--line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        {p.uiKind !== 'interstitial' ? (
                          <>
                            <input ref={attachRef} type="file" className="hidden" onChange={(e) => void handleAttach(e.target.files?.[0])} />
                            <button
                              type="button"
                              disabled={extracting || submitting}
                              onClick={() => attachRef.current?.click()}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)] disabled:opacity-40"
                            >
                              <Plus className="size-4" aria-hidden />
                              {extracting ? 'Reading…' : 'Add file'}
                            </button>
                            {documentExcerpt.trim() ? (
                              <span className="text-[11px] text-[color:var(--t3)]">Context on file</span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-[11px] text-[color:var(--t3)]">Quick alignment , no upload needed.</span>
                        )}
                      </div>
                      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
                        <button
                          type="button"
                          className="order-2 rounded-xl border border-[color:var(--line)] bg-transparent px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] sm:order-1"
                          onClick={resetToPick}
                        >
                          Start over
                        </button>
                        <button
                          type="button"
                          disabled={!canContinue || submitting || bootstrapLoading}
                          onClick={() => void submitAnswer()}
                          className="order-1 rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg shadow-[color:var(--blue)]/15 transition-opacity disabled:opacity-40 sm:order-2"
                        >
                          {submitting ? 'Saving…' : p.uiKind === 'interstitial' ? 'Continue' : 'Continue'}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="ready"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-lg space-y-5 sm:max-w-md"
            >
              {briefLines.length > 0 ? (
                <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-5 py-5">
                  <p className="text-center text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">You&apos;re set</p>
                  <p className="mt-1.5 text-center text-[12px] leading-relaxed text-[color:var(--t2)]">
                    A light recap , the builder gets the full thread separately.
                  </p>
                  <ul className="mt-4 space-y-2.5 text-[13px] leading-snug text-[color:var(--t1)]">
                    {(showFullBrief ? briefLines : briefLines.slice(0, HATCH_BRIEF_PREVIEW)).map((line, i) => (
                      <li key={`${i}-${line.slice(0, 32)}`} className="flex gap-2.5">
                        <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                        <span className="min-w-0 text-balance">{line.length > 140 ? `${line.slice(0, 140)}…` : line}</span>
                      </li>
                    ))}
                  </ul>
                  {briefLines.length > HATCH_BRIEF_PREVIEW ? (
                    <button
                      type="button"
                      className="mt-4 w-full text-center text-[12px] font-medium text-[color:var(--blue)] transition-colors hover:underline"
                      onClick={() => setShowFullBrief((v) => !v)}
                    >
                      {showFullBrief ? 'Show less' : `Show ${briefLines.length - HATCH_BRIEF_PREVIEW} more`}
                    </button>
                  ) : null}
                </div>
              ) : null}

              <SectionCard title="Who is this course for?" sub="Shown on the library course card. Pick one.">
                <div className="flex flex-wrap gap-1.5">
                  {LIBRARY_PRIMARY_AUDIENCE_CHIPS.map((c) => (
                    <TagPill
                      key={c.tag}
                      label={c.label}
                      selected={libraryAudienceTag === c.tag}
                      onToggle={() => setLibraryAudienceTag(c.tag)}
                    />
                  ))}
                </div>
              </SectionCard>

              <div className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-4">
                <p className="text-center text-[12px] font-medium text-[color:var(--t1)]">Playbook size</p>
                <p className="mt-0.5 text-center text-[11px] text-[color:var(--t3)]">Pick one</p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'short' as const, title: 'Sprint', sub: '~20 min' },
                      { id: 'standard' as const, title: 'Standard', sub: '~40 min' },
                      { id: 'deep' as const, title: 'Deep', sub: '60+ min' },
                    ] as const
                  ).map((opt) => {
                    const sel = moduleLength === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setModuleLength(opt.id)}
                        className={cn(
                          'rounded-xl border px-3 py-2.5 text-center transition-colors',
                          sel
                            ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--t1)] ring-1 ring-[color:var(--blue)]/25'
                            : 'border-[color:var(--line)] bg-[color:var(--s3)] text-[color:var(--t2)] hover:border-[color:var(--bb)]',
                        )}
                      >
                        <span className="block text-[12px] font-semibold">{opt.title}</span>
                        <span className="mt-0.5 block text-[10px] text-[color:var(--t3)]">{opt.sub}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  className="rounded-xl border border-[color:var(--line)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] disabled:opacity-40"
                  onClick={() => void reviseFromReady()}
                >
                  ← Back
                </button>
                <button
                  type="button"
                  className="rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-md shadow-[color:var(--blue)]/20"
                  onClick={() => void startBuild()}
                >
                  Generate →
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    )
  }

  if (phase === 'building') {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch · Building</p>
          <h2 className="text-[20px] font-semibold text-[color:var(--t1)]">Creating your Hatch course…</h2>
          <p className="text-[13px] text-[color:var(--t2)]">
            Designing the outline with Hatch, then saving draft modules. Usually under two minutes , you can close this view.
          </p>
        </div>
        <div className="rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
          <div className="h-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div className="h-full bg-[color:var(--blue)] transition-all" style={{ width: `${libCourseProgress.pct}%` }} />
          </div>
          {libCourseProgress.label ? (
            <p className="mt-2 text-[11px] text-[color:var(--t3)]">{libCourseProgress.label}</p>
          ) : null}
        </div>
        <CourseBuildChecklist
          steps={LIBRARY_COURSE_BUILD_STEPS}
          activeStepIndex={libCourseProgress.checklistIndex}
        />
        <InfoBanner>You can close this window , the course is saved on the server when the job finishes.</InfoBanner>
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]" onClick={onCloseWhileBuilding}>
            Close , notify me when done
          </button>
          <span className="inline-flex items-center gap-2 rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px] text-[color:var(--t3)]">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Working…
          </span>
        </div>
      </div>
    )
  }

  if (phase === 'review' && courseReviewId) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Hatch · Review</p>
          <h2 className="text-[20px] font-semibold text-[color:var(--t1)]">Your course is in the library</h2>
        </div>
        <LibraryHatchCourseJobReviewPanel
          courseId={courseReviewId}
          onNavigateAway={() => void onFinishedCourse?.(courseReviewId)}
        />
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            className="rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            onClick={() => {
              resetToPick()
            }}
          >
            Create another
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 rounded-lg border border-dashed border-[color:var(--line)] p-4 text-[13px] text-[color:var(--t3)]">
      Something went wrong , go back and try again.
      <button type="button" className="mt-2 block text-[color:var(--blue)] underline" onClick={resetToPick}>
        Start over
      </button>
    </div>
  )
}

export function UploadCreateFlow({
  onCancel,
  onCloseWhileBuilding,
  onBuildingPhaseChange,
  onDirty,
  pushToast,
  onFinished,
  onFinishedCourse,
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
  const [courseReviewId, setCourseReviewId] = useState<string | null>(null)
  const [libraryCourseJobId, setLibraryCourseJobId] = useState<string | null>(null)
  const [libCourseProgress, setLibCourseProgress] = useState({
    pct: 0,
    label: '' as string | undefined,
    checklistIndex: 0,
  })
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const building =
      step === 3 &&
      (Boolean(jobId) || Boolean(libraryCourseJobId)) &&
      !generated &&
      !courseReviewId
    onBuildingPhaseChange(building)
  }, [step, jobId, libraryCourseJobId, generated, courseReviewId, onBuildingPhaseChange])

  useEffect(() => {
    const step1Touched = method != null || file != null || paste.length > 0
    onDirty(step === 4 || step === 2 || (step === 1 && step1Touched))
  }, [method, file, paste, step, onDirty])

  useJobPoll(
    jobId,
    step === 3 && Boolean(jobId) && !libraryCourseJobId && !generated && !jobFailed,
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
      pushToast('Something went wrong , please try again.', 'error')
    }, [pushToast]),
  )

  useLibraryCourseJobPoll(
    libraryCourseJobId,
    step === 3 && Boolean(libraryCourseJobId) && !courseReviewId,
    useCallback((j: LibraryCourseJobStatusWire) => {
      setLibCourseProgress(libCourseProgressFromJob(j))
    }, []),
    useCallback(
      async (j) => {
        setLibraryCourseJobId(null)
        clearLibraryCourseJob()
        const courseId = (j.course_id ?? '').trim()
        if (!courseId) {
          pushToast('Course generation finished but no course id was returned.', 'error')
          setStep(2)
          return
        }
        const verified = await verifyLibraryCourseExists(courseId)
        if (!verified.exists) {
          pushToast(verified.error ?? 'Course was not saved to your library.', 'error')
          setStep(2)
          return
        }
        setCourseReviewId(courseId)
        setStep(4)
        const n = j.module_count ?? 0
        pushToast(`Hatch course ready with ${n} draft module${n === 1 ? '' : 's'}.`, 'success')
      },
      [pushToast],
    ),
    useCallback(
      (msg) => {
        setLibraryCourseJobId(null)
        clearLibraryCourseJob()
        setStep(2)
        pushToast(humanizeCourseGenerationError(msg), 'error')
      },
      [pushToast],
    ),
  )

  const createBlank = async () => {
    const res = await fetch('/api/modules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'New course', description: '', category: 'custom' }),
    })
    if (!res.ok) {
      pushToast('Could not create course.', 'error')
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
    setCourseReviewId(null)
    setLibraryCourseJobId(null)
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

  const runGenerateCourse = async () => {
    setCourseReviewId(null)
    setJobId(null)
    setGenerated(null)
    setLibraryCourseJobId(null)
    setLibCourseProgress({ pct: 2, label: 'Starting job…', checklistIndex: 0 })
    setStep(3)
    const fd = new FormData()
    if (file) fd.set('file', file)
    fd.set('pasted_text', paste)
    fd.set('extract_goals', JSON.stringify(goals))
    fd.set('audience', JSON.stringify(aud))
    if (aud.length === 1) {
      const uploadAudToTag: Record<string, string> = {
        'New hires': 'new_hire',
        'Experienced reps': 'experienced',
        'Existing reps': 'existing',
        'Managers': 'manager',
        'All reps': 'all_reps',
      }
      const tag = uploadAudToTag[aud[0]]
      if (tag) fd.set('library_audience', tag)
    }
    fd.set('outcome', outcome)
    fd.set('format', format)
    const briefLines = [
      goals.length ? `Goals: ${goals.join('; ')}` : '',
      aud.length ? `Audience: ${aud.join('; ')}` : '',
      outcome.trim() ? `Outcome: ${outcome.trim()}` : '',
      `Delivery format: ${format}`,
    ].filter(Boolean)
    if (briefLines.length) fd.set('wizard_brief', briefLines.join('\n').slice(0, 12000))
    try {
      const ragSessionId = getOnboardingRagSessionId()
      if (ragSessionId) fd.set('rag_session_id', ragSessionId)
    } catch {
      /* optional */
    }
    const started = await postStartLibraryCourseJob(fd)
    if (started.error || !started.data?.job_id) {
      pushToast(started.error || 'Could not start course generation.', 'error')
      setStep(2)
      return
    }
    setLibraryCourseJobId(started.data.job_id)
    if (started.data.course_id) {
      saveLibraryCourseJob({
        jobId: started.data.job_id,
        courseId: started.data.course_id,
        startedAt: Date.now(),
      })
      window.dispatchEvent(new CustomEvent('library-modules-changed'))
    }
  }

  const patchStatus = async (status: 'draft' | 'live') => {
    if (!generated) return
    const res = await fetch(`/api/modules/${generated.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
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
            title="Upload a file , Hatch processes it"
            sub="PDF or Word (.docx)."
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
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-[color:var(--s4)]">
                <UploadIcon className="size-4 text-[color:var(--t2)]" />
              </span>
              <span className="text-[13px] font-medium text-[color:var(--t1)]">Drop a file or click to browse</span>
              <span className="mt-1 text-[11px] text-[color:var(--t3)]">PDF or DOCX · Max 6 MB</span>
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
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">Shape how Hatch uses your content</h2>
        <StepBar labels={[...uploadStepLabels]} current={2} />
        {method === 'file' && file ? (
          <InfoBanner>
            Hatch found {pageCount || '…'} pages in {file.name}. Adjust goals below.
          </InfoBanner>
        ) : (
          <InfoBanner>Hatch detected key sections in your pasted content.</InfoBanner>
        )}
        <SectionCard title="What should Hatch extract?" sub="Select all that apply.">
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
        <SectionCard
          title="Output shape"
          sub="One focused module, or a full course with several draft modules from the same material."
        >
          <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
            Company DNA unlocks the separate “From DNA” path at 40% overall health. Multi-module generation runs as a
            server job and creates a real Hatch draft course plus draft modules (outline + default lesson flow); you can
            refine blocks in Hatch admin.
          </p>
        </SectionCard>
        <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <button type="button" className="text-[12px] text-[color:var(--t2)]" onClick={() => setStep(1)}>
            ← Back
          </button>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={goals.length === 0 || aud.length === 0}
              className="rounded-md border border-[color:var(--line)] bg-[color:var(--s3)] px-4 py-2 text-[12px] font-semibold text-[color:var(--t1)] disabled:opacity-40"
              onClick={() => void runGenerate()}
            >
              Generate one module →
            </button>
            <button
              type="button"
              disabled={goals.length === 0 || aud.length === 0}
              className="rounded-md bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
              onClick={() => void runGenerateCourse()}
            >
              Generate multi-module course →
            </button>
          </div>
        </div>
      </>
    )
  }

  if (step === 3) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Upload or build · Step 3</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">
          {libraryCourseJobId ? 'Building Hatch course…' : jobId ? 'Generating…' : 'Working…'}
        </h2>
        {libCourseProgress.label ? (
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">{libCourseProgress.label}</p>
        ) : null}
        <StepBar labels={[...uploadStepLabels]} current={3} />
        <div className="rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
          <div className="h-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div
              className="h-full bg-[color:var(--blue)] transition-all"
              style={{ width: `${libraryCourseJobId ? libCourseProgress.pct : jobId ? progress.pct : 8}%` }}
            />
          </div>
        </div>
        {libraryCourseJobId ? (
          <CourseBuildChecklist
            steps={LIBRARY_COURSE_BUILD_STEPS}
            activeStepIndex={libCourseProgress.checklistIndex}
          />
        ) : null}
        <div className="mt-3">
          <InfoBanner>
            {libraryCourseJobId
              ? 'This runs on the server. You can leave this page , when it finishes, open Hatch from the review step or from the admin course editor.'
              : jobId
                ? 'You can close this window , the module will appear in your Library as a draft when ready.'
                : 'Working…'}
          </InfoBanner>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          {jobId ? (
            <button type="button" className="text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]" onClick={onCloseWhileBuilding}>
              Close , notify me when done
            </button>
          ) : (
            <p className="max-w-[36ch] text-[11px] leading-snug text-[color:var(--t3)]">Stay on this page until generation finishes.</p>
          )}
          <span className="inline-flex items-center gap-2 rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px] text-[color:var(--t3)]">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Waiting…
          </span>
        </div>
      </>
    )
  }

  if (step === 4 && courseReviewId) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Upload or build · Review</p>
        <h2 className="mt-1 text-[17px] font-semibold text-[color:var(--t1)]">Review your course</h2>
        <StepBar labels={[...uploadStepLabels]} current={4} />
        <span className="mb-2 inline-block rounded-md bg-[color:var(--bt)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
          Multi-module course
        </span>
        <LibraryHatchCourseJobReviewPanel
          courseId={courseReviewId}
          onNavigateAway={() => void onFinishedCourse?.(courseReviewId)}
        />
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="rounded-md border border-[color:var(--line)] px-3 py-2 text-[12px] text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            onClick={() => {
              setCourseReviewId(null)
              setStep(1)
              setMethod(null)
              setLibraryCourseJobId(null)
              setJobId(null)
            }}
          >
            Create another
          </button>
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
