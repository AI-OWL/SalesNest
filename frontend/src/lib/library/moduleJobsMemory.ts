/**
 * In-memory async job simulation for module creation flows (dev / prototype).
 * Replace with Redis/queue when wiring real LLM workers.
 */

import type { TrainingModule } from '@/types/module'
import { libraryCreateGenerated } from '@/lib/library/libraryMockStore'

export type JobStatusResponse =
  | {
      status: 'queued' | 'running'
      progress_pct: number
      current_step: number
      message?: string
    }
  | {
      status: 'complete'
      progress_pct: 100
      current_step: 5
      module: TrainingModule
    }
  | { status: 'failed'; error: string }

type JobRecord = {
  ticks: number
  source: 'dna' | 'wizard' | 'file'
  body: unknown
}

const jobs = new Map<string, JobRecord>()

export function createJobId(): string {
  return `job_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

export function registerJob(id: string, source: JobRecord['source'], body: unknown): void {
  jobs.set(id, { ticks: 0, source, body })
}

export function tickJob(id: string): JobStatusResponse | null {
  const j = jobs.get(id)
  if (!j) return null
  j.ticks += 1
  if (j.ticks < 4) {
    const pct = Math.min(92, 18 + j.ticks * 22)
    const step = Math.min(5, 1 + j.ticks)
    return { status: 'running', progress_pct: pct, current_step: step }
  }
  const generatedModule = libraryCreateGenerated({
    source: j.source,
    payload: j.body,
  })
  jobs.delete(id)
  return { status: 'complete', progress_pct: 100, current_step: 5, module: generatedModule }
}
