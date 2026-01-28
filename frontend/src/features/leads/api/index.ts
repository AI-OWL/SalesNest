/**
 * Leads API Client
 *
 * Functions for interacting with the leads/intelligence API endpoints
 */

import type {
  Lead,
  LeadCreate,
  LeadListResponse,
  ScoutingReport,
  BulkLeadResponse,
  EnrichmentStatus
} from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface FetchOptions {
  token: string
}

/**
 * Get paginated list of leads
 */
export async function getLeads(
  options: FetchOptions & {
    page?: number
    perPage?: number
    status?: EnrichmentStatus
  }
): Promise<LeadListResponse> {
  const { token, page = 1, perPage = 20, status } = options

  const params = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  })

  if (status) {
    params.append('status', status)
  }

  const response = await fetch(`${API_URL}/api/intelligence/leads?${params}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch leads')
  }

  return response.json()
}

/**
 * Get a single lead by ID
 */
export async function getLead(
  leadId: string,
  options: FetchOptions
): Promise<Lead> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch lead')
  }

  return response.json()
}

/**
 * Create a new lead
 */
export async function createLead(
  data: LeadCreate,
  options: FetchOptions
): Promise<Lead> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/intelligence/leads`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    throw new Error('Failed to create lead')
  }

  return response.json()
}

/**
 * Create multiple leads from CSV import
 */
export async function createLeadsBulk(
  leads: LeadCreate[],
  options: FetchOptions
): Promise<BulkLeadResponse> {
  const { token } = options

  // Import leads one by one and track success/failure
  const results: BulkLeadResponse = {
    created: 0,
    failed: 0,
    errors: [],
  }

  for (let i = 0; i < leads.length; i++) {
    try {
      await createLead({ ...leads[i], source: 'csv_import' }, { token })
      results.created++
    } catch (error) {
      results.failed++
      results.errors.push({
        row: i + 1,
        error: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  }

  return results
}

/**
 * Update an existing lead
 */
export async function updateLead(
  leadId: string,
  data: Partial<LeadCreate>,
  options: FetchOptions
): Promise<Lead> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}`, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    throw new Error('Failed to update lead')
  }

  return response.json()
}

/**
 * Delete a lead
 */
export async function deleteLead(
  leadId: string,
  options: FetchOptions
): Promise<void> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Failed to delete lead')
  }
}

/**
 * Delete multiple leads
 */
export async function deleteLeadsBulk(
  leadIds: string[],
  options: FetchOptions
): Promise<{ deleted: number; failed: number }> {
  const results = { deleted: 0, failed: 0 }

  for (const leadId of leadIds) {
    try {
      await deleteLead(leadId, options)
      results.deleted++
    } catch {
      results.failed++
    }
  }

  return results
}

/**
 * Get the scouting report for a lead
 */
export async function getScoutingReport(
  leadId: string,
  options: FetchOptions
): Promise<ScoutingReport> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}/report`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('No scouting report available. Run research first.')
    }
    throw new Error('Failed to fetch scouting report')
  }

  return response.json()
}

/**
 * Research progress event from SSE stream
 */
export interface ResearchProgressEvent {
  type: string
  agent?: string
  message?: string
  data?: Record<string, unknown>
  timestamp?: string
}

/**
 * Start AI research on a lead and stream progress events
 *
 * @param leadId - The lead ID to research
 * @param options - Fetch options including token and callbacks
 * @returns Promise that resolves when research completes
 */
