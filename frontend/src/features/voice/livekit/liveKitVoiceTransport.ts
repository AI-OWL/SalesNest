/**
 * LiveKit WebRTC transport for SalesNest voice training.
 * Replaces the legacy WebSocket PCM pipeline (apps/api/app/voice/compat_router).
 */

import { createLogger, withError } from '@/lib/logging';
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import type { LiveKitTokenPayload } from '@/features/voice/livekit/fetchLiveKitToken';
import { startCallRecording, stopCallRecording } from '@/features/voice/livekit/callRecorder';

const log = createLogger('voice.livekit');

/** Must exceed worker cold-start + API config fetch (with retries). */
const AGENT_JOIN_TIMEOUT_MS = 45_000;

export const AGENT_JOIN_TIMEOUT_MESSAGE =
  'Voice agent did not join the call. The voice worker may be busy or offline — wait a moment and try again. If this keeps happening, check that the voice worker is running and VOICE_AGENT_INTERNAL_SECRET matches on API + voice-agent.';

export type LiveKitVoiceCallbacks = {
  onConnected?: (payload: LiveKitTokenPayload) => void;
  onDisconnected?: () => void;
  onError?: (message: string) => void;
  onAgentJoined?: () => void;
  onAgentSpeaking?: (speaking: boolean) => void;
  onUserSpeaking?: (speaking: boolean) => void;
  onTranscript?: (role: 'user' | 'assistant', text: string) => void;
  onCoachHint?: (turnIndex: number, content: string) => void;
  onFrustrationUpdate?: (level: number, callLost: boolean) => void;
  onCallEnded?: (reason: string, message?: string) => void;
  onAgentReady?: (info: {
    setup_hash?: string;
    selected_voice_id?: string;
    selected_voice_provider?: string;
  }) => void;
};

let activeRoom: Room | null = null;

export function getActiveLiveKitRoom(): Room | null {
  return activeRoom;
}

