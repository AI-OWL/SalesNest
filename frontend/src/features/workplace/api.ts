import type {
  CurriculumProposalDraft,
  IntelligenceResumeResponse,
  WorkplaceConnection,
  WorkplaceConnectionListResponse,
  WorkplaceIngestionJob,
  WorkplaceIntelligenceRun,
  WorkplaceIntelligenceRunListResponse,
  WorkplaceOAuthURLResponse,
  WorkplaceProviderId,
  WorkplaceProvidersResponse,
} from './types'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const WORKPLACE_API_BASE = `${API_BASE_URL}/api/workplace`

type RequestOptions = { token: string }

export async function getWorkplaceProviders(
  options: RequestOptions,
): Promise<WorkplaceProvidersResponse> {
  const response = await fetch(`${WORKPLACE_API_BASE}/providers`, {
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) throw new Error('Failed to fetch workplace providers')
  return response.json()
}

export async function getWorkplaceConnections(
  options: RequestOptions,
): Promise<WorkplaceConnectionListResponse> {
  const response = await fetch(`${WORKPLACE_API_BASE}/connections`, {
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) throw new Error('Failed to fetch workplace connections')
  return response.json()
}

export async function getWorkplaceOAuthURL(
  provider: WorkplaceProviderId,
  options: RequestOptions,
): Promise<WorkplaceOAuthURLResponse> {
  const response = await fetch(`${WORKPLACE_API_BASE}/connect/${provider}/url`, {
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.detail || `Failed to start ${provider} OAuth`)
  }
  return response.json()
}

export async function disconnectWorkplace(
  provider: WorkplaceProviderId,
  options: RequestOptions,
): Promise<void> {
  const response = await fetch(`${WORKPLACE_API_BASE}/connections/${provider}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) throw new Error(`Failed to disconnect ${provider}`)
}

export async function updateWorkplaceConnectionConfig(
  connectionId: string,
  body: {
    allowlisted_channels?: string[]
    allowlisted_labels?: string[]
    allowlisted_mail_folders?: string[]
    allowlisted_team_channels?: string[]
    sync_frequency_minutes?: number
  },
  options: RequestOptions,
): Promise<WorkplaceConnection> {
  const response = await fetch(`${WORKPLACE_API_BASE}/connections/${connectionId}/config`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error('Failed to update workplace connection config')
  return response.json()
}

export async function startWorkplaceSync(
  connectionId: string,
  options: RequestOptions & { mode?: string; days?: number },
): Promise<WorkplaceIngestionJob> {
  const response = await fetch(`${WORKPLACE_API_BASE}/connections/${connectionId}/sync`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      mode: options.mode ?? 'manual',
      days: options.days ?? 30,
    }),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.detail || 'Failed to start workplace sync')
  }
  return response.json()
}

export async function getWorkplaceIngestionJob(
  jobId: string,
  options: RequestOptions,
): Promise<WorkplaceIngestionJob> {
  const response = await fetch(`${WORKPLACE_API_BASE}/ingestion-jobs/${jobId}`, {
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) throw new Error('Failed to fetch ingestion job')
  return response.json()
}

export async function discoverWorkplaceAllowlist(
  connectionId: string,
  options: RequestOptions,
): Promise<{ provider: string; items: { id: string; name: string; meta?: string }[] }> {
  const response = await fetch(`${WORKPLACE_API_BASE}/connections/${connectionId}/discovery`, {
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) throw new Error('Failed to load discovery options')
  return response.json()
}

export async function listWorkplaceIntelligenceRuns(
  options: RequestOptions & { status?: string; limit?: number },
): Promise<WorkplaceIntelligenceRunListResponse> {
  const params = new URLSearchParams()
  if (options.status) params.set('status', options.status)
  if (options.limit) params.set('limit', String(options.limit))
  const qs = params.toString()
  const response = await fetch(
    `${WORKPLACE_API_BASE}/intelligence-runs${qs ? `?${qs}` : ''}`,
    {
      headers: {
        Authorization: `Bearer ${options.token}`,
        'Content-Type': 'application/json',
      },
    },
  )
  if (!response.ok) throw new Error('Failed to fetch workplace intelligence runs')
  return response.json()
}

export async function getWorkplaceIntelligenceRun(
  runId: string,
  options: RequestOptions,
): Promise<WorkplaceIntelligenceRun> {
  const response = await fetch(`${WORKPLACE_API_BASE}/intelligence-runs/${runId}`, {
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) throw new Error('Failed to fetch intelligence run')
  return response.json()
}

export async function resumeWorkplaceIntelligenceRun(
  threadId: string,
  body: {
    admin_decision: 'approved' | 'rejected' | 'modify'
    modified_curriculum_drafts?: CurriculumProposalDraft[]
  },
  options: RequestOptions,
): Promise<IntelligenceResumeResponse> {
  const response = await fetch(
    `${WORKPLACE_API_BASE}/intelligence-runs/${threadId}/resume`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${options.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  )
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.detail || 'Failed to resume intelligence run')
  }
  return response.json()
}

export async function pollWorkplaceIngestionJob(
  jobId: string,
  options: RequestOptions,
  onUpdate?: (job: WorkplaceIngestionJob) => void,
): Promise<WorkplaceIngestionJob> {
  const maxAttempts = 60
  for (let i = 0; i < maxAttempts; i++) {
    const job = await getWorkplaceIngestionJob(jobId, options)
    onUpdate?.(job)
    if (job.status === 'succeeded' || job.status === 'failed') return job
    await new Promise((r) => setTimeout(r, 2000))
  }
  throw new Error('Workplace sync timed out')
}
