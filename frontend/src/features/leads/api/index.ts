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
const DEBUG_SSE_LOGS = process.env.NODE_ENV !== 'production'

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

interface FetchOptions {
  token: string
}

export async function getLeads(
  options: FetchOptions & {
    page?: number
    perPage?: number
    status?: EnrichmentStatus
  }
): Promise<LeadListResponse> {
  const { token, page = 1, perPage = 20, status } = options
  const params = new URLSearchParams({ page: String(page), per_page: String(perPage) })
  if (status) params.append('status', status)
  const response = await fetch(`${API_URL}/api/intelligence/leads?${params}`, {
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw new Error('Failed to fetch leads')
  return response.json()
}

export async function getLead(leadId: string, options: FetchOptions): Promise<Lead> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}`, {
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw new Error('Failed to fetch lead')
  return response.json()
}

export async function createLead(data: LeadCreate, options: FetchOptions): Promise<Lead> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/intelligence/leads`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error('Failed to create lead')
  return response.json()
}

export async function createLeadsBulk(
  leads: LeadCreate[],
  options: FetchOptions
): Promise<BulkLeadResponse> {
  const { token } = options
  const results: BulkLeadResponse = { created: 0, failed: 0, errors: [] }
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

export async function updateLead(
  leadId: string,
  data: Partial<LeadCreate>,
  options: FetchOptions
): Promise<Lead> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}`, {
    method: 'PATCH',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error('Failed to update lead')
  return response.json()
}

export async function deleteLead(leadId: string, options: FetchOptions): Promise<void> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${token}` },
  })
  if (!response.ok) throw new Error('Failed to delete lead')
}

export async function deleteLeadsBulk(
  leadIds: string[],
  options: FetchOptions
): Promise<{ deleted: number; failed: number; deletedIds: string[] }> {
  const deletedIds: string[] = []
  const results = { deleted: 0, failed: 0, deletedIds }
  for (const leadId of leadIds) {
    try {
      await deleteLead(leadId, options)
      results.deleted++
      deletedIds.push(leadId)
    } catch {
      results.failed++
    }
  }
  return results
}

export async function getScoutingReport(
  leadId: string,
  options: FetchOptions
): Promise<ScoutingReport> {
  const { token } = options
  const url = `${API_URL}/api/intelligence/leads/${leadId}/report`
  let lastError: Error | null = null
  const REPORT_ATTEMPTS = 5
  for (let attempt = 1; attempt <= REPORT_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      })
      if (response.ok) {
        return response.json()
      }
      if (response.status === 404) {
        throw new Error('No scouting report available. Run research first.')
      }
      lastError = new Error(`Failed to fetch scouting report (${response.status})`)
    } catch (e) {
      if (e instanceof Error && e.message.includes('No scouting report')) throw e
      lastError = e instanceof Error ? e : new Error(String(e))
    }
    if (attempt < REPORT_ATTEMPTS) await sleepMs(500 * attempt)
  }
  throw lastError ?? new Error('Failed to fetch scouting report')
}

export interface ResearchProgressEvent {
  type: string
  agent?: string
  message?: string
  data?: Record<string, unknown>
  timestamp?: string
}

/**
 * Start AI research on a lead and stream progress events.
 *
 * Built-in metrics collector — prints a summary to the browser console on completion.
 * Open DevTools > Console after each run to see the metrics block.
 */
