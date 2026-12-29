'use client'

import { useCallback, useRef, useState } from 'react'
import { CoursePreview } from '@/features/course-generation/CoursePreview/CoursePreview'
import { CourseWizard } from '@/features/course-generation/CourseWizard/CourseWizard'
import { GenerationProgress } from '@/features/course-generation/GenerationProgress/GenerationProgress'
import { SyllabusReview } from '@/features/course-generation/SyllabusReview/SyllabusReview'
import { buildMockSyllabus, mockGenerationStream } from '@/features/course-generation/mockStream'
import {
  DEFAULT_COURSE_CONFIG,
  type CourseConfig,
  type GenerationEvent,
  type SyllabusOutline,
} from '@/features/course-generation/types'
import { authFetch, authSSE } from '@/lib/api/authFetch'

type Phase = 'wizard' | 'syllabus' | 'progress' | 'preview'

function toApiConfig(config: CourseConfig) {
  return {
    ...config,
    audience_custom: config.audience_custom || null,
    brand_name: config.brand_name || null,
    brand_notes: config.brand_notes || null,
    vehicle_query: config.vehicle_query || null,
  }
}

export function CourseGenerationStudio({ onClose }: { onClose?: () => void }) {
  const [config, setConfig] = useState<CourseConfig>(DEFAULT_COURSE_CONFIG)
  const [phase, setPhase] = useState<Phase>('wizard')
  const [outline, setOutline] = useState<SyllabusOutline | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [courseId, setCourseId] = useState<string | null>(null)
  const [events, setEvents] = useState<GenerationEvent[]>([])
  const [status, setStatus] = useState<'running' | 'complete' | 'error'>('running')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)

  const runDemo = useCallback(async (nextOutline: SyllabusOutline) => {
    const demoJob = `demo-${Date.now()}`
    setJobId(demoJob)
    setCourseId(null)
    setEvents([])
    setStatus('running')
    setPhase('progress')
    for await (const event of mockGenerationStream(config, nextOutline, demoJob, 'demo-course')) {
      setEvents((prev) => [...prev, event])
    }
    setStatus('complete')
    setPhase('preview')
  }, [config])

  const startLiveStream = useCallback(async (id: string, attempt = 0) => {
    setPhase('progress')
    setStatus('running')
    cancelRef.current = await authSSE(`/api/courses/${encodeURIComponent(id)}/stream`, {
      method: 'GET',
      onMessage: (raw) => {
        const event = raw as GenerationEvent
        setEvents((prev) => [...prev, event])
        if (event.type === 'course_complete') {
          setStatus('complete')
          if (event.course_id) setCourseId(event.course_id)
          setPhase('preview')
        }
        if (event.status === 'error' || event.type === 'error') {
          setStatus('error')
          setError(event.message || 'Generation failed')
        }
      },
      onError: (message) => {
        if (attempt < 1) {
          void startLiveStream(id, attempt + 1)
          return
        }
        setStatus('error')
        setError(message)
      },
    })
  }, [])

  async function generateSyllabus() {
    setBusy(true)
    setError(null)
    if (config.demo) {
      const next = buildMockSyllabus(config)
      setOutline(next)
      setBusy(false)
      if (config.require_syllabus_approval) setPhase('syllabus')
      else await runDemo(next)
      return
    }
    const res = await authFetch<{ job_id: string; course_id: string; outline: SyllabusOutline }>(
      '/api/courses/generate-syllabus',
      { method: 'POST', body: JSON.stringify(toApiConfig(config)), timeoutMs: 60_000 },
    )
    setBusy(false)
    if (res.error || !res.data?.job_id) {
      setError(res.error || 'Could not generate syllabus')
      return
    }
    setJobId(res.data.job_id)
    setCourseId(res.data.course_id)
    setOutline(res.data.outline)
    if (config.require_syllabus_approval) setPhase('syllabus')
    else await approveAndBuild(res.data.job_id, res.data.outline)
  }

  async function approveAndBuild(id = jobId, nextOutline = outline) {
    if (!nextOutline) return
    setBusy(true)
    setError(null)
    if (config.demo) {
      setBusy(false)
      await runDemo(nextOutline)
      return
    }
    if (!id) {
      setBusy(false)
      setError('Missing generation job')
      return
    }
    const res = await authFetch(`/api/courses/jobs/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ modules: nextOutline.modules }),
    })
    setBusy(false)
    if (res.error) {
      setError(res.error)
      return
    }
    setEvents([])
    await startLiveStream(id)
  }

  return (
    <div className="w-full py-4">
      {error ? <p className="mx-auto mb-3 max-w-3xl text-sn-sm text-[color:var(--r)]">{error}</p> : null}
      {phase === 'wizard' ? (
        <CourseWizard config={config} onChange={setConfig} onCancel={onClose} onSubmit={() => void generateSyllabus()} />
      ) : null}
      {phase === 'syllabus' && outline ? (
        <SyllabusReview outline={outline} onChange={setOutline} busy={busy} onApprove={() => void approveAndBuild()} />
      ) : null}
      {phase === 'progress' ? <GenerationProgress title={config.title} status={status} events={events} /> : null}
      {phase === 'preview' && outline ? <CoursePreview outline={outline} courseId={courseId} demo={config.demo} /> : null}
      {busy && phase === 'wizard' ? <p className="mt-3 text-center text-sn-sm text-[color:var(--t3)]">Generating syllabus…</p> : null}
    </div>
  )
}
