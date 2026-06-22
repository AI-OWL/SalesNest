import type { LiveSession } from './types.js'

export class SessionRegistry {
  private sessions = new Map<string, LiveSession>()

  ensure(sessionKey: string, sessionId: string): LiveSession {
    let s = this.sessions.get(sessionKey)
    if (!s) {
      s = { sessionKey, sessionId, chunks: [] }
      this.sessions.set(sessionKey, s)
    }
    return s
  }

  getByKey(sessionKey: string): LiveSession | undefined {
    return this.sessions.get(sessionKey)
  }

  remove(sessionKey: string): void {
    this.sessions.delete(sessionKey)
  }

  size(): number {
    return this.sessions.size
  }
}
