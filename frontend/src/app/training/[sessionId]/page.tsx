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
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Mic, MicOff, Phone, PhoneOff, Sparkles, ArrowLeft, Headphones } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api/authFetch';
import { postSessionPrepNote } from '@/features/analytics/api';
import { FrustrationMeter } from '@/components/session/FrustrationMeter';
import { LiveEmotionPanel } from '@/components/session/LiveEmotionPanel';

export default function TrainingSessionPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const sessionId = params.sessionId as string;
  const mode = searchParams.get('mode');

  // Zustand store
  const {
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAIThinking,
    isAISpeaking,
    personaName,
    sessionSummary,
    frustrationLevel,
    frustrationScore,
    frustrationDirection,
    frustrationCallLost,
    sessionCallDirection,
    sessionTrainingCase,
    liveUserEmotion,
    livePersonaEmotion,
    connect,
    disconnect,
    sendAudio,
    sendInterrupt,
    endSession,
  } = useVoiceSessionStore();

  // Local state
  const [isMuted, setIsMuted] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [sessionTime, setSessionTime] = useState(0);
  const [prepNote, setPrepNote] = useState<string | null>(null);
  const [prepLoading, setPrepLoading] = useState(false);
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

  useEffect(() => {
    if (!token || !sessionId) return;
    let cancelled = false;
    (async () => {
      setPrepLoading(true);
      try {
        const sRes = await api.get<{ metadata?: { scenario_title?: string } }>(
          `/api/training/sessions/${sessionId}`
        );
        const title =
          sRes.data?.metadata && typeof sRes.data.metadata.scenario_title === 'string'
            ? sRes.data.metadata.scenario_title
            : undefined;
        const pRes = await postSessionPrepNote(title ?? null);
        if (!cancelled && pRes.data?.note) setPrepNote(pRes.data.note);
      } catch {
        /* optional */
      } finally {
        if (!cancelled) setPrepLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, sessionId]);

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
    speechStartThreshold: 0.034,
    onAudioData: (base64Audio) => {
      if (!isMuted && isConnected && isWsReady) {
        // While bot audio is playing, skip uplink so room echo is not sent to VAD/STT.
        // Barge-in still works via onSpeechStart → sendInterrupt (client path).
        if (playbackBusyRef.current) {
          return;
        }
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

  // WebSocket: direct connect; store auto-sends pickup on `ready` for human_agent (no fake ring delay).
  useEffect(() => {
    if (token && sessionId) {
      connect(sessionId, token);
    }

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
      const dest = `/training/${sessionId}/results${mode ? `?mode=${encodeURIComponent(mode)}` : ''}`;
      router.push(dest);
    }
  }, [sessionSummary, sessionId, mode, router, disconnect]);

  // Toggle mute
  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  // End session
  const handleEndSession = useCallback(() => {
    stopRecording();
    clearQueue();
    endSession();
  }, [stopRecording, clearQueue, endSession]);

  // Get persona initial from name
  const getInitials = (name: string | null) => {
    if (!name) return 'AI';
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  // Format time
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Auth: wait for JWT before opening the socket
  if (!token) {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-20 h-20 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Signing in…</h2>
          <p className="text-muted-foreground">Preparing your practice session</p>
        </div>
      </div>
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
    const phaseDetail =
      !isConnected && isConnecting
        ? 'Opening a secure voice link to your practice prospect.'
        : isConnected && !isWsReady
          ? 'The voice agent is loading your scenario. You will join the call in a moment.'
          : 'Please wait…';
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-20 h-20 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto" />
            <Phone className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">{phaseLabel}</h2>
          <p className="text-muted-foreground mb-4 max-w-sm mx-auto">{phaseDetail}</p>
          {(prepLoading || prepNote) && (
            <div className="mx-auto mb-5 max-w-md rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                Before you start
              </p>
              {prepLoading ? (
                <p className="mt-2 text-sm text-muted-foreground">Loading a quick coach tip…</p>
              ) : (
                <p className="mt-2 text-sm text-foreground/90 leading-relaxed">{prepNote}</p>
              )}
            </div>
          )}
          <p className="text-sm text-muted-foreground max-w-xs mx-auto flex items-center justify-center gap-2">
            <Headphones className="w-4 h-4 shrink-0" />
            Headphones optional — moderate volume works best with built-in echo cancellation.
          </p>
        </div>
      </div>
    );
  }

  // Show error state
  if (connectionError) {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center p-4">
        <Card className="max-w-md w-full text-center">
          <CardContent className="pt-8 pb-6">
            <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">😢</span>
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">Connection Failed</h1>
            <p className="text-muted-foreground mb-6">{connectionError}</p>
            <Button onClick={() => router.push('/home')} variant="gradient">
              Return to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Main training UI
  return (
    <div className="min-h-screen bg-background flex flex-col not-italic font-sans antialiased">
      {/* Header */}
      <header className="p-4 flex justify-between items-center border-b border-border bg-surface">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push('/dashboard')}
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Exit
        </Button>

        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
          {sessionCallDirection && (
            <Badge variant="secondary" className="text-xs font-medium capitalize">
              {sessionCallDirection === 'inbound' ? '📞 Inbound call' : '📤 Outbound call'} · practice
            </Badge>
          )}
          {sessionTrainingCase && (
            <Badge
              variant="outline"
              className={`text-xs font-medium ${
                sessionTrainingCase === 'worst_case'
                  ? 'border-destructive/40 text-destructive'
                  : sessionTrainingCase === 'best_case'
                    ? 'border-emerald-600/40 text-emerald-700 dark:text-emerald-400'
                    : ''
              }`}
            >
              {sessionTrainingCase === 'worst_case'
                ? 'Worst case drill'
                : sessionTrainingCase === 'best_case'
                  ? 'Best case drill'
                  : 'Typical drill'}
            </Badge>
          )}
          {/* Timer */}
          <Badge variant="outline" className="text-sm font-mono">
            {formatTime(sessionTime)}
          </Badge>

          {/* Recording indicator */}
          <Badge
            variant={isRecording ? 'destructive' : 'secondary'}
            className="gap-2"
          >
            {isRecording && (
              <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
            )}
            {isRecording ? 'Live' : 'Ready'}
          </Badge>
        </div>

        <Button
          variant="destructive"
          size="sm"
          onClick={handleEndSession}
          className="gap-2"
        >
          <Phone className="w-4 h-4" />
          End Call
        </Button>
      </header>

      {/* Main content - Persona Avatar */}
      <div className="flex-1 flex flex-col items-center justify-center gap-8 px-4 py-8">
        <div className="w-full max-w-lg flex flex-col gap-2">
          <LiveEmotionPanel
            userEmotion={liveUserEmotion}
            personaEmotion={livePersonaEmotion}
            personaName={personaName ?? 'Prospect'}
          />
          <FrustrationMeter
            level={frustrationLevel}
            score={frustrationScore}
            direction={frustrationDirection}
            personaName={personaName ?? 'Prospect'}
          />
        </div>
        {frustrationCallLost && (
          <div
            className="flex w-full max-w-lg items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 animate-in fade-in duration-300"
            role="alert"
          >
            <PhoneOff className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
            <div>
              <p className="m-0 text-sm font-medium text-foreground">The prospect ended the call</p>
              <p className="m-0 mt-1 text-xs leading-snug text-muted-foreground">
                Their frustration reached a breaking point. See your report for what triggered it.
              </p>
            </div>
          </div>
        )}
        {/* Avatar with status rings */}
        <div className="relative">
          {/* Speaking animation ring */}
          {(isAISpeaking || isLocalPlaybackActive) && (
            <>
              <div className="absolute -inset-4 rounded-full bg-gradient-primary opacity-20 animate-ping" />
              <div className="absolute -inset-2 rounded-full bg-gradient-primary opacity-30 animate-pulse" />
            </>
          )}

          {/* Thinking ring */}
          {isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
            <div className="absolute -inset-2">
              <div className="w-full h-full rounded-full border-4 border-primary/50 animate-spin border-t-primary" />
            </div>
          )}

          {/* Avatar */}
          <Avatar className={cn(
            "w-40 h-40 md:w-52 md:h-52 border-4 shadow-elevated transition-all duration-300",
            isAISpeaking || isLocalPlaybackActive ? "border-primary shadow-glow" : "border-border"
          )}>
            <AvatarFallback className="text-4xl md:text-5xl font-bold bg-gradient-primary text-white">
              {getInitials(personaName)}
            </AvatarFallback>
          </Avatar>
        </div>

        {/* Persona name */}
        <div className="text-center">
          <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-3">
            {personaName || 'AI Sales Persona'}
          </h1>

          {/* Status indicator */}
          <div className="flex items-center justify-center gap-2">
            {isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
              <div className="flex items-center gap-2 text-primary">
                <div className="flex gap-1">
                  <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
                <span className="font-medium">Thinking...</span>
              </div>
            )}
            {(isAISpeaking || isLocalPlaybackActive) && (
              <div className="flex items-center gap-3 text-primary">
                <div className="flex items-end gap-0.5 h-6">
                  {[1, 2, 3, 4, 3].map((height, i) => (
                    <div
                      key={i}
                      className="w-1 bg-primary rounded-full animate-pulse"
                      style={{
                        height: `${height * 5}px`,
                        animationDelay: `${i * 100}ms`,
                      }}
                    />
                  ))}
                </div>
                <span className="font-medium">Speaking...</span>
              </div>
            )}
            {!isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Mic className="w-4 h-4" />
                <span className="font-medium">Listening to you...</span>
              </div>
            )}
          </div>
        </div>

        {/* Headphones note - reduce echo */}
        <p className="text-sm text-muted-foreground max-w-md text-center flex items-center justify-center gap-2 flex-wrap">
          <Headphones className="w-4 h-4 shrink-0" />
          Headphones are optional — keep speaker volume moderate so browser echo cancellation can separate your voice from the AI.
        </p>

        {/* Tip Card */}
        <Card className="max-w-md">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">Pro Tip:</span>{' '}
                  Speak naturally like you&apos;re on a real sales call. The AI will respond and challenge you just like a real prospect!
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Footer controls */}
      <div className="p-6 flex justify-center gap-4 border-t border-border bg-surface">
        <Button
          variant={isMuted ? 'destructive' : 'gradient'}
          size="icon-lg"
          onClick={toggleMute}
          className="rounded-full shadow-elevated"
        >
          {isMuted ? (
            <MicOff className="w-6 h-6" />
          ) : (
            <Mic className="w-6 h-6" />
          )}
        </Button>
      </div>
    </div>
  );
}
