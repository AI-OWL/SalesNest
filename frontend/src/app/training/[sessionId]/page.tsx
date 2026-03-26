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
import { Mic, MicOff, Phone, Sparkles, ArrowLeft, Headphones } from 'lucide-react';
import { cn } from '@/lib/utils';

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
    isRinging,
    isWsReady,
    connectionError,
    isAIThinking,
    isAISpeaking,
    personaName,
    sessionSummary,
    startRinging,
    confirmPickup,
    disconnect,
    sendAudio,
    sendInterrupt,
    endSession,
  } = useVoiceSessionStore();

  // Local state
  const [isMuted, setIsMuted] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [sessionTime, setSessionTime] = useState(0);
  const bargeInCooldownRef = useRef(0);
  const pickupFiredRef = useRef(false);
  const ringIntervalRef = useRef<number | null>(null);
  const ringAudioCtxRef = useRef<AudioContext | null>(null);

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

  // Audio recording
  const {
    isRecording,
    startRecording,
    stopRecording,
    error: recordError,
  } = useAudioRecorder({
    onAudioData: (base64Audio) => {
      if (!isMuted && isConnected) {
        sendAudio(base64Audio);
      }
    },
    onSpeechStart: () => {
      if (isMuted) return;
      if (!isAISpeaking) return;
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

  // Audio playback
  const {
    queueAudio,
    clearQueue,
    error: playbackError,
  } = useAudioPlayback({
    onPlaybackStart: () => {
      console.log('AI started speaking');
    },
    onPlaybackEnd: () => {
      console.log('AI finished speaking');
    },
  });

  // Ringing + WebSocket (defer pickup — same flow as lead CallLoadingModal)
  useEffect(() => {
    pickupFiredRef.current = false;
    if (token && sessionId) {
      startRinging(sessionId, token);
    }

    return () => {
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- voice session: mount once per token+sessionId
  }, [token, sessionId]);

  useEffect(() => {
    if (!isWsReady || pickupFiredRef.current) return;
    pickupFiredRef.current = true;
    const t = window.setTimeout(() => confirmPickup(), 1500);
    return () => window.clearTimeout(t);
  }, [isWsReady, confirmPickup]);

  const shouldRingSound = !isConnected && (isConnecting || isRinging);

  const stopRingSound = useCallback(() => {
    if (ringIntervalRef.current) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (ringAudioCtxRef.current) {
      ringAudioCtxRef.current.close().catch(() => {});
      ringAudioCtxRef.current = null;
    }
  }, []);

  const startRingSound = useCallback(async () => {
    if (ringIntervalRef.current) return;
    try {
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return;

      if (!ringAudioCtxRef.current) {
        ringAudioCtxRef.current = new AudioContextCtor();
      }
      await ringAudioCtxRef.current.resume();

      const playBeep = () => {
        const ctx = ringAudioCtxRef.current;
        if (!ctx) return;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const baseFreq = Math.random() > 0.5 ? 440 : 660;
        osc.frequency.value = baseFreq;
        const gain = ctx.createGain();
        gain.gain.value = 0.02;
        osc.connect(gain);
        gain.connect(ctx.destination);
        const now = ctx.currentTime;
        osc.start(now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.stop(now + 0.16);
      };

      playBeep();
      ringIntervalRef.current = window.setInterval(playBeep, 2000);
    } catch {
      /* autoplay policy may block until gesture */
    }
  }, []);

  useEffect(() => {
    if (!shouldRingSound) {
      stopRingSound();
      return;
    }
    void startRingSound();
    return () => stopRingSound();
  }, [shouldRingSound, startRingSound, stopRingSound]);

  // Start recording when connected
  useEffect(() => {
    if (isConnected && !isRecording) {
      startRecording();
    }
  }, [isConnected]);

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

  // Handle session end
  useEffect(() => {
    if (sessionSummary && typeof sessionSummary === 'object' && Object.keys(sessionSummary).length > 0) {
      const q = mode ? `?mode=${encodeURIComponent(mode)}` : '';
      router.push(`/training/${sessionId}/results${q}`);
    }
  }, [sessionSummary, sessionId, router, mode]);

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

  // Connecting / incoming call (pickup deferred until WS ready + short ring)
  if (!isConnected && (isConnecting || isRinging)) {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-20 h-20 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto" />
            <Phone className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            {isWsReady ? 'Incoming call…' : 'Connecting…'}
          </h2>
          <p className="text-muted-foreground mb-4">
            {isWsReady ? 'Your practice prospect is calling. Answer in a moment.' : 'Preparing your AI sales coach'}
          </p>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto flex items-center justify-center gap-2">
            <Headphones className="w-4 h-4 shrink-0" />
            For the cleanest result with no acoustic echo, use headphones so the mic doesn&apos;t hear the bot from the room.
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
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="p-4 flex justify-between items-center border-b border-border bg-surface">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push('/training')}
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Exit
        </Button>

        <div className="flex items-center gap-3">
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
        {/* Avatar with status rings */}
        <div className="relative">
          {/* Speaking animation ring */}
          {isAISpeaking && (
            <>
              <div className="absolute -inset-4 rounded-full bg-gradient-primary opacity-20 animate-ping" />
              <div className="absolute -inset-2 rounded-full bg-gradient-primary opacity-30 animate-pulse" />
            </>
          )}

          {/* Thinking ring */}
          {isAIThinking && !isAISpeaking && (
            <div className="absolute -inset-2">
              <div className="w-full h-full rounded-full border-4 border-primary/50 animate-spin border-t-primary" />
            </div>
          )}

          {/* Avatar */}
          <Avatar className={cn(
            "w-40 h-40 md:w-52 md:h-52 border-4 shadow-elevated transition-all duration-300",
            isAISpeaking ? "border-primary shadow-glow" : "border-border"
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
            {isAIThinking && !isAISpeaking && (
              <div className="flex items-center gap-2 text-primary">
                <div className="flex gap-1">
                  <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
                <span className="font-medium">Thinking...</span>
              </div>
            )}
            {isAISpeaking && (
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
            {!isAIThinking && !isAISpeaking && (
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
          For the cleanest result with no acoustic echo, use headphones so the mic doesn&apos;t hear the bot from the room.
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
