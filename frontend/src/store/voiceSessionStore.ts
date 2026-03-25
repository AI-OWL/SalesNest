/**
 * Voice Session Store (Zustand)
 *
 * Manages WebSocket connection state for voice training sessions
 */

import { create } from 'zustand';

export interface TranscriptEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface VoiceSessionState {
  // Connection state
  isConnected: boolean;
  isConnecting: boolean;
  connectionError: string | null;
  ws: WebSocket | null;

  // Ringing state (playground flow)
  isRinging: boolean;
  isWsReady: boolean;

  // Session info
  sessionId: string | null;
  personaName: string | null;

  // AI state
  isAIThinking: boolean;
  isAISpeaking: boolean;

  // Transcript (stored but not displayed during call)
  transcript: TranscriptEntry[];

  // Session summary (after completion)
  sessionSummary: any | null;

  // Prospect hangup state
  prospectHungUp: boolean;

  // Actions
  connect: (sessionId: string, token: string, requirePickup?: boolean) => void;
  startRinging: (sessionId: string, token: string) => void;
  confirmPickup: () => void;
  disconnect: () => void;
  sendAudio: (base64Audio: string) => void;
  sendInterrupt: () => void;
  endSession: () => void;
  sendPing: () => void;
  addTranscriptEntry: (entry: TranscriptEntry) => void;
  clearTranscript: () => void;
  setAIThinking: (thinking: boolean) => void;
  setAISpeaking: (speaking: boolean) => void;
  setPersonaName: (name: string) => void;
  reset: () => void;
}

// Prefer explicit WS base URL, otherwise derive from NEXT_PUBLIC_API_URL so deployed
// environments work even when NEXT_PUBLIC_WS_URL is not configured.
const WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
  (() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (apiUrl) {
      try {
        const u = new URL(apiUrl);
        const wsProto = u.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${wsProto}//${u.host}`;
      } catch {
        return 'ws://localhost:8000';
      }
    }
    return 'ws://localhost:8000';
  })();

/**
 * Voice engine selector.
 *
 * Set NEXT_PUBLIC_VOICE_ENGINE=human_agent in .env.local to route ALL voice
 * calls through the new human-parity voice agent instead of the original
 * OpenAI Realtime-based engine.
 *
 * "openai_realtime"  (default) → /api/training/voice/{sessionId}
 * "human_agent"                → /api/voice/agent/ws/{sessionId}
 */
// Default to the new human-parity voice agent since the legacy openai_realtime WS endpoint
// may not be present in all environments.
const VOICE_ENGINE = process.env.NEXT_PUBLIC_VOICE_ENGINE || 'human_agent';