export async function startResearch(
  leadId: string,
  options: FetchOptions & {
    mode?: 'light' | 'deep'
    onProgress?: (event: ResearchProgressEvent) => void
    onComplete?: (event: ResearchProgressEvent) => void
    onError?: (error: string) => void
  }
): Promise<void> {
  const { token, mode = 'light', onProgress, onComplete, onError } = options

  // --------------------------------------------------------------------------
  // Metrics collector
  // Tracks: time, confidence, all API call counts by agent and tool type
  // --------------------------------------------------------------------------
  const metrics = {
    leadId,
    mode,
    startTime: Date.now(),
    toolCalls: {} as Record<string, Record<string, number>>,
    totalExternalCalls: 0,  // search + view_page only
    confidence: 0,
  }

  function recordToolCall(agent: string, tool: string) {
    if (!metrics.toolCalls[agent]) metrics.toolCalls[agent] = {}
    metrics.toolCalls[agent][tool] = (metrics.toolCalls[agent][tool] || 0) + 1
    if (tool === 'search' || tool === 'view_page') metrics.totalExternalCalls++
  }

  function printMetrics() {
    const elapsed = (Date.now() - metrics.startTime) / 1000

    // Sum every tool call across every agent
    const totalAllCalls = Object.values(metrics.toolCalls)
      .flatMap(tools => Object.values(tools))
      .reduce((sum, count) => sum + count, 0)

    console.log('=== RESEARCH METRICS ===')
    console.log('Lead ID :', metrics.leadId)
    console.log('Mode    :', metrics.mode)
    console.log('---')
    console.log('Time            :', elapsed.toFixed(1) + 's')
    console.log('Confidence      :', (metrics.confidence * 100).toFixed(0) + '%')
    console.log('Total API calls :', totalAllCalls, '(all tool calls across all agents)')
    console.log('External calls  :', metrics.totalExternalCalls, '(search + view_page — real network requests)')
    console.log('---')
    console.log('Breakdown by agent:')
    for (const [agent, tools] of Object.entries(metrics.toolCalls)) {
      const agentTotal = Object.values(tools).reduce((s, c) => s + c, 0)
      const summary = Object.entries(tools).map(([t, c]) => t + 'x' + c).join(', ')
      console.log('  ' + agent + ' (' + agentTotal + ' calls):  ' + summary)
    }
    console.log('---')
  }
  // --------------------------------------------------------------------------

  const streamUrl = `${API_URL}/api/intelligence/leads/${leadId}/research`
  // HTTP/2 + reverse proxies sometimes reset the first long-lived stream (ERR_HTTP2_PROTOCOL_ERROR); retries usually succeed.
  const MAX_STREAM_ATTEMPTS = 5
  const streamRetryDelayMs = (attempt: number) => 600 * attempt

  for (let attempt = 1; attempt <= MAX_STREAM_ATTEMPTS; attempt++) {
    let sawComplete = false
    let sawServerError = false

    try {
      console.log('[API] Starting research fetch for lead:', leadId, 'attempt', attempt)

      const response = await fetch(streamUrl, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify({ mode }),
      })

      console.log('[API] Response status:', response.status, 'ok:', response.ok)

      if (!response.ok) {
        const errText = 'Failed to start research'
        if (attempt < MAX_STREAM_ATTEMPTS) {
          console.warn('[API]', errText, response.status, '— retrying')
          await sleepMs(streamRetryDelayMs(attempt))
          continue
        }
        onError?.(errText)
        throw new Error(errText)
      }

      const reader = response.body?.getReader()
      if (!reader) {
        const error = 'No response body'
        console.error('[API] No response body!')
        if (attempt < MAX_STREAM_ATTEMPTS) {
          await sleepMs(streamRetryDelayMs(attempt))
          continue
        }
        onError?.(error)
        throw new Error(error)
      }

      if (DEBUG_SSE_LOGS) {
        console.log('[API] Got reader, starting to read stream')
      }
      const decoder = new TextDecoder()
      let buffer = ''

      try {
        while (true) {
          if (DEBUG_SSE_LOGS) {
            console.log('[API] Waiting for next chunk...')
          }
          const { done, value } = await reader.read()
          if (DEBUG_SSE_LOGS) {
            console.log('[API] Chunk received, done:', done, 'value length:', value?.length)
          }

          if (done) {
            if (DEBUG_SSE_LOGS) {
              console.log('[API] Stream done')
            }
            break
          }

          buffer += decoder.decode(value, { stream: true })
          if (DEBUG_SSE_LOGS) {
            console.log('[API] Buffer now:', buffer.substring(0, 200))
          }

          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const rawData = JSON.parse(line.slice(6))
                const data: ResearchProgressEvent = {
                  type: rawData.event_type || rawData.type,
                  agent: rawData.agent_name || rawData.agent,
                  message: rawData.message,
                  data: rawData.data,
                  timestamp: rawData.timestamp,
                }
                if (DEBUG_SSE_LOGS) {
                  console.log('SSE event received:', data.type, data.message)
                }

                if (data.type === 'complete') {
                  if (DEBUG_SSE_LOGS) {
                    console.log('Research complete event received')
                  }
                  const rawConfidence =
                    rawData.data?.confidence ??
                    rawData.data?.confidence_score ??
                    rawData.confidence ??
                    rawData.confidence_score ??
                    rawData.data?.metrics?.confidence ??
                    rawData.data?.metrics?.confidence_score

                  if (typeof rawConfidence === 'number') {
                    metrics.confidence = rawConfidence
                  } else if (typeof rawConfidence === 'string') {
                    const parsed = Number.parseFloat(rawConfidence)
                    if (!Number.isNaN(parsed)) {
                      metrics.confidence = parsed > 1 ? parsed / 100 : parsed
                    }
                  }

                  if (metrics.confidence === 0) {
                    console.warn('[Metrics] Confidence is 0 — raw complete payload:', rawData)
                  }

                  printMetrics()
                  onComplete?.(data)
                  sawComplete = true
                } else if (data.type === 'error') {
                  if (DEBUG_SSE_LOGS) {
                    console.log('Research error event received:', data.message)
                  }
                  printMetrics()
                  onError?.(data.message || 'Research failed')
                  sawServerError = true
                } else {
                  if (DEBUG_SSE_LOGS) {
                    console.log('Research progress event:', data.type, data.agent, data.message)
                  }
                  if (data.type === 'tool_call' && data.agent && data.data?.toolName) {
                    recordToolCall(data.agent, data.data.toolName as string)
                  }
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

      if (sawComplete || sawServerError) {
        return
      }

      if (attempt < MAX_STREAM_ATTEMPTS) {
        console.warn('[API] Research stream closed before completion — retrying', attempt)
        await sleepMs(streamRetryDelayMs(attempt))
        continue
      }

      const err = 'Research ended before completion'
      onError?.(err)
      throw new Error(err)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Research stream failed'
      if (attempt < MAX_STREAM_ATTEMPTS) {
        console.warn('[API] Research attempt failed, retrying:', msg, e)
        await sleepMs(streamRetryDelayMs(attempt))
        continue
      }
      onError?.(msg)
      throw e instanceof Error ? e : new Error(msg)
    }
  }
}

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
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw new Error('Failed to get research status')
  return response.json()
}

export async function deleteScoutingReport(leadId: string, options: FetchOptions): Promise<void> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/intelligence/leads/${leadId}/report`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${token}` },
  })
  if (!response.ok) throw new Error('Failed to delete scouting report')
}

