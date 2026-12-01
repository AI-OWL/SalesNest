/**
 * Voice Session Store — LiveKit WebRTC transport for training calls.
 */

import { createLogger, withError } from '@/lib/logging';
import { create } from 'zustand';
import { fetchLiveKitToken } from '@/features/voice/livekit/fetchLiveKitToken';
import {
  connectLiveKitVoice,
  disconnectLiveKitVoice,
  endLiveKitVoice,
  sendLiveKitPickup,
} from '@/features/voice/livekit/liveKitVoiceTransport';

const log = createLogger('voice.session');

export interface TranscriptEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface CoachHintEntry {
  turn_index: number;
  content: string;
  receivedAt: string;
}

export interface VoiceSessionState {
  isConnected: boolean;
  isConnecting: boolean;
  connectionError: string | null;
  /** Legacy field — always null (LiveKit uses WebRTC, not app WebSocket). */
  ws: WebSocket | null;
  isRinging: boolean;
  isWsReady: boolean;
  sessionId: string | null;
  personaName: string | null;
  isAIThinking: boolean;
  isAISpeaking: boolean;
  userSpeechActive: boolean;
  transcript: TranscriptEntry[];
  coachHints: CoachHintEntry[];
  sessionSummary: Record<string, unknown> | null;
  prospectHungUp: boolean;
  frustrationLevel: number;
  frustrationScore: number;
  frustrationDirection: 'up' | 'down' | 'stable';
  frustrationCallLost: boolean;
  sessionCallDirection: 'inbound' | 'outbound' | null;
  sessionTrainingCase: 'worst_case' | 'typical' | 'best_case' | null;
  scenarioTitle: string | null;
  ambientSetting: string | null;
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
  addCoachHint: (hint: Omit<CoachHintEntry, 'receivedAt'> & { receivedAt?: string }) => void;
  clearCoachHints: () => void;
  setAIThinking: (thinking: boolean) => void;
  setAISpeaking: (speaking: boolean) => void;
  setPersonaName: (name: string) => void;
  reset: () => void;
}

const initialCallState = {
  isConnected: false,
  isConnecting: false,
  connectionError: null as string | null,
  ws: null as WebSocket | null,
  isRinging: false,
  isWsReady: false,
  sessionId: null as string | null,
  personaName: null as string | null,
  isAIThinking: false,
  isAISpeaking: false,
  userSpeechActive: false,
  transcript: [] as TranscriptEntry[],
  coachHints: [] as CoachHintEntry[],
  sessionSummary: null as Record<string, unknown> | null,
  prospectHungUp: false,
  frustrationLevel: 0,
  frustrationScore: 0,
  frustrationDirection: 'stable' as const,
  frustrationCallLost: false,
  sessionCallDirection: null as VoiceSessionState['sessionCallDirection'],
  sessionTrainingCase: null as VoiceSessionState['sessionTrainingCase'],
  scenarioTitle: null as string | null,
  ambientSetting: null as string | null,
  liveUserEmotion: null,
  livePersonaEmotion: null,
};

