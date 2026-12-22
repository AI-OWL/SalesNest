'use client';

/**
 * Shared hook for LiveKit voice calls.
 * Mic and agent audio are handled by WebRTC — no manual sendAudio / ai-audio events.
 */

import { useCallback, useEffect, useRef } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';

export type UseLiveKitVoiceCallOptions = {
  sessionId: string | null;
  /** When true, agent waits for confirmPickup() before greeting (playground ringing). */
  ringing?: boolean;
  enabled?: boolean;
  onSessionSummary?: (summary: Record<string, unknown>) => void;
};

export function useLiveKitVoiceCall({
  sessionId,
  ringing = false,
  enabled = true,
  onSessionSummary,
}: UseLiveKitVoiceCallOptions) {
  const { getToken } = useAuthStore();
  const {
    callPhase,
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAISpeaking,
    isAIThinking,
    userSpeechActive,
    personaName,
    sessionSummary,
    sessionCallDirection,
    sessionTrainingCase,
    scenarioTitle,
    ambientSetting,
    situation,
    difficulty,
    customerMood,
    ambientEnabled,
    ambientLayers,
    ringtoneEnabled,
    setupHash,
    frustrationLevel,
    frustrationCallLost,
    connect,
    startRinging,
    confirmPickup,
    disconnect,
    endSession,
    sendInterrupt,
    reset,
  } = useVoiceSessionStore();

  const connectedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !sessionId) return;

    let cancelled = false;
    void (async () => {
      const token = await getToken();
      if (cancelled || !token) return;
      if (ringing) {
        startRinging(sessionId, token);
      } else {
        connect(sessionId, token);
      }
      connectedRef.current = true;
    })();

    return () => {
      cancelled = true;
      if (connectedRef.current) {
        disconnect();
        connectedRef.current = false;
      }
    };
  }, [enabled, sessionId, ringing, connect, startRinging, disconnect, getToken]);

  useEffect(() => {
    if (sessionSummary && onSessionSummary) {
      onSessionSummary(sessionSummary);
    }
  }, [sessionSummary, onSessionSummary]);

  const hangUp = useCallback(() => {
    endSession();
    disconnect();
  }, [endSession, disconnect]);

  return {
    callPhase,
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAISpeaking,
    isAIThinking,
    userSpeechActive,
    personaName,
    sessionCallDirection,
    sessionTrainingCase,
    scenarioTitle,
    ambientSetting,
    situation,
    difficulty,
    customerMood,
    ambientEnabled,
    ambientLayers,
    ringtoneEnabled,
    setupHash,
    frustrationLevel,
    frustrationCallLost,
    confirmPickup,
    hangUp,
    sendInterrupt,
    reset,
  };
}
