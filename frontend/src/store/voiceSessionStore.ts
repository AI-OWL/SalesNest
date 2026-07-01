/**
 * Voice Session Store (Zustand)
 *
 * Manages WebSocket connection state for voice training sessions
 */

import { createLogger, withError } from '@/lib/logging';
import { create } from 'zustand';

const log = createLogger('voice.session');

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
  /** True after server `user_speech_started` until processing / dropped / user transcript (training WS). */
  userSpeechActive: boolean;

  // Transcript (stored but not displayed during call)
  transcript: TranscriptEntry[];

  // Session summary (after completion)
  sessionSummary: any | null;

  // Prospect hangup state
  prospectHungUp: boolean;

  /** Live frustration (human-agent voice sessions). */
  frustrationLevel: number;
  frustrationScore: number;
  frustrationDirection: 'up' | 'down' | 'stable';
  /** True after server sends `call_lost` or frustration disengagement end. */
  frustrationCallLost: boolean;

  /** From server `ready` — inbound vs outbound practice frame (human-agent only). */
  sessionCallDirection: 'inbound' | 'outbound' | null;

  /** From server `ready` — worst_case | typical | best_case (human-agent training). */
  sessionTrainingCase: 'worst_case' | 'typical' | 'best_case' | null;

  /** Live bi-directional emotion state. Updated every turn via `emotion_state`. */
  liveUserEmotion: {
    primary: string;
    secondary: string | null;
    valence: number;
    intensity: number;
    is_negative: boolean;
    is_recovering: boolean;
  } | null;
  livePersonaEmotion: {
    persona_state: string;
    user_emotion: string;
    user_valence: number;
    persona_valence: number;
    description: string;
  } | null;

  // Actions
  connect: (sessionId: string, token: string) => void;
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

/**
 * Browser WebSockets require ws: or wss: — never http(s):. Also avoid accidentally
 * pointing at the Next.js dev server (3000), which returns 404 for /api/voice/* .
 */
function normalizeHttpLikeToWs(raw: string): string {
  let u = raw.replace(/\/$/, '');
  if (u.startsWith('https://')) {
    return 'wss://' + u.slice('https://'.length);
  }
  if (u.startsWith('http://')) {
    return 'ws://' + u.slice('http://'.length);
  }
  if (u.startsWith('wss://') || u.startsWith('ws://')) {
    return u;
  }
  return `wss://${u}`;
}

function getVoiceWebSocketBaseUrl(): string {
  const wsEnv = process.env.NEXT_PUBLIC_WS_URL?.trim();
  if (wsEnv) {
    return normalizeHttpLikeToWs(wsEnv);
  }
  const apiEnv = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (apiEnv) {
    try {
      const parsed = new URL(
        apiEnv.startsWith('http://') || apiEnv.startsWith('https://')
          ? apiEnv
          : `https://${apiEnv}`,
      );
      const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      // Origin only — paths like /api break if we keep them as the WS "directory"
      return `${proto}//${parsed.host}`;
    } catch {
      return normalizeHttpLikeToWs(apiEnv);
    }
  }
  return 'ws://localhost:8000';
}

const WS_BASE_URL = getVoiceWebSocketBaseUrl();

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

