'use client';

/**
 * Training Session Page
 *
 * Immersive voice conversation UI with gamified design
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { useAudioRecorder, useAudioPlayback } from '@/lib/audio';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { MicPermissionPrompt, MicPermissionShell, VoiceSessionConnecting } from '@/features/training/components/MicPermissionPrompt';
import { PracticeCallSurface } from '@/features/training/components/PracticeCallSurface';

export default function TrainingSessionPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const sessionId = params.sessionId as string;
  const mode = searchParams.get('mode');
  const returnToParam = searchParams.get('return_to');
  const moduleIdParam = searchParams.get('module_id');

  // Zustand store
  const {
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAIThinking,
    isAISpeaking,
    userSpeechActive,
    personaName,
    sessionSummary,
    frustrationLevel,
    frustrationCallLost,
    sessionCallDirection,
    sessionTrainingCase,
    connect,
    disconnect,
    sendAudio,
    sendInterrupt,
    endSession,
  } = useVoiceSessionStore();

  // Local state
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const micLevelSmoothRef = useRef(0);
  /** Browser mic + playback unlock must happen on user gesture before joining the voice bot. */
  const [micPermission, setMicPermission] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [token, setToken] = useState<string | null>(null);
  const [sessionTime, setSessionTime] = useState(0);
  const [isEnding, setIsEnding] = useState(false);
  const sessionEndedRef = useRef(false);
  const bargeInCooldownRef = useRef(0);
  /** Ignore client barge-in right after local playback starts (speaker echo kills opening TTS). */
  const playbackBargeInGuardUntilRef = useRef(0);

  // Get token from auth store
  const { getToken } = useAuthStore();

  // Get token from Supabase auth
  useEffect(() => {
    const loadToken = async () => {
      const authToken = await getToken();
      setToken(authToken);
    };
    loadToken();
  }, [getToken]);

  // Session timer
  useEffect(() => {
    if (isConnected) {
      const interval = setInterval(() => {
        setSessionTime(prev => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isConnected]);

  // Audio playback (before recorder so barge-in can read playbackBusyRef + clearQueue)
  const {
    queueAudio,
    clearQueue,
    playbackBusyRef,
    isPlaying: isLocalPlaybackActive,
    error: playbackError,
    resumeAudioFromUserGesture,
  } = useAudioPlayback({
    onPlaybackStart: () => {
      playbackBargeInGuardUntilRef.current = Date.now() + 1300;
    },
    onPlaybackEnd: () => {},
  });

  const isMutedRef = useRef(isMuted);
  const isConnectedRef = useRef(isConnected);
  const isWsReadyRef = useRef(isWsReady);

  useEffect(() => {
    isMutedRef.current = isMuted;
    isConnectedRef.current = isConnected;
    isWsReadyRef.current = isWsReady;
  }, [isMuted, isConnected, isWsReady]);

  // Audio recording
  const {
    isRecording,
    startRecording,
    stopRecording,
    setInputEnabled,
    error: recordError,
  } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 48,
    speechStartThreshold: 0.048,
    onAudioData: (base64Audio) => {
      if (isMutedRef.current || !isConnectedRef.current || !isWsReadyRef.current) return;
      sendAudio(base64Audio);
    },
    onSpeechStart: (maxAmplitude) => {
      if (isMutedRef.current) return;
      if (Date.now() < playbackBargeInGuardUntilRef.current) return;
      // Interrupt while PCM is still queued/playing, not only when Zustand says "speaking"
      // (flag can clear between streamed sentences while audio is still playing).
      if (!isAISpeaking && !playbackBusyRef.current) return;
      // Speakerphone: echo often crosses the speech threshold — require a stronger peak to barge-in while AI audio is playing.
      if (playbackBusyRef.current && maxAmplitude < 0.082) return;
      const now = Date.now();
      if (now < bargeInCooldownRef.current) return;
      bargeInCooldownRef.current = now + 900;
      sendInterrupt();
      clearQueue();
    },
    onMicLevel: (raw) => {
      if (isMutedRef.current) return;
      const smoothed = micLevelSmoothRef.current * 0.62 + raw * 0.38;
      micLevelSmoothRef.current = smoothed;
      setMicLevel(smoothed);
    },
    onError: (error) => {
      console.error('Recording error:', error);
    },
  });

  useEffect(() => {
    if (!isRecording) return;
    setInputEnabled(!isMuted);
    if (isMuted) {
      micLevelSmoothRef.current = 0;
      setMicLevel(0);
    }
  }, [isMuted, isRecording, setInputEnabled]);

  useEffect(() => {
    if (!isConnected || isMuted) {
      micLevelSmoothRef.current = 0;
      setMicLevel(0);
    }
  }, [isConnected, isMuted]);

  const handleAllowMicrophoneAndJoin = useCallback(async () => {
    try {
      await resumeAudioFromUserGesture();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermission('granted');
    } catch {
      setMicPermission('denied');
    }
  }, [resumeAudioFromUserGesture]);

  // WebSocket only after mic unlock — prevents the bot speaking before "Allow & start".
  useEffect(() => {
    if (!token || !sessionId || micPermission !== 'granted') {
      return;
    }
    connect(sessionId, token);

    return () => {
      disconnect();
    };
  }, [token, sessionId, micPermission, connect, disconnect]);

  // Start mic only after the server has acknowledged the session (avoids echo during opening TTS setup).
  useEffect(() => {
    if (micPermission !== 'granted') return;
    if (isConnected && isWsReady && !isRecording) {
      startRecording();
    }
  }, [micPermission, isConnected, isWsReady, isRecording, startRecording]);

  // Handle incoming audio from AI
  useEffect(() => {
    if (micPermission !== 'granted') return;

    const handleAIAudio = (event: CustomEvent) => {
      const { data } = event.detail;
      queueAudio(data);
    };

    window.addEventListener('ai-audio', handleAIAudio as EventListener);
    return () => {
      window.removeEventListener('ai-audio', handleAIAudio as EventListener);
    };
  }, [micPermission, queueAudio]);

  // Barge-in: stop AI playback immediately when backend signals interruption
  useEffect(() => {
    const handleInterrupt = () => {
      clearQueue();
    };
    window.addEventListener('ai-interrupt', handleInterrupt as EventListener);
    return () => window.removeEventListener('ai-interrupt', handleInterrupt as EventListener);
  }, [clearQueue]);

  const navigateToResults = useCallback(() => {
    if (sessionEndedRef.current) return;
    sessionEndedRef.current = true;
    const qs = new URLSearchParams();
    if (mode) qs.set('mode', mode);
    if (returnToParam) qs.set('return_to', returnToParam);
    if (moduleIdParam) qs.set('module_id', moduleIdParam);
    const q = qs.toString();
    router.push(`/training/${sessionId}/results${q ? `?${q}` : ''}`);
  }, [sessionId, mode, returnToParam, moduleIdParam, router]);

  // Prospect hang-up: redirect once the server sends session summary (user-initiated end navigates immediately).
  useEffect(() => {
    if (!sessionSummary || typeof sessionSummary !== 'object' || Object.keys(sessionSummary).length === 0) {
      return;
    }
    if (sessionEndedRef.current) return;
    stopRecording();
    clearQueue();
    navigateToResults();
  }, [sessionSummary, stopRecording, clearQueue, navigateToResults]);

  // Toggle mute — disable mic track immediately so no audio uplinks before React re-renders.
  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      setInputEnabled(!next);
      if (next) {
        micLevelSmoothRef.current = 0;
        setMicLevel(0);
      }
      return next;
    });
  }, [setInputEnabled]);

  // End session — go straight to results so only one "Loading results" state appears.
  const handleEndSession = useCallback(() => {
    if (isEnding) return;
    setIsEnding(true);
    stopRecording();
    clearQueue();
    endSession();
    navigateToResults();
  }, [isEnding, stopRecording, clearQueue, endSession, navigateToResults]);

  // Auth: wait for JWT before opening the socket
  if (!token) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-20 h-20 border-4 rounded-full animate-spin mx-auto border-[color:var(--line2)] border-t-[color:var(--blue)]" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Signing in…</h2>
          <p className="text-muted-foreground">Preparing your practice session</p>
        </div>
      </div>
    );
  }

  if (micPermission === 'pending') {
    return (
      <MicPermissionShell>
        <MicPermissionPrompt
          state="pending"
          onAllow={handleAllowMicrophoneAndJoin}
          onBack={() => router.push('/training')}
          backLabel="Back to hub"
        />
      </MicPermissionShell>
    );
  }

  if (micPermission === 'denied') {
    return (
      <MicPermissionShell>
        <MicPermissionPrompt
          state="denied"
          onAllow={handleAllowMicrophoneAndJoin}
          onRetry={() => setMicPermission('pending')}
          onBack={() => router.push('/training')}
          backLabel="Back to hub"
        />
      </MicPermissionShell>
    );
  }

  if (!connectionError && (!isConnected || !isWsReady)) {
    const phaseLabel =
      !isConnected && isConnecting
        ? 'Connecting…'
        : isConnected && !isWsReady
          ? 'Almost ready…'
          : 'Connecting…';
    return <VoiceSessionConnecting label={phaseLabel} />;
  }

  if (connectionError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full text-center border-[color:var(--line2)] bg-[color:var(--s1)]">
          <CardContent className="pt-8 pb-6">
            <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">😢</span>
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">Connection Failed</h1>
            <p className="text-muted-foreground mb-6">{connectionError}</p>
            <Button onClick={() => router.push('/home')} className="bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]">
              Return to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <PracticeCallSurface
      personaName={personaName ?? 'Prospect'}
      sessionTime={sessionTime}
      sessionCallDirection={sessionCallDirection}
      sessionTrainingCase={sessionTrainingCase}
      frustrationLevel={frustrationLevel}
      frustrationCallLost={frustrationCallLost}
      userSpeechActive={userSpeechActive}
      isAIThinking={isAIThinking}
      isAISpeaking={isAISpeaking}
      isLocalPlaybackActive={isLocalPlaybackActive}
      isRecording={isRecording}
      isMuted={isMuted}
      isConnected={isConnected}
      isEnding={isEnding}
      micLevel={micLevel}
      onExit={() => router.push('/training')}
      onToggleMute={toggleMute}
      onEndCall={handleEndSession}
      exitLabel="Exit"
    />
  );
}
