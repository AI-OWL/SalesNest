import type { TrainingModule } from '@/types/module'
import { libraryCreateGenerated } from '@/lib/library/libraryMockStore'
import { createClient } from '@supabase/supabase-js'

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  console.log(`[moduleJobs] env check → url=${!!url} serviceKey=${!!key} keyLength=${key?.length ?? 0}`)
  if (!url || !key) throw new Error('[moduleJobs] Missing Supabase env vars')
  return createClient(url, key)
}

export type JobStatusResponse =
  | { status: 'queued' | 'running'; progress_pct: number; current_step: number; message?: string }
  | { status: 'complete'; progress_pct: 100; current_step: 5; module: TrainingModule }
  | { status: 'failed'; error: string }

export function createJobId(): string {
  const id = `job_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  console.log(`[moduleJobs] createJobId → ${id}`)
  return id
}

export async function registerJob(
  id: string,
  source: 'dna' | 'wizard' | 'file',
  body: unknown,
): Promise<void> {
  console.log(`[moduleJobs] registerJob START id=${id} source=${source}`)
  const sb = getAdminClient()
  const { error } = await sb.from('module_jobs').insert({
    id,
    source,
    status: 'queued',
    ticks: 0,
    progress_pct: 0,
    current_step: 1,
    body,
  })
  if (error) {
    console.error(`[moduleJobs] registerJob FAILED id=${id}`, error)
    throw new Error(`registerJob failed: ${error.message}`)
  }
  console.log(`[moduleJobs] registerJob OK id=${id}`)
}

export async function tickJob(id: string): Promise<JobStatusResponse | null> {
  console.log(`[moduleJobs] tickJob START id=${id}`)
  const sb = getAdminClient()

  const { data: job, error: fetchErr } = await sb
    .from('module_jobs')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchErr) {
    console.error(`[moduleJobs] tickJob FETCH ERROR id=${id}`, fetchErr)
    return null
  }
  if (!job) {
    console.warn(`[moduleJobs] tickJob NOT FOUND id=${id}`)
    return null
  }

  console.log(`[moduleJobs] tickJob FETCHED id=${id} status=${job.status} ticks=${job.ticks}`)

  if (job.status === 'complete') {
    console.log(`[moduleJobs] tickJob already COMPLETE id=${id}`)
    return { status: 'complete', progress_pct: 100, current_step: 5, module: job.module as TrainingModule }
  }
  if (job.status === 'failed') {
    console.log(`[moduleJobs] tickJob already FAILED id=${id} error=${job.error}`)
    return { status: 'failed', error: job.error ?? 'Unknown error' }
  }

  const newTicks = job.ticks + 1

  if (newTicks < 4) {
    const pct = Math.min(92, 18 + newTicks * 22)
    const step = Math.min(5, 1 + newTicks)
    console.log(`[moduleJobs] tickJob RUNNING id=${id} newTicks=${newTicks} pct=${pct} step=${step}`)
    const updateResult = await sb
      .from('module_jobs')
      .update({ ticks: newTicks, status: 'running', progress_pct: pct, current_step: step })
      .eq('id', id)
    console.log(`[moduleJobs] UPDATE RESULT:`, JSON.stringify(updateResult))
    return { status: 'running', progress_pct: pct, current_step: step }
  }

  console.log(`[moduleJobs] tickJob GENERATING module id=${id} source=${job.source}`)
  try {
    const generatedModule = libraryCreateGenerated({ source: job.source, payload: job.body })
    console.log(`[moduleJobs] tickJob GENERATED module id=${id} title="${generatedModule.title}"`)
    const { error: completeErr } = await sb
      .from('module_jobs')
      .update({ ticks: newTicks, status: 'complete', progress_pct: 100, current_step: 5, module: generatedModule })
      .eq('id', id)
    if (completeErr) console.error(`[moduleJobs] tickJob COMPLETE UPDATE ERROR id=${id}`, completeErr)
    else console.log(`[moduleJobs] tickJob marked COMPLETE in Supabase id=${id}`)
    return { status: 'complete', progress_pct: 100, current_step: 5, module: generatedModule }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Generation failed'
    console.error(`[moduleJobs] tickJob GENERATION THREW id=${id}`, err)
    await sb.from('module_jobs').update({ status: 'failed', error: msg }).eq('id', id)
    return { status: 'failed', error: msg }
  }
}