function buildVoiceWsUrl(sessionId: string, requirePickup?: boolean): string {
  if (VOICE_ENGINE === 'human_agent') {
    const base = `${WS_BASE_URL}/api/voice/agent/ws/${sessionId}`;
    if (requirePickup) {
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}require_pickup=true`;
    }
    return base;
  }
  return `${WS_BASE_URL}/api/training/voice/${sessionId}`;
}

export const useVoiceSessionStore = create<VoiceSessionState>((set, get) => {
  // Internal (non-reactive) audio suppression window used to drop any trailing AI audio
  // after an interrupt/barge-in so playback halts immediately.
  let suppressAudioUntil = 0;
  const setSuppressWindow = (ms: number) => {
    suppressAudioUntil = Math.max(suppressAudioUntil, Date.now() + ms);
  };
  const shouldSuppressAudio = () => Date.now() < suppressAudioUntil;

  return ({
    // Initial state
    isConnected: false,
    isConnecting: false,
    connectionError: null,
    ws: null,
    isRinging: false,
    isWsReady: false,
    sessionId: null,
    personaName: null,
    isAIThinking: false,
    isAISpeaking: false,
    transcript: [],
    sessionSummary: null,
    prospectHungUp: false,

  /**
   * Connect to voice session WebSocket
   */
  connect: (sessionId: string, token: string, requirePickup = false) => {
    const state = get();

    // Don't reconnect if already connected or connecting to the SAME session
    if (state.sessionId === sessionId && state.ws && (state.isConnected || state.isConnecting)) {
      console.warn('Already connected or connecting to voice session');
      return;
    }

    // Close any existing connection first
    if (state.ws) {
      try {
        state.ws.close();
      } catch (e) {
        console.warn('Error closing existing connection:', e);
      }
    }

    // Reset state for new session
    set({
      isConnecting: true,
      connectionError: null,
      sessionId,
      sessionSummary: null,  // Clear previous session summary
      prospectHungUp: false,
      transcript: [],  // Clear previous transcript
      isAIThinking: false,
      isAISpeaking: false,
    });

    try {
      // Create WebSocket connection without token in URL (security improvement)
      // Token will be sent as first message after connection
      const wsUrl = buildVoiceWsUrl(sessionId, requirePickup);
      console.log('Creating WebSocket connection to:', wsUrl);
      const ws = new WebSocket(wsUrl);

      // Store ws reference immediately to handle React Strict Mode double-renders
      // This prevents race conditions where multiple WS instances compete
      set({ ws });

      // Store reference to heartbeat interval
      let heartbeatInterval: NodeJS.Timeout | null = null;

      ws.onopen = () => {
        console.log('WebSocket connected, sending authentication...');

        // Check if THIS ws is still the current one (handles Strict Mode double-effects)
        if (get().ws !== ws) {
          console.warn('Connection was superseded by a newer one, closing');
          ws.close();
          return;
        }

        // Send authentication token as first message
        ws.send(JSON.stringify({
          type: 'auth',
          token: token,
        }));

        // If ringing, defer isConnected until pickup
        if (!get().isRinging) {
          set({
            isConnected: true,
            isConnecting: false,
          });
        } else {
          set({ isConnecting: false });
        }

        // Start heartbeat
        heartbeatInterval = setInterval(() => {
          if (get().isConnected && get().ws === ws) {
            get().sendPing();
          } else {
            if (heartbeatInterval) clearInterval(heartbeatInterval);
          }
        }, 30000); // 30 seconds
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          switch (message.type) {
            case 'ready':
              console.log('Voice session ready:', message.message);
              if (message.persona_name) {
                set({ personaName: message.persona_name });
              }
              set({ isWsReady: true });
              break;

            case 'audio':
              // Drop any trailing audio during the suppression window (after interrupt/barge-in)
              // so playback halts instantly and we don't enqueue stale chunks.
              if (shouldSuppressAudio()) {
                break;
              }
              // Emit audio event for playback
              set({ isAISpeaking: true, isAIThinking: false });

              // Dispatch custom event with audio data
              const audioEvent = new CustomEvent('ai-audio', {
                detail: {
                  data: message.data, // base64 audio
                  metadata: message.metadata
                }
              });
              window.dispatchEvent(audioEvent);
              break;

            case 'transcript':
              // Add to transcript (hidden during call, shown after)
              get().addTranscriptEntry({
                role: message.role,
                content: message.data,
                timestamp: message.metadata?.timestamp || new Date().toISOString(),
              });

              // Update AI state
              if (message.role === 'assistant') {
                set({ isAISpeaking: true, isAIThinking: false });
              }
              break;

            case 'response_complete':
              // AI finished speaking
              set({ isAISpeaking: false, isAIThinking: false });
              break;

            case 'barge_in':
              // User started speaking while AI was speaking. Stop playback immediately.
              setSuppressWindow(900);
              set({ isAISpeaking: false, isAIThinking: true });
              window.dispatchEvent(new CustomEvent('ai-interrupt', { detail: { reason: 'barge_in' } }));
              break;

            case 'session_ended':
              console.log('Session ended:', message.data);
              if (message.data?.ended_by === 'prospect') {
                set({ prospectHungUp: true, sessionSummary: message.data });
              } else {
                set({ sessionSummary: message.data });
              }
              setSuppressWindow(400);
              window.dispatchEvent(new CustomEvent('ai-interrupt', { detail: { reason: 'session_ended' } }));
              // Close WS directly — don't call disconnect() which clears
              // sessionSummary. The redirect effect needs the summary to persist.
              ws.close();
              break;

            case 'error':
              console.error('WebSocket error:', message.message);
              set({ connectionError: message.message });
              break;

            case 'pong':
              // Heartbeat response
              break;

            default:
              console.warn('Unknown message type:', message.type);
          }
        } catch (err) {
          console.error('Failed to parse WebSocket message:', err);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        set({
          connectionError: 'WebSocket connection error',
          isConnecting: false,
        });
      };

      ws.onclose = (event) => {
        console.log('WebSocket closed:', event.code, event.reason);

        // Clear heartbeat on close
        if (heartbeatInterval) {
          clearInterval(heartbeatInterval);
          heartbeatInterval = null;
        }

        // Only update state if this is still the active websocket
        if (get().ws === ws) {
          const hadSessionEnded = !!get().sessionSummary;
          set({
            isConnected: false,
            isConnecting: false,
            isRinging: false,
            isWsReady: false,
            ws: null,
            isAIThinking: false,
            isAISpeaking: false,
            // Graceful end (e.g. idle timeout goodbye): clear error so UI doesn't show "disconnected" as failure
            connectionError: hadSessionEnded ? null : get().connectionError,
          });
        }
      };
    } catch (err) {
      console.error('Failed to create WebSocket:', err);
      set({
        connectionError: err instanceof Error ? err.message : 'Failed to connect',
        isConnecting: false,
      });
    }
  },

  /**
   * Start ringing phase (playground flow).
   * Sets isRinging, then connects WS in background.
   */
  startRinging: (sessionId: string, token: string) => {
    set({ isRinging: true, isWsReady: false, personaName: null });
    get().connect(sessionId, token, true);
  },

  /**
   * Confirm pickup — transitions from ringing to connected call.
   * Sends pickup message over WS so backend triggers AI greeting.
   */
  confirmPickup: () => {
    const { ws } = get();
    set({ isRinging: false, isConnected: true });
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'pickup' }));
    }
  },

  /**
   * Disconnect from voice session
   */
  disconnect: () => {
    const { ws } = get();

    if (ws) {
      ws.close();
    }

    // Always reset state, even if ws was already null (e.g. after session_ended)
    set({
      ws: null,
      isConnected: false,
      isRinging: false,
      isWsReady: false,
      isAIThinking: false,
      isAISpeaking: false,
      sessionSummary: null,
      prospectHungUp: false,
      sessionId: null,
    });
  },

  /**
   * Send audio chunk to backend
   */
  sendAudio: (base64Audio: string) => {
    const { ws, isConnected } = get();

    if (!ws || !isConnected || ws.readyState !== WebSocket.OPEN) {
      return;
    }

    try {
      ws.send(JSON.stringify({
        type: 'audio',
        data: base64Audio,
      }));
    } catch (err) {
      console.error('Error sending audio:', err);
    }
  },

  /**
   * Send interrupt signal (user wants to interrupt AI)
   */
  sendInterrupt: () => {
    const { ws, isConnected } = get();

    if (!ws || !isConnected) {
      return;
    }

    ws.send(JSON.stringify({
      type: 'interrupt',
    }));

    set({ isAISpeaking: false, isAIThinking: false });
    setSuppressWindow(900);  // Longer window to avoid dual answers / trailing AI audio after interrupt
    window.dispatchEvent(new CustomEvent('ai-interrupt', { detail: { reason: 'manual' } }));
  },

  /**
   * End training session
   */
  endSession: () => {
    const { ws, isConnected } = get();

    if (!ws || !isConnected) {
      return;
    }

    ws.send(JSON.stringify({
      type: 'end',
    }));
  },

  /**
   * Send ping for heartbeat
   */
  sendPing: () => {
    const { ws, isConnected } = get();

    if (!ws || !isConnected) {
      return;
    }

    ws.send(JSON.stringify({
      type: 'ping',
    }));
  },

  /**
   * Add transcript entry
   */
  addTranscriptEntry: (entry: TranscriptEntry) => {
    set((state) => ({
      transcript: [...state.transcript, entry],
    }));
  },

  /**
   * Clear transcript
   */
  clearTranscript: () => {
    set({ transcript: [] });
  },

  /**
   * Set AI thinking state
   */
  setAIThinking: (thinking: boolean) => {
    set({ isAIThinking: thinking });
  },

  /**
   * Set AI speaking state
   */
  setAISpeaking: (speaking: boolean) => {
    set({ isAISpeaking: speaking });
  },

  /**
   * Set persona name
   */
  setPersonaName: (name: string) => {
    set({ personaName: name });
  },

  reset: () => {
    const state = get();
    if (state.ws) {
      try {
        state.ws.close();
      } catch (_) { /* ignore */ }
    }
    set({
      isConnected: false,
      isConnecting: false,
      connectionError: null,
      ws: null,
      isRinging: false,
      isWsReady: false,
      sessionId: null,
      personaName: null,
      isAIThinking: false,
      isAISpeaking: false,
      transcript: [],
      sessionSummary: null,
      prospectHungUp: false,
    });
  },
  });
});
