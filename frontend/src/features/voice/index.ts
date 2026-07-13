/**
 * SalesNest voice calls — LiveKit WebRTC only.
 *
 * All training / Hatch / placement calls use:
 *   voiceSessionStore → fetchLiveKitToken → apps/voice-agent worker
 *
 * Legacy WebSocket PCM pipeline has been removed.
 */

export { fetchLiveKitToken } from './livekit/fetchLiveKitToken';
export type { LiveKitTokenPayload } from './livekit/fetchLiveKitToken';
export {
  connectLiveKitVoice,
  disconnectLiveKitVoice,
  endLiveKitVoice,
  sendLiveKitPickup,
} from './livekit/liveKitVoiceTransport';
export { isLiveKitVoiceTransport } from './livekit/voiceTransport';