export async function getLeadPracticeGrades(
  leadId: string,
  options: FetchOptions
): Promise<any[]> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/scoring/leads/${leadId}/practice-grades`, {
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) {
    if (response.status === 404) return []
    throw new Error('Failed to fetch practice grades')
  }
  return response.json()
}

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
  const response = await fetch(`${API_URL}/api/personas/from-lead/${leadId}?${params}`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Failed to generate persona: ${errorText}`)
  }
  return response.json()
}

/** Lead Intelligence pipeline (org-scoped) */
export interface PipelineLeadRow {
  id: string
  first_name?: string | null
  last_name?: string | null
  source: string
  created_at: string | null
  enrichment_status: string
  ai_score?: number | null
  ai_urgency?: string | null
  priority?: string | null
  persona_name?: string | null
  persona_emoji?: string | null
  one_line_summary?: string | null
  estimated_annual_income?: string | null
  estimated_credit_tier?: string | null
  max_vehicle_price?: number | null
  top_vehicle_match?: string | null
}

export async function getLeadPipeline(
  options: FetchOptions & { limit?: number }
): Promise<{ leads: PipelineLeadRow[] }> {
  const { token, limit = 100 } = options
  const params = new URLSearchParams({ limit: String(limit) })
  const response = await fetch(`${API_URL}/api/leads/pipeline?${params}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw new Error('Failed to fetch lead pipeline')
  return response.json()
}

export async function getLeadPipelineStats(options: FetchOptions): Promise<{
  today_leads: number
  hot_leads: number
  avg_score: number
  response_minutes: number
  total_in_view: number
}> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/leads/pipeline/stats`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw new Error('Failed to fetch pipeline stats')
  return response.json()
}

export async function getLeadIntelligence(
  leadId: string,
  options: FetchOptions
): Promise<Record<string, unknown>> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/leads/${leadId}/intelligence`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw new Error('Failed to fetch lead intelligence')
  return response.json()
}