export const useVoiceSessionStore = create<VoiceSessionState>((set, get) => ({
  ...initialCallState,

  connect: (sessionId: string, _token: string) => {
    const state = get();
    if (state.sessionId === sessionId && (state.isConnected || state.isConnecting)) {
      log.warn('already_connected', { sessionId });
      return;
    }

    void disconnectLiveKitVoice();
    set({
      ...initialCallState,
      isConnecting: true,
      sessionId,
    });

    void (async () => {
      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const deferGreeting = get().isRinging;
          const payload = await fetchLiveKitToken(sessionId, { deferGreeting });
          await connectLiveKitVoice(payload, {
            onConnected: (p) => {
              const d = p.call_direction;
              const sessionCallDirection =
                d === 'inbound' || d === 'outbound' ? d : null;
              const tc = p.training_case;
              const sessionTrainingCase =
                tc === 'worst_case' || tc === 'typical' || tc === 'best_case' ? tc : null;
              // Stay in "connecting" until the voice worker joins the room.
              set({
                personaName: p.persona_name ?? null,
                sessionCallDirection,
                sessionTrainingCase,
                scenarioTitle: p.scenario_title ?? null,
                ambientSetting: p.ambient_setting ?? null,
                isWsReady: true,
                isConnecting: true,
              });
            },
            onDisconnected: () => {
              // Ignore disconnect from a failed join attempt we are about to retry.
              if (get().isConnecting && get().sessionId === sessionId) return;
              set({
                isConnected: false,
                isConnecting: false,
                isRinging: false,
                isWsReady: false,
                isAIThinking: false,
                isAISpeaking: false,
                userSpeechActive: false,
              });
            },
            onError: (message) => {
              // Retryable agent-join failures are handled by the loop below.
              if (attempt < maxAttempts && /did not join/i.test(message)) {
                log.warn('livekit_agent_join_retry', { sessionId, attempt });
                return;
              }
              set({
                connectionError: message,
                isConnecting: false,
                isConnected: false,
                isRinging: false,
                isWsReady: false,
                isAISpeaking: false,
                isAIThinking: false,
                userSpeechActive: false,
              });
            },
            onAgentJoined: () =>
              set({
                connectionError: null,
                isWsReady: true,
                isConnecting: false,
                isConnected: !get().isRinging,
              }),
            onAgentSpeaking: (speaking) => set({ isAISpeaking: speaking, isAIThinking: false }),
            onUserSpeaking: (active) => set({ userSpeechActive: active }),
            onTranscript: (role, content) => {
              get().addTranscriptEntry({
                role,
                content,
                timestamp: new Date().toISOString(),
              });
              if (role === 'user') set({ isAIThinking: true });
            },
            onCoachHint: (turnIndex, content) => {
              get().addCoachHint({
                turn_index: turnIndex,
                content,
              });
            },
          });
          return;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed to connect';
          const canRetry = attempt < maxAttempts && /did not join/i.test(message);
          log.error('livekit_connect_failed', {
            ...withError(err),
            sessionId,
            attempt,
            canRetry,
          });
          await disconnectLiveKitVoice();
          if (canRetry) {
            set({ isConnecting: true, connectionError: null, isWsReady: false });
            await new Promise((r) => setTimeout(r, 800));
            continue;
          }
          set({
            connectionError: message,
            isConnecting: false,
            isConnected: false,
            isWsReady: false,
          });
          return;
        }
      }
    })();
  },

  startRinging: (sessionId: string, token: string) => {
    set({ isRinging: true, isWsReady: false, personaName: null });
    get().connect(sessionId, token);
  },

  confirmPickup: () => {
    set({ isRinging: false, isConnected: true });
    void sendLiveKitPickup();
  },

  disconnect: () => {
    void disconnectLiveKitVoice();
    set({ ...initialCallState });
  },

  sendAudio: () => {
    /* LiveKit publishes microphone via WebRTC. */
  },

  sendInterrupt: () => {
    set({ isAISpeaking: false, isAIThinking: false, userSpeechActive: false });
    window.dispatchEvent(new CustomEvent('ai-interrupt', { detail: { reason: 'manual' } }));
  },

  endSession: () => {
    void endLiveKitVoice();
    set({ isConnected: false, sessionSummary: { ended_by: 'user' } });
  },

  sendPing: () => {},

  addTranscriptEntry: (entry) => {
    set((state) => ({ transcript: [...state.transcript, entry] }));
  },

  clearTranscript: () => set({ transcript: [] }),

  addCoachHint: (hint) =>
    set((state) => ({
      coachHints: [
        ...state.coachHints,
        {
          turn_index: hint.turn_index,
          content: hint.content,
          receivedAt: hint.receivedAt ?? new Date().toISOString(),
        },
      ],
    })),

  clearCoachHints: () => set({ coachHints: [] }),

  setAIThinking: (thinking) => set({ isAIThinking: thinking }),

  setAISpeaking: (speaking) => set({ isAISpeaking: speaking }),

  setPersonaName: (name) => set({ personaName: name }),

  reset: () => {
    void disconnectLiveKitVoice();
    set({ ...initialCallState });
  },
}));