export async function connectLiveKitVoice(
  payload: LiveKitTokenPayload,
  callbacks: LiveKitVoiceCallbacks = {},
): Promise<Room> {
  await disconnectLiveKitVoice();

  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
  });
  activeRoom = room;
  let agentJoined = false;
  let agentJoinTimer: ReturnType<typeof setTimeout> | null = null;
  let resolveAgentJoined: (() => void) | null = null;
  let rejectAgentJoined: ((err: Error) => void) | null = null;

  const agentJoinedPromise = new Promise<void>((resolve, reject) => {
    resolveAgentJoined = resolve;
    rejectAgentJoined = reject;
  });

  const markAgentJoined = () => {
    if (agentJoined) return;
    agentJoined = true;
    if (agentJoinTimer) {
      clearTimeout(agentJoinTimer);
      agentJoinTimer = null;
    }
    resolveAgentJoined?.();
    callbacks.onAgentJoined?.();
  };

  const hasRemoteParticipant = () =>
    Array.from(room.remoteParticipants.values()).some((p) => !p.isLocal);

  room.on(RoomEvent.ParticipantConnected, (participant) => {
    if (!participant.isLocal) markAgentJoined();
  });

  room.on(RoomEvent.Connected, () => {
    log.info('livekit_connected', { room: payload.room_name });
    callbacks.onConnected?.(payload);
    if (hasRemoteParticipant()) markAgentJoined();
    agentJoinTimer = setTimeout(() => {
      if (!agentJoined) {
        log.error('livekit_agent_join_timeout', { room: payload.room_name });
        // Tear down immediately so the error UI cannot sit on top of a live
        // room where the agent joins late and keeps talking.
        void disconnectLiveKitVoice();
        const err = new Error(AGENT_JOIN_TIMEOUT_MESSAGE);
        rejectAgentJoined?.(err);
        callbacks.onError?.(AGENT_JOIN_TIMEOUT_MESSAGE);
      }
    }, AGENT_JOIN_TIMEOUT_MS);
  });

  room.on(RoomEvent.Disconnected, () => {
    if (agentJoinTimer) clearTimeout(agentJoinTimer);
    log.info('livekit_disconnected', { room: payload.room_name });
    callbacks.onDisconnected?.();
    if (activeRoom === room) activeRoom = null;
  });

  room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
    if (state === ConnectionState.Disconnected) {
      callbacks.onDisconnected?.();
    }
  });

  room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
    if (track.kind === Track.Kind.Audio && !participant.isLocal) {
      markAgentJoined();
      const el = track.attach();
      el.id = `livekit-agent-audio-${participant.identity}`;
      document.body.appendChild(el);
    }
  });

  room.on(RoomEvent.TrackUnsubscribed, (track, _pub, participant) => {
    if (track.kind === Track.Kind.Audio && !participant.isLocal) {
      track.detach().forEach((el) => el.remove());
      callbacks.onAgentSpeaking?.(false);
    }
  });

  // Meet-style active speaker: highlight whoever is actually talking.
  // Do not treat remote TrackSubscribed as "agent speaking" — the agent
  // keeps an audio track published for the whole call.
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    const localSpeaking = speakers.some((s) => s.isLocal);
    const agentSpeaking = speakers.some((s) => !s.isLocal);
    callbacks.onUserSpeaking?.(localSpeaking);
    callbacks.onAgentSpeaking?.(agentSpeaking);
  });

  room.on(RoomEvent.DataReceived, (payload: Uint8Array) => {
    try {
      const bytes = payload?.byteLength ? payload : null;
      if (!bytes) return;
      const text = new TextDecoder().decode(bytes);
      const msg = JSON.parse(text) as {
        type?: string;
        role?: string;
        content?: string;
        turn_index?: number;
        level?: number;
        call_lost?: boolean;
        reason?: string;
        message?: string;
        setup_hash?: string;
        selected_voice_id?: string;
        selected_voice_provider?: string;
      };
      if (msg.type === 'transcript' && msg.content) {
        const role = msg.role === 'user' ? 'user' : 'assistant';
        callbacks.onTranscript?.(role, msg.content);
      } else if (msg.type === 'coach_hint' && msg.content) {
        const turnIndex =
          typeof msg.turn_index === 'number' && Number.isFinite(msg.turn_index)
            ? msg.turn_index
            : 0;
        callbacks.onCoachHint?.(turnIndex, msg.content);
      } else if (msg.type === 'frustration_update') {
        const level =
          typeof msg.level === 'number' && Number.isFinite(msg.level) ? msg.level : 0;
        callbacks.onFrustrationUpdate?.(level, Boolean(msg.call_lost));
      } else if (msg.type === 'call_ended') {
        callbacks.onCallEnded?.(
          typeof msg.reason === 'string' ? msg.reason : 'customer_hung_up',
          typeof msg.message === 'string' ? msg.message : undefined,
        );
      } else if (msg.type === 'agent_ready') {
        markAgentJoined();
        callbacks.onAgentReady?.({
          setup_hash: typeof msg.setup_hash === 'string' ? msg.setup_hash : undefined,
          selected_voice_id:
            typeof msg.selected_voice_id === 'string' ? msg.selected_voice_id : undefined,
          selected_voice_provider:
            typeof msg.selected_voice_provider === 'string'
              ? msg.selected_voice_provider
              : undefined,
        });
      }
    } catch (err) {
      log.warn('livekit_data_received_skip', withError(err));
    }
  });

  try {
    await room.connect(payload.livekit_url, payload.token);
    await room.localParticipant.setMicrophoneEnabled(true);
    await agentJoinedPromise;
    if (activeRoom === room) startCallRecording(room, payload.session_id);
  } catch (err) {
    log.error('livekit_connect_failed', withError(err));
    if (agentJoinTimer) clearTimeout(agentJoinTimer);
    const message =
      err instanceof Error ? err.message : 'LiveKit connection failed';
    // Timeout path already called onError + disconnect.
    if (message !== AGENT_JOIN_TIMEOUT_MESSAGE) {
      callbacks.onError?.(message);
      void disconnectLiveKitVoice();
    }
    throw err instanceof Error ? err : new Error(message);
  }

  return room;
}

export async function disconnectLiveKitVoice(): Promise<void> {
  if (!activeRoom) return;
  void stopCallRecording();
  try {
    activeRoom.removeAllListeners();
    await activeRoom.disconnect();
  } catch (err) {
    log.warn('livekit_disconnect_error', withError(err));
  } finally {
    activeRoom = null;
  }
  document.querySelectorAll('[id^="livekit-agent-audio-"]').forEach((el) => el.remove());
}

export async function sendLiveKitPickup(): Promise<void> {
  if (!activeRoom) return;
  const data = new TextEncoder().encode(JSON.stringify({ type: 'pickup' }));
  await activeRoom.localParticipant.publishData(data, { reliable: true });
}

export async function endLiveKitVoice(): Promise<void> {
  await disconnectLiveKitVoice();
}

export async function setLiveKitMicrophoneEnabled(enabled: boolean): Promise<void> {
  const room = getActiveLiveKitRoom();
  if (!room) return;
  await room.localParticipant.setMicrophoneEnabled(enabled);
}
