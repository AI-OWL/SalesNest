import { config } from './config.js'
import type { TranscriptChunk } from './types.js'

const headers = {
  'Content-Type': 'application/json',
  'X-Ingest-Key': config.ingestSecret,
}

export async function postChunks(sessionId: string, chunks: TranscriptChunk[]): Promise<void> {
  if (!chunks.length) return
  const url = `${config.apiBaseUrl}/api/call-capture/ingest/sessions/${sessionId}/chunks`
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ chunks }),
  })
  if (!res.ok) {
    console.error('postChunks failed', sessionId, await res.text())
  }
}

export async function postSessionCompleted(body: {
  session_id: string
  gateway_session_key?: string
  chunk_count?: number
}): Promise<void> {
  const url = `${config.apiBaseUrl}/api/call-capture/webhooks/gateway/session-completed`
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    console.error('session-completed failed', body.session_id, await res.text())
  }
}
