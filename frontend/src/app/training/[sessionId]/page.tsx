'use client';

/**
 * Training Session Page
 *
 * Immersive voice conversation UI with gamified design
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { useAudioRecorder, useAudioPlayback } from '@/lib/audio';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { useAuthStore } from '@/store/authStore';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Mic, MicOff, Phone, PhoneOff, Sparkles, ArrowLeft, Headphones } from 'lucide-react';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';

const CALL_BLUE = 'var(--blue)';
const callBlueRing = (opacity: number) =>
  `color-mix(in oklab, ${CALL_BLUE} ${opacity}%, transparent)`;

const FrustrationMeter = dynamic(
  () => import('@/components/session/FrustrationMeter').then((m) => m.FrustrationMeter),
  { ssr: false, loading: () => <div className="h-[88px] w-full max-w-lg rounded-xl bg-muted/25" /> },
);
const LiveEmotionPanel = dynamic(
  () => import('@/components/session/LiveEmotionPanel').then((m) => m.LiveEmotionPanel),
  { ssr: false, loading: () => <div className="h-[120px] w-full max-w-lg rounded-xl bg-muted/25" /> },
);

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

  // Get persona initial from name
  const getInitials = (name: string | null) => {
    if (!name) return 'H';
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
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-[color:var(--line2)] bg-[color:var(--s1)]">
          <CardContent className="pt-8 pb-6 space-y-4">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]">
              <Mic className="w-8 h-8 text-[color:var(--blue)]" aria-hidden />
            </div>
            <h2 className="text-xl font-semibold text-center text-foreground">Microphone for this call</h2>
            <p className="text-sm text-muted-foreground text-center leading-relaxed">
              SalesNest needs access to your microphone so the practice prospect can hear you. Your browser will ask
              for permission next — and we unlock speaker audio in the same step so the voice bot can greet you.
            </p>
            {(isConnecting || isConnected) && !isWsReady && (
              <p className="text-xs text-center text-[color:var(--blue)]" role="status">
                Preparing voice agent in the background…
              </p>
            )}
            <Button className="w-full bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]" size="lg" onClick={handleAllowMicrophoneAndJoin}>
              Allow microphone &amp; join call
            </Button>
            <p className="text-xs text-muted-foreground text-center flex items-start justify-center gap-2">
              <Headphones className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
              Headphones optional; moderate volume works best with echo cancellation.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (micPermission === 'denied') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-[color:var(--line2)] bg-[color:var(--s1)]">
          <CardContent className="pt-8 pb-6 space-y-4 text-center">
            <MicOff className="w-12 h-12 text-destructive mx-auto" aria-hidden />
            <h2 className="text-xl font-semibold text-foreground">Microphone blocked</h2>
            <p className="text-sm text-muted-foreground">
              Allow the microphone for this site in your browser settings, then try again.
            </p>
            <Button className="bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]" onClick={() => setMicPermission('pending')}>
              Try again
            </Button>
            <Button variant="ghost" onClick={() => router.push('/training')}>
              Back
            </Button>
          </CardContent>
        </Card>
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
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-20 h-20 border-4 rounded-full animate-spin mx-auto border-[color:var(--line2)] border-t-[color:var(--blue)]" />
            <Phone
              className="absolute top-1/2 left-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 animate-pulse text-[color:var(--blue)]"
              aria-hidden
            />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">{phaseLabel}</h2>
          <p className="text-muted-foreground mb-4 max-w-sm mx-auto">{phaseDetail}</p>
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
    <div className="relative flex min-h-screen flex-col bg-background font-sans antialiased not-italic">
      {isEnding && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[color:var(--bg)]"
          aria-live="polite"
          aria-busy="true"
        >
          <RouteMorphLoading label="Ending call…" variant="embedded" />
        </div>
      )}
      {/* Header */}
      <header className="flex items-center justify-between gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push('/training')}
          className="shrink-0 gap-2 rounded-full"
          disabled={isEnding}
        >
          <ArrowLeft className="h-4 w-4" />
          Exit
        </Button>

        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-2 sm:justify-end sm:gap-3">
          {sessionCallDirection && (
            <Badge variant="secondary" className="text-xs font-medium capitalize">
              {sessionCallDirection === 'inbound' ? '📞 Inbound call' : '📤 Outbound call'} · practice
            </Badge>
          )}
          {sessionTrainingCase && (
            <Badge
              variant="outline"
              className={cn(
                'text-xs font-medium',
                sessionTrainingCase === 'worst_case' &&
                  'border-[hsl(var(--destructive)/0.4)] text-[hsl(var(--destructive))]',
                sessionTrainingCase === 'best_case' &&
                  'border-[hsl(var(--success)/0.4)] text-[hsl(var(--success))]',
              )}
            >
              {sessionTrainingCase === 'worst_case'
                ? 'Worst case drill'
                : sessionTrainingCase === 'best_case'
                  ? 'Best case drill'
                  : 'Typical drill'}
            </Badge>
          )}
          <Badge variant="outline" className="font-mono text-sm tabular-nums">
            {formatTime(sessionTime)}
          </Badge>
          <Badge
            variant="secondary"
            className="gap-2 border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]"
          >
            {isRecording && (
              <span className="h-2 w-2 animate-pulse rounded-full bg-[color:var(--blue)]" />
            )}
            {isRecording ? 'Live' : 'Ready'}
          </Badge>
        </div>

        <div className="hidden w-[4.5rem] shrink-0 sm:block" aria-hidden />
      </header>

      {/* Main content - Persona Avatar */}
      <div className="relative flex flex-1 flex-col items-center justify-center gap-8 px-4 py-8">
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
              <div
                className="absolute -inset-4 animate-ping rounded-full opacity-25"
                style={{ background: callBlueRing(28) }}
              />
              <div
                className="absolute -inset-2 animate-pulse rounded-full opacity-35"
                style={{ background: callBlueRing(38) }}
              />
            </>
          )}

          {/* Thinking ring */}
          {isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
            <div className="absolute -inset-2">
              <div className="w-full h-full rounded-full border-4 animate-spin border-[color:var(--line2)] border-t-[color:var(--blue)]" />
            </div>
          )}

          {/* Avatar */}
          <Avatar className={cn(
            "w-40 h-40 md:w-52 md:h-52 border-4 shadow-elevated transition-all duration-300",
            isAISpeaking || isLocalPlaybackActive ? "border-[color:var(--blue)] shadow-[0_0_24px_color-mix(in_oklab,var(--blue)_35%,transparent)]" : "border-[color:var(--line2)]"
          )}>
            <AvatarFallback className="text-4xl md:text-5xl font-bold text-white bg-[color:var(--blue)]">
              {getInitials(personaName)}
            </AvatarFallback>
          </Avatar>
        </div>

        {/* Persona name */}
        <div className="text-center">
          <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-3">
            {personaName || 'Hatch Sales Persona'}
          </h1>

          {/* Status indicator */}
          <div className="flex items-center justify-center gap-2">
            {userSpeechActive && !isAISpeaking && !isLocalPlaybackActive && !isAIThinking && (
              <div className="flex items-center gap-2 text-[color:var(--blue)]">
                <Mic className="w-4 h-4 shrink-0" aria-hidden />
                <span className="font-medium">I&apos;m with you — take your time.</span>
              </div>
            )}
            {isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
              <div className="flex items-center gap-2 text-[color:var(--blue)]">
                <div className="flex gap-1">
                  <span
                    className="h-2 w-2 animate-bounce rounded-full bg-[color:var(--blue)]"
                    style={{ animationDelay: '0ms' }}
                  />
                  <span
                    className="h-2 w-2 animate-bounce rounded-full bg-[color:var(--blue)]"
                    style={{ animationDelay: '150ms' }}
                  />
                  <span
                    className="h-2 w-2 animate-bounce rounded-full bg-[color:var(--blue)]"
                    style={{ animationDelay: '300ms' }}
                  />
                </div>
                <span className="font-medium">Thinking...</span>
              </div>
            )}
            {(isAISpeaking || isLocalPlaybackActive) && (
              <div className="flex items-center gap-3 text-[color:var(--blue)]">
                <div className="flex h-6 items-end gap-0.5">
                  {[1, 2, 3, 4, 3].map((height, i) => (
                    <div
                      key={i}
                      className="w-1 animate-pulse rounded-full bg-[color:var(--blue)]"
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
            {!userSpeechActive && !isAIThinking && !isAISpeaking && !isLocalPlaybackActive && (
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
          Headphones are optional — keep speaker volume moderate so browser echo cancellation can separate your voice from Hatch.
        </p>

        {/* Tip Card */}
        <Card className="max-w-md border-[color:var(--line2)] bg-[color:var(--s1)]">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]">
                <Sparkles className="w-4 h-4 text-[color:var(--blue)]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">Pro Tip:</span>{' '}
                  Speak naturally like you&apos;re on a real sales call. Hatch will respond and challenge you just like a real prospect!
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Footer controls — mute and end call side by side */}
      <div className="flex items-center justify-center gap-4 border-t border-[color:var(--line2)] bg-[color:var(--s1)] p-6">
        <button
          type="button"
          onClick={toggleMute}
          disabled={!isConnected || isEnding}
          className={cn(
            'flex h-14 w-14 items-center justify-center rounded-full border-2 transition-all',
            isMuted
              ? 'border-amber-500/45 bg-amber-500/10 text-amber-200'
              : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:bg-[color:var(--s3)]',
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
