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
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Mic, MicOff, PhoneOff, ArrowLeft } from 'lucide-react';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { MicPermissionPrompt, MicPermissionShell, VoiceSessionConnecting } from '@/features/training/components/MicPermissionPrompt';
import {
  PracticePersonaCard,
  resolvePracticeCallStatus,
} from '@/features/training/components/PracticePersonaCard';
import { cn } from '@/lib/utils';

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

  // Audio recording
  const {
    isRecording,
    startRecording,
    stopRecording,
    error: recordError,
  } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 48,
    speechStartThreshold: 0.048,
    onAudioData: (base64Audio) => {
      if (!isMuted && isConnected && isWsReady) {
        // Always uplink mic audio: gating on playback blocked the server from hearing you
        // until the entire TTS queue finished (felt like ~30–60s+ latency). Echo is handled
        // by getUserMedia constraints + server VAD / barge-in (onSpeechStart → sendInterrupt).
        sendAudio(base64Audio);
      }
    },
    onSpeechStart: (maxAmplitude) => {
      if (isMuted) return;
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
    onError: (error) => {
      console.error('Recording error:', error);
    },
  });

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

  // WebSocket as soon as we have auth — overlaps with mic permission (faster "Almost ready").
  useEffect(() => {
    if (!token || !sessionId) {
      return;
    }
    connect(sessionId, token);

    return () => {
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- voice session: mount once per token+sessionId
  }, [token, sessionId]);

  // Start mic only after the server has acknowledged the session (avoids echo during opening TTS setup).
  useEffect(() => {
    if (isConnected && isWsReady && !isRecording) {
      startRecording();
    }
  }, [isConnected, isWsReady, isRecording, startRecording]);

  // Handle incoming audio from AI
  useEffect(() => {
    const handleAIAudio = (event: CustomEvent) => {
      const { data } = event.detail;
      queueAudio(data);
    };

    window.addEventListener('ai-audio', handleAIAudio as EventListener);
    return () => {
      window.removeEventListener('ai-audio', handleAIAudio as EventListener);
    };
  }, [queueAudio]);

  // Barge-in: stop AI playback immediately when backend signals interruption
  useEffect(() => {
    const handleInterrupt = () => {
      clearQueue();
    };
    window.addEventListener('ai-interrupt', handleInterrupt as EventListener);
    return () => window.removeEventListener('ai-interrupt', handleInterrupt as EventListener);
  }, [clearQueue]);

  // Handle session end → redirect to the results page (same as leads flow)
  useEffect(() => {
    if (sessionSummary && typeof sessionSummary === 'object' && Object.keys(sessionSummary).length > 0) {
      if (sessionEndedRef.current) return;
      sessionEndedRef.current = true;
      disconnect();
      const qs = new URLSearchParams();
      if (mode) qs.set('mode', mode);
      if (returnToParam) qs.set('return_to', returnToParam);
      if (moduleIdParam) qs.set('module_id', moduleIdParam);
      const q = qs.toString();
      const dest = `/training/${sessionId}/results${q ? `?${q}` : ''}`;
      router.push(dest);
    }
  }, [sessionSummary, sessionId, mode, returnToParam, moduleIdParam, router, disconnect]);

  // Toggle mute
  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  // End session
  const handleEndSession = useCallback(() => {
    if (isEnding) return;
    setIsEnding(true);
    stopRecording();
    clearQueue();
    endSession();
  }, [isEnding, stopRecording, clearQueue, endSession]);

  // Format time
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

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
          preparing={(isConnecting || isConnected) && !isWsReady}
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

  // Connected to socket but server not ready yet — clearer than jumping straight into the call UI
  if (!connectionError && (!isConnected || !isWsReady)) {
    const phaseLabel =
      !isConnected && isConnecting
        ? 'Connecting…'
        : isConnected && !isWsReady
          ? 'Almost ready…'
          : 'Connecting…';
    return <VoiceSessionConnecting label={phaseLabel} />;
  }

  // Show error state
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

  // Main training UI
  return (
    <div className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-[color:var(--bg)] font-sans antialiased not-italic">
      {isEnding && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[color:var(--bg)]"
          aria-live="polite"
          aria-busy="true"
        >
          <RouteMorphLoading label="Ending call…" variant="embedded" />
        </div>
      )}

      {/* Header — fixed */}
      <header className="z-10 flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 sm:px-5">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push('/training')}
          className="shrink-0 gap-2 rounded-full text-[color:var(--t2)] hover:text-[color:var(--t1)]"
          disabled={isEnding}
        >
          <ArrowLeft className="h-4 w-4" />
          Exit
        </Button>

        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-1.5 sm:justify-end sm:gap-2">
          {sessionCallDirection && (
            <Badge
              variant="secondary"
              className="border border-[color:var(--line2)] bg-[color:var(--s3)] text-[10px] font-medium capitalize text-[color:var(--t1)] sm:text-xs"
            >
              {sessionCallDirection === 'inbound' ? 'Inbound' : 'Outbound'} · practice
            </Badge>
          )}
          {sessionTrainingCase && (
            <Badge
              variant="outline"
              className={cn(
                'hidden border-[color:var(--line2)] bg-[color:var(--s3)] text-[10px] sm:inline-flex sm:text-xs',
                sessionTrainingCase === 'worst_case' && 'border-red-500/30 text-red-300',
                sessionTrainingCase === 'best_case' && 'border-emerald-500/30 text-emerald-300',
                sessionTrainingCase !== 'worst_case' &&
                  sessionTrainingCase !== 'best_case' &&
                  'text-[color:var(--t2)]',
              )}
            >
              {sessionTrainingCase === 'worst_case'
                ? 'Worst case'
                : sessionTrainingCase === 'best_case'
                  ? 'Best case'
                  : 'Typical drill'}
            </Badge>
          )}
          <Badge
            variant="outline"
            className="border-[color:var(--line2)] bg-[color:var(--s3)] font-mono text-xs tabular-nums text-[color:var(--t1)]"
          >
            {formatTime(sessionTime)}
          </Badge>
          <Badge
            variant="secondary"
            className="gap-1.5 border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)]"
          >
            {isRecording && (
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[color:var(--blue)]" />
            )}
            {isRecording ? 'Live' : 'Ready'}
          </Badge>
        </div>

        <div className="hidden w-[4.5rem] shrink-0 sm:block" aria-hidden />
      </header>

      {/* Call body */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-28 pt-4 sm:pb-32">
        <div className="flex w-full max-w-[360px] flex-col items-center gap-4">
          <PracticePersonaCard
            variant="live"
            name={personaName ?? 'Prospect'}
            status={resolvePracticeCallStatus({
              userSpeechActive,
              isAIThinking,
              isAISpeaking,
              isLocalPlaybackActive,
            })}
            frustrationLevel={frustrationLevel}
            active={isAISpeaking || isLocalPlaybackActive}
            thinking={isAIThinking && !isAISpeaking && !isLocalPlaybackActive}
          />

          {frustrationCallLost ? (
            <div
              className="flex w-full items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 animate-in fade-in duration-300"
              role="alert"
            >
              <PhoneOff className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden />
              <p className="m-0 text-[13px] leading-snug text-[color:var(--t2)]">
                The prospect ended the call. Check your report for details.
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* Footer controls — fixed */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-4 border-t border-[color:var(--line2)] bg-[color:var(--s2)]/95 px-6 py-5 backdrop-blur-sm">
        <button
          type="button"
          onClick={toggleMute}
          disabled={!isConnected || isEnding}
          className={cn(
            'flex h-14 w-14 items-center justify-center rounded-full border-2 transition-all',
            isMuted
              ? 'border-amber-500/45 bg-amber-500/10 text-amber-200'
              : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] hover:bg-[color:var(--s4)]',
            (!isConnected || isEnding) && 'cursor-not-allowed opacity-40',
          )}
          aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {isMuted ? (
            <MicOff className="h-6 w-6" aria-hidden />
          ) : (
            <Mic className="h-6 w-6" aria-hidden />
          )}
        </button>

        <button
          type="button"
          onClick={handleEndSession}
          disabled={isEnding}
          className={cn(
            'flex h-14 w-14 items-center justify-center rounded-full transition-all',
            'bg-red-600 text-white shadow-[0_4px_16px_rgba(220,38,38,0.35)]',
            'hover:bg-red-500 active:scale-[0.98]',
            isEnding && 'cursor-wait opacity-90',
          )}
          aria-label="End call"
        >
          {isEnding ? (
            <Loader2 className="h-6 w-6 animate-spin text-white" aria-hidden />
          ) : (
            <PhoneOff className="h-6 w-6" aria-hidden />
          )}
        </button>
      </div>
    </div>
  );
}
