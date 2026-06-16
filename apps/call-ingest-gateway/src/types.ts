export type TranscriptChunk = {
  speaker: string
  text: string
  start_ms?: number
  end_ms?: number
  confidence?: number
  source?: string
  is_final?: boolean
}

export type LiveSession = {
  sessionKey: string
  sessionId: string
  chunks: TranscriptChunk[]
  ws?: import('ws').WebSocket
}
