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

export type VoiceCallPhase = 'idle' | 'connecting' | 'ringing' | 'connected' | 'ended';

export interface VoiceSessionState {
  callPhase: VoiceCallPhase;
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
  situation: string | null;
  difficulty: string | null;
  customerPersonality: string | null;
  customerGender: string | null;
  customerMood: string | null;
  callScope: string | null;
  ambientEnabled: boolean;
  ambientLayers: string[];
  ringtoneEnabled: boolean;
  setupHash: string | null;
  selectedVoiceId: string | null;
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
  callPhase: 'idle' as VoiceCallPhase,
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
  situation: null as string | null,
  difficulty: null as string | null,
  customerPersonality: null as string | null,
  customerGender: null as string | null,
  customerMood: null as string | null,
  callScope: null as string | null,
  ambientEnabled: true,
  ambientLayers: [] as string[],
  ringtoneEnabled: true,
  setupHash: null as string | null,
  selectedVoiceId: null as string | null,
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

    const preserveIncomingRing = get().isRinging;
    void disconnectLiveKitVoice();
    set({
      ...initialCallState,
      callPhase: preserveIncomingRing ? 'ringing' : 'connecting',
      isRinging: preserveIncomingRing,
      isConnecting: true,
      sessionId,
    });

    void (async () => {
      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          if (get().sessionId !== sessionId) return;
          const deferGreeting = get().isRinging;
          const payload = await fetchLiveKitToken(sessionId, { deferGreeting });
          if (get().sessionId !== sessionId) return;
          set({
            callPhase: 'ringing',
            personaName: payload.persona_name ?? null,
            scenarioTitle: payload.scenario_title ?? null,
            ambientSetting: payload.ambient_setting ?? null,
            situation: payload.situation ?? payload.ambient_setting ?? null,
            difficulty: payload.difficulty ?? null,
            customerPersonality: payload.customer_personality ?? null,
            customerGender: payload.customer_gender ?? null,
            customerMood: payload.customer_mood ?? null,
            callScope: payload.call_scope ?? null,
            ambientEnabled: payload.ambient_enabled ?? true,
            ambientLayers: Array.isArray(payload.ambient_layers) ? payload.ambient_layers : [],
            ringtoneEnabled: payload.ringtone_enabled ?? true,
            setupHash: payload.setup_hash ?? null,
          });
          await connectLiveKitVoice(payload, {
            onConnected: (p) => {
              if (get().sessionId !== sessionId) {
                void disconnectLiveKitVoice();
                return;
              }
              const d = p.call_direction;
              const sessionCallDirection =
                d === 'inbound' || d === 'outbound' ? d : null;
              const tc = p.training_case;
              const sessionTrainingCase =
                tc === 'worst_case' || tc === 'typical' || tc === 'best_case' ? tc : null;
              // Stay in "ringing" until the remote customer audio track or agent_ready arrives.
              set({
                callPhase: 'ringing',
                personaName: p.persona_name ?? null,
                sessionCallDirection,
                sessionTrainingCase,
                scenarioTitle: p.scenario_title ?? null,
                ambientSetting: p.ambient_setting ?? null,
                situation: p.situation ?? p.ambient_setting ?? null,
                difficulty: p.difficulty ?? null,
                customerPersonality: p.customer_personality ?? null,
                customerGender: p.customer_gender ?? null,
                customerMood: p.customer_mood ?? null,
                callScope: p.call_scope ?? null,
                ambientEnabled: p.ambient_enabled ?? true,
                ambientLayers: Array.isArray(p.ambient_layers) ? p.ambient_layers : [],
                ringtoneEnabled: p.ringtone_enabled ?? true,
                setupHash: p.setup_hash ?? null,
                isWsReady: true,
                isConnecting: true,
              });
            },
            onDisconnected: () => {
              // Ignore disconnect from a failed join attempt we are about to retry.
              if (get().isConnecting && get().sessionId === sessionId) return;
              set({
                callPhase: 'ended',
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
                callPhase: 'ended',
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
                callPhase: get().isRinging ? 'ringing' : 'connected',
                connectionError: null,
                isWsReady: true,
                isConnecting: false,
                isConnected: !get().isRinging,
              }),
            onAgentReady: (info) =>
              set((prev) => ({
                callPhase: prev.isRinging ? 'ringing' : 'connected',
                connectionError: null,
                isWsReady: true,
                isConnecting: false,
                isConnected: !prev.isRinging,
                setupHash: info.setup_hash ?? prev.setupHash,
                selectedVoiceId: info.selected_voice_id ?? prev.selectedVoiceId,
              })),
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
            onFrustrationUpdate: (level, callLost) => {
              set((prev) => ({
                frustrationLevel: level,
                frustrationScore: level,
                frustrationDirection:
                  level > prev.frustrationLevel
                    ? 'up'
                    : level < prev.frustrationLevel
                      ? 'down'
                      : 'stable',
                frustrationCallLost: prev.frustrationCallLost || callLost,
              }));
            },
            onCallEnded: (reason, message) => {
              const irritated = reason === 'customer_hung_up_irritated';
              set({
                callPhase: 'ended',
                prospectHungUp: true,
                frustrationCallLost: irritated || get().frustrationCallLost,
                isAISpeaking: false,
                isAIThinking: false,
                userSpeechActive: false,
              });
              void disconnectLiveKitVoice();
              window.setTimeout(() => {
                if (get().sessionId !== sessionId) return;
                set({
                  callPhase: 'ended',
                  isConnected: false,
                  sessionSummary: {
                    ended_by: 'customer',
                    reason,
                    message: message ?? null,
                  },
                });
              }, 1400);
            },
          });
          return;
        } catch (err) {
          if (get().sessionId !== sessionId) return;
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
            set({ callPhase: 'ringing', isConnecting: true, connectionError: null, isWsReady: false });
            await new Promise((r) => setTimeout(r, 800));
            continue;
          }
          set({
            callPhase: 'ended',
            connectionError: message,
            isConnecting: false,
            isConnected: false,
            isRinging: false,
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
    set({ callPhase: 'connected', isRinging: false, isConnected: true });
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
    set({ callPhase: 'ended', isConnected: false, sessionSummary: { ended_by: 'user' } });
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