export async function startResearch(
  leadId: string,
  options: FetchOptions & {
    tier?: 'basic' | 'standard' | 'premium'
    onProgress?: (event: ResearchProgressEvent) => void
    onComplete?: (event: ResearchProgressEvent) => void
    onError?: (error: string) => void
  }
): Promise<void> {
  const { token, tier = 'standard', onProgress, onComplete, onError } = options

  console.log('[API] Starting research fetch for lead:', leadId)

  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}/research`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream',
    },
    body: JSON.stringify({ tier }),
  })

  console.log('[API] Response status:', response.status, 'ok:', response.ok)

  if (!response.ok) {
    const error = 'Failed to start research'
    onError?.(error)
    throw new Error(error)
  }

  // Read SSE stream
  console.log('[API] Response body:', response.body)
  const reader = response.body?.getReader()
  if (!reader) {
    const error = 'No response body'
    console.error('[API] No response body!')
    onError?.(error)
    throw new Error(error)
  }

  console.log('[API] Got reader, starting to read stream')
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      console.log('[API] Waiting for next chunk...')
      const { done, value } = await reader.read()
      console.log('[API] Chunk received, done:', done, 'value length:', value?.length)

      if (done) {
        console.log('[API] Stream done')
        break
      }

      buffer += decoder.decode(value, { stream: true })
      console.log('[API] Buffer now:', buffer.substring(0, 200))

      // Process complete SSE messages
      const lines = buffer.split('\n')
      buffer = lines.pop() || '' // Keep incomplete line in buffer

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const rawData = JSON.parse(line.slice(6))
            // Backend sends event_type, frontend expects type - normalize it
            const data: ResearchProgressEvent = {
              type: rawData.event_type || rawData.type,
              agent: rawData.agent_name || rawData.agent,
              message: rawData.message,
              data: rawData.data,
              timestamp: rawData.timestamp,
            }
            console.log('SSE event received:', data.type, data.message)

            // Call appropriate callback
            if (data.type === 'complete') {
              console.log('Research complete event received')
              onComplete?.(data)
            } else if (data.type === 'error') {
              console.log('Research error event received:', data.message)
              onError?.(data.message || 'Research failed')
            } else {
              console.log('Research progress event:', data.type, data.agent, data.message)
              onProgress?.(data)
            }
          } catch (e) {
            console.warn('Failed to parse SSE event:', line, e)
          }
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}

/**
 * Get research status for a lead
 */
export async function getResearchStatus(
  leadId: string,
  options: FetchOptions
): Promise<{
  lead_id: string
  status: EnrichmentStatus
  progress_percent: number
  current_agent?: string
  agents_completed: number
  agents_total: number
}> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}/research/status`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Failed to get research status')
  }

  return response.json()
}

/**
 * Delete scouting report to allow re-research
 */
export async function deleteScoutingReport(
  leadId: string,
  options: FetchOptions
): Promise<void> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}/report`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Failed to delete scouting report')
  }
}

/**
 * Get practice grades for a lead
 */
export async function getLeadPracticeGrades(
  leadId: string,
  options: FetchOptions
): Promise<any[]> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/scoring/leads/${leadId}/practice-grades`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    if (response.status === 404) {
      return [] // No practice sessions yet
    }
    throw new Error('Failed to fetch practice grades')
  }

  return response.json()
}

/**
 * Generate persona from lead using scouting report and Big 5 personality analysis
 * 
 * @param leadId - The lead ID to generate persona from
 * @param options - Options including token, whether to use scouting report, and LLM provider
 * @returns Generated persona with 16 personality type
 */
export async function generatePersonaFromLead(
  leadId: string,
  options: FetchOptions & {
    useScoutingReport?: boolean
    llmProvider?: 'openai' | 'gemini'
  }
): Promise<{
  id: string
  name: string
  personality_type_16: string
  persona_cluster: string
  big5_traits: {
    openness: number
    conscientiousness: number
    extraversion: number
    agreeableness: number
    neuroticism: number
  }
  system_prompt: string
  background: string
  tone: string
  objections: string[]
  source_lead_id: string
}> {
  const { token, useScoutingReport = true, llmProvider = 'openai' } = options

  const params = new URLSearchParams({
    use_scouting_report: String(useScoutingReport),
    llm_provider: llmProvider,
  })

  const response = await fetch(
    `${API_URL}/api/personas/from-lead/${leadId}?${params}`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    }
  )

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Failed to generate persona: ${errorText}`)
  }

  return response.json()
}