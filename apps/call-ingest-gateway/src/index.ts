import 'dotenv/config'
import http from 'node:http'
import express from 'express'
import { WebSocketServer, WebSocket } from 'ws'
import { config } from './config.js'
import { SessionRegistry } from './sessionRegistry.js'
import { postChunks, postSessionCompleted } from './apiClient.js'
import type { TranscriptChunk } from './types.js'

const app = express()
app.use(express.json({ limit: '2mb' }))

const registry = new SessionRegistry()

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', active_sessions: registry.size() })
})

app.post('/bridge/recall/:sessionKey', async (req, res) => {
  const sessionKey = req.params.sessionKey
  const session = registry.getByKey(sessionKey)
  if (!session) {
    res.status(404).json({ error: 'session_not_found' })
    return
  }
  const chunk = normalizeRecallPayload(req.body)
  if (chunk) {
    session.chunks.push(chunk)
    await postChunks(session.sessionId, [chunk])
  }
  res.json({ ok: true })
})

const server = http.createServer(app)
const wss = new WebSocketServer({ noServer: true })

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url || '', `http://${request.headers.host}`)
  if (!url.pathname.startsWith('/ingest/')) {
    socket.destroy()
    return
  }
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request)
  })
})

wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
  const url = new URL(req.url || '', `http://${req.headers.host}`)
  const sessionKey = url.pathname.split('/').pop()
  if (!sessionKey) {
    ws.close(4000, 'missing session key')
    return
  }

  const session = registry.ensure(sessionKey, sessionKey)
  session.ws = ws

  ws.on('message', async (data) => {
    try {
      const raw = JSON.parse(data.toString())
      const chunks = normalizeWsMessage(raw)
      if (!chunks.length) return
      session.chunks.push(...chunks)
      await postChunks(session.sessionId, chunks)
    } catch {
      // binary audio — Phase 2: Deepgram streaming
    }
  })

  ws.on('close', async () => {
    session.ws = undefined
    registry.remove(sessionKey)
    await postSessionCompleted({
      session_id: session.sessionId,
      gateway_session_key: sessionKey,
      chunk_count: session.chunks.length,
    })
  })
})

function normalizeRecallPayload(body: Record<string, unknown>): TranscriptChunk | null {
  const text =
    (body.text as string) ||
    (typeof body.data === 'object' && body.data && (body.data as Record<string, unknown>).text as string)
  if (!text || !String(text).trim()) return null
  return {
    speaker: String(body.speaker || 'unknown'),
    text: String(text).trim(),
    start_ms: body.start_ms as number | undefined,
    end_ms: body.end_ms as number | undefined,
    source: 'recall',
    is_final: body.is_final !== false,
  }
}

function normalizeWsMessage(raw: Record<string, unknown>): TranscriptChunk[] {
  if (raw.event === 'transcript' || raw.type === 'transcript') {
    const c = normalizeRecallPayload(raw)
    return c ? [c] : []
  }
  if (Array.isArray(raw.chunks)) {
    return raw.chunks as TranscriptChunk[]
  }
  const text = raw.transcript || raw.text
  if (text) {
    return [
      {
        speaker: String(raw.speaker || raw.track || 'unknown'),
        text: String(text).trim(),
        start_ms: raw.start_ms as number | undefined,
        end_ms: raw.end_ms as number | undefined,
        source: String(raw.source || 'websocket'),
        is_final: raw.is_final !== false,
      },
    ]
  }
  return []
}

server.listen(config.port, () => {
  console.log(`call-ingest-gateway listening on :${config.port}`)
  console.log(`API: ${config.apiBaseUrl}`)
})