function buildVoiceWsUrl(sessionId: string, requirePickup: boolean): string {
  const base = WS_BASE_URL.replace(/\/$/, '');
  const path =
    VOICE_ENGINE === 'human_agent'
      ? `/api/voice/agent/ws/${sessionId}`
      : `/api/training/voice/${sessionId}`;
  const url = new URL(path, `${base}/`);
  if (VOICE_ENGINE === 'human_agent' && requirePickup) {
    url.searchParams.set('require_pickup', 'true');
  }
  return url.toString();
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
    userSpeechActive: false,
    transcript: [],
    sessionSummary: null,
    prospectHungUp: false,
    frustrationLevel: 0,
    frustrationScore: 0,
    frustrationDirection: 'stable',
    frustrationCallLost: false,
    sessionCallDirection: null,
    sessionTrainingCase: null,
    liveUserEmotion: null,
    livePersonaEmotion: null,

  /**
   * Connect to voice session WebSocket
   */
  connect: (sessionId: string, token: string) => {
    const state = get();

    // Don't reconnect if already connected or connecting to the SAME session
    if (state.sessionId === sessionId && state.ws && (state.isConnected || state.isConnecting)) {
      log.warn('already_connected', { sessionId });
      return;
    }

    // Close any existing connection first
    if (state.ws) {
      try {
        state.ws.close();
      } catch (e) {
        log.warn('close_existing_ws_failed', withError(e));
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
      userSpeechActive: false,
      frustrationLevel: 0,
      frustrationScore: 0,
      frustrationDirection: 'stable',
      frustrationCallLost: false,
      sessionCallDirection: null,
      sessionTrainingCase: null,
      liveUserEmotion: null,
      livePersonaEmotion: null,
    });

    try {
      // Create WebSocket connection without token in URL (security improvement)
      // Token will be sent as first message after connection
      const wsUrl = buildVoiceWsUrl(sessionId, get().isRinging);
      log.info('ws_connecting', { wsUrl: wsUrl.replace(/\?.*$/, ''), sessionId });
      const ws = new WebSocket(wsUrl);

      // Store ws reference immediately to handle React Strict Mode double-renders
      // This prevents race conditions where multiple WS instances compete
      set({ ws });

      // Store reference to heartbeat interval
      let heartbeatInterval: NodeJS.Timeout | null = null;

      ws.onopen = () => {
        log.info('ws_open_send_auth', { sessionId });

        // Check if THIS ws is still the current one (handles Strict Mode double-effects)
        if (get().ws !== ws) {
          log.warn('ws_superseded_close');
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

        // Heartbeat while socket is open (including ringing before isConnected)
        heartbeatInterval = setInterval(() => {
          const st = get();
          if (st.ws !== ws || ws.readyState !== WebSocket.OPEN) {
            if (heartbeatInterval) clearInterval(heartbeatInterval);
            return;
          }
          get().sendPing();
        }, 30000);
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          switch (message.type) {
            case 'ready':
              log.info('server_ready', { message: message.message, sessionId });
              if (message.persona_name) {
                set({ personaName: message.persona_name });
              }
              {
                const d = message.call_direction;
                const sessionCallDirection =
                  d === 'inbound' || d === 'outbound' ? d : null;
                const tc = message.training_case;
                const sessionTrainingCase =
                  tc === 'worst_case' || tc === 'typical' || tc === 'best_case' ? tc : null;
                set({ isWsReady: true, sessionCallDirection, sessionTrainingCase });
              }
              // Human-agent (/api/voice/agent/ws) keeps call_live=false until pickup — audio is ignored until then.
              // Only the ringing modal calls confirmPickup(); direct connect() (training page, placement, etc.) did not.
              // Legacy openai_realtime only defers greeting for playground; do not auto-pickup there (avoid double greeting).
              if (VOICE_ENGINE === 'human_agent') {
                const st = get();
                if (!st.isRinging && st.ws === ws && ws.readyState === WebSocket.OPEN) {
                  ws.send(JSON.stringify({ type: 'pickup' }));
                }
              }
              break;

            case 'audio':
              // Drop any trailing audio during the suppression window (after interrupt/barge-in)
              // so playback halts instantly and we don't enqueue stale chunks.
              if (shouldSuppressAudio()) {
                break;
              }
              // Emit audio event for playback
              set({ isAISpeaking: true, isAIThinking: false, userSpeechActive: false });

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
                set({ isAISpeaking: true, isAIThinking: false, userSpeechActive: false });
              }
              if (message.role === 'user') {
                set({ userSpeechActive: false });
              }
              break;

            case 'response_complete':
              // AI finished speaking
              set({ isAISpeaking: false, isAIThinking: false });
              break;

            case 'barge_in':
              // User started speaking while AI was speaking. Stop playback immediately.
              setSuppressWindow(900);
              set({ isAISpeaking: false, isAIThinking: true, userSpeechActive: false });
              window.dispatchEvent(new CustomEvent('ai-interrupt', { detail: { reason: 'barge_in' } }));
              break;

            case 'frustration_update': {
              const dir = message.direction as string;
              set({
                frustrationLevel:
                  typeof message.level_value === 'number' ? message.level_value : get().frustrationLevel,
                frustrationScore:
                  typeof message.score === 'number' ? message.score : get().frustrationScore,
                frustrationDirection:
                  dir === 'up' || dir === 'down' ? dir : 'stable',
              });
              break;
            }

            case 'emotion_state':
              if (message.user_emotion) set({ liveUserEmotion: message.user_emotion });
              if (message.persona_emotion) set({ livePersonaEmotion: message.persona_emotion });
              break;

            /** Emotion arc timeline (persona mood shift) — same session as emotion_state, different payload. */
            case 'emotion_state_changed':
              break;

            /** Optional mic/emotion frame from server (e.g. analyser) — safe to ignore for training UI. */
            case 'emotion_update':
              break;

            /** Server may insert a thinking beat before LLM; no UI handler required. */
            case 'thinking_sound':
              break;

            case 'user_speech_started':
              set({ userSpeechActive: true });
              break;

            case 'agent_processing':
              set({ userSpeechActive: false, isAIThinking: true });
              break;

            case 'voice_listen_resume':
              set({ userSpeechActive: false });
              break;

            case 'call_lost':
              set({ frustrationCallLost: true });
              break;

            case 'session_ended':
              log.info('session_ended', { data: message.data, sessionId });
              if (message.data?.ended_by === 'prospect') {
                set({
                  prospectHungUp: true,
                  sessionSummary: message.data,
                  frustrationCallLost:
                    message.data?.reason === 'frustration_disengaged' ? true : get().frustrationCallLost,
                });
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
              log.error('ws_message_error', { message: message.message, sessionId });
              set({ connectionError: message.message });
              break;

            case 'pong':
              // Heartbeat response
              break;

            /** Dev / ops: per-turn latency breakdown (enable VOICE_SEND_TIMING_TO_CLIENT on backend). */
            case 'timing':
              log.debug('turn_timing', { message, sessionId });
              break;

            default:
              log.warn('unknown_ws_message_type', { type: message.type, sessionId });
          }
        } catch (err) {
          log.error('ws_message_parse_failed', { ...withError(err), sessionId });
        }
      };

      ws.onerror = (error) => {
        log.error('ws_transport_error', withError(error));
        set({
          connectionError:
            'WebSocket failed. Use ws:// or wss:// pointing at the API host (e.g. ws://localhost:8000), not the Next.js dev server — check NEXT_PUBLIC_WS_URL / NEXT_PUBLIC_API_URL.',
          isConnecting: false,
        });
      };

      ws.onclose = (event) => {
        log.info('ws_closed', { code: event.code, reason: event.reason, sessionId });

        // Clear heartbeat on close
        if (heartbeatInterval) {
          clearInterval(heartbeatInterval);
          heartbeatInterval = null;
        }

        // Only update state if this is still the active websocket
        if (get().ws === ws) {
          const hadSessionEnded = !!get().sessionSummary;
          const abnormalClose = event.code !== 1000 && event.code !== 1001;
          const closeError =
            hadSessionEnded
              ? null
              : get().connectionError ||
                (abnormalClose
                  ? 'Voice connection dropped. Please rejoin the call.'
                  : null);
          set({
            isConnected: false,
            isConnecting: false,
            isRinging: false,
            isWsReady: false,
            ws: null,
            isAIThinking: false,
            isAISpeaking: false,
            userSpeechActive: false,
            // Graceful end (e.g. idle timeout goodbye): clear error so UI doesn't show "disconnected" as failure
            connectionError: closeError,
          });
        }
      };
    } catch (err) {
      log.error('ws_create_failed', { ...withError(err), sessionId });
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
    get().connect(sessionId, token);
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
      userSpeechActive: false,
      sessionSummary: null,
      prospectHungUp: false,
      sessionId: null,
      frustrationLevel: 0,
      frustrationScore: 0,
      frustrationDirection: 'stable',
      frustrationCallLost: false,
      sessionCallDirection: null,
      sessionTrainingCase: null,
      liveUserEmotion: null,
      livePersonaEmotion: null,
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
      log.error('send_audio_failed', withError(err));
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

    set({ isAISpeaking: false, isAIThinking: false, userSpeechActive: false });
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
    const { ws } = get();
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return;
    }
    try {
      ws.send(
        JSON.stringify({
          type: 'ping',
        }),
      );
    } catch {
      /* ignore */
    }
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
      userSpeechActive: false,
      transcript: [],
      sessionSummary: null,
      prospectHungUp: false,
      frustrationLevel: 0,
      frustrationScore: 0,
      frustrationDirection: 'stable',
      frustrationCallLost: false,
      sessionCallDirection: null,
      sessionTrainingCase: null,
      liveUserEmotion: null,
      livePersonaEmotion: null,
    });
  },
  });
});
