'use client';

/**
 * Training Session Page
 *
 * Immersive voice conversation UI with gamified design
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAudioRecorder, useAudioPlayback, useRingtone } from '@/lib/audio';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { useAuthStore } from '@/store/authStore';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Mic, MicOff, Phone, PhoneCall, Zap, Sparkles, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function TrainingSessionPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;

  // Zustand store
  const {
    isConnected,
    isConnecting,
    connectionError,
    isRinging,
    isWsReady,
    isAIThinking,
    isAISpeaking,
    personaName,
    sessionSummary,
    prospectHungUp,
    connect,
    startRinging,
    confirmPickup,
    disconnect,
    sendAudio,
    sendInterrupt,
    endSession,
  } = useVoiceSessionStore();

  // Debug: Log session summary changes
  useEffect(() => {
    console.log('[Session] sessionSummary changed:', sessionSummary);
  }, [sessionSummary]);

  // Ringtone
  const { startRinging: startRingtone, stopRinging: stopRingtone } = useRingtone();

  // Local state
  const [isMuted, setIsMuted] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [sessionTime, setSessionTime] = useState(0);
  const [ringStartTime, setRingStartTime] = useState<number | null>(null);
  const [isEnding, setIsEnding] = useState(false);
  const bargeInCooldownRef = useRef(0);
  const pickupScheduledRef = useRef(false);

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
      bargeInCooldownRef.current = now + 600;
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

  // Connect to WebSocket when component mounts (with ringing phase)
  useEffect(() => {
    if (token && sessionId && !isConnected && !isConnecting && !isRinging) {
      startRinging(sessionId, token);
      startRingtone();
      setRingStartTime(Date.now());
      pickupScheduledRef.current = false;
    }

    return () => {
      stopRingtone();
      disconnect();
    };
  }, [token, sessionId]);

  // Auto-pickup after ringing + WS ready + minimum ring time
  useEffect(() => {
    if (!isRinging || !isWsReady || pickupScheduledRef.current) return;
    if (!ringStartTime) return;

    const elapsed = Date.now() - ringStartTime;
    const minRingMs = 3000; // minimum 3 seconds of ringing

    const handlePickup = () => {
      pickupScheduledRef.current = true;
      stopRingtone();
      confirmPickup();
    };

    if (elapsed >= minRingMs) {
      // Already rang long enough, add small random delay for realism
      const delay = Math.random() * 2000;
      const timer = setTimeout(handlePickup, delay);
      return () => clearTimeout(timer);
    } else {
      // Wait remaining time + small random delay
      const remaining = minRingMs - elapsed + Math.random() * 2000;
      const timer = setTimeout(handlePickup, remaining);
      return () => clearTimeout(timer);
    }
  }, [isRinging, isWsReady, ringStartTime, stopRingtone, confirmPickup]);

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

  // Play iPhone call-end sound
  const hangupPlayedRef = useRef(false);
  const playHangupTone = useCallback(() => {
    if (hangupPlayedRef.current) return;
    hangupPlayedRef.current = true;
    try {
      const audio = new Audio('/call-end.mp3');
      audio.volume = 0.5;
      audio.play().catch(() => {});
    } catch {
      // Audio may not be available
    }
  }, []);

  // Handle prospect hangup — show hangup screen, play tone, then redirect after delay
  useEffect(() => {
    if (!prospectHungUp || !sessionSummary) return;
    stopRecording();
    clearQueue();
    playHangupTone();
    const timer = setTimeout(() => {
      router.push(`/training/${sessionId}/results`);
    }, 3000);
    return () => clearTimeout(timer);
  }, [prospectHungUp, sessionSummary, sessionId, router, stopRecording, clearQueue, playHangupTone]);

  // Handle session end — only redirect if the summary belongs to THIS session
  const storeSessionId = useVoiceSessionStore((s) => s.sessionId);
  useEffect(() => {
    if (prospectHungUp) return; // Handled by prospect hangup effect
    if (
      sessionSummary &&
      typeof sessionSummary === 'object' &&
      Object.keys(sessionSummary).length > 0 &&
      storeSessionId === sessionId
    ) {
      router.push(`/training/${sessionId}/results`);
    }
  }, [sessionSummary, storeSessionId, sessionId, router, prospectHungUp]);

  // Toggle mute
  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  // End session
  const handleEndSession = useCallback(() => {
    setIsEnding(true);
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

  // Show ringing state (playground flow)
  if (isRinging) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-8">
        {/* Pulsing phone icon with ring animations */}
        <div className="relative flex items-center justify-center">
          {/* Expanding ring animations */}
          <div className="absolute w-32 h-32 rounded-full border-2 border-primary/30 animate-ping" style={{ animationDuration: '2s' }} />
          <div className="absolute w-24 h-24 rounded-full border-2 border-primary/20 animate-ping" style={{ animationDuration: '2s', animationDelay: '0.5s' }} />

          {/* Phone icon */}
          <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center z-10">
            <PhoneCall className="w-10 h-10 text-primary animate-pulse" />
          </div>
        </div>

        {/* Calling text */}
        <div className="text-center">
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Calling {personaName || 'Prospect'}...
          </h2>
          <p className="text-muted-foreground animate-pulse">Ringing...</p>
        </div>
      </div>
    );
  }

  // Show loading state (non-ringing connection)
  if (isConnecting && !isRinging) {
    return (
      <div className="min-h-screen  flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-20 h-20 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto" />
            <Zap className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Connecting...</h2>
          <p className="text-muted-foreground">Preparing your AI sales coach</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (connectionError) {
    return (
      <div className="min-h-screen  flex items-center justify-center p-4">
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

  // Show prospect hung up state
  if (prospectHungUp && sessionSummary) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-8">
        <div className="relative flex items-center justify-center">
          <div className="w-20 h-20 rounded-full bg-destructive/10 flex items-center justify-center">
            <Phone className="w-10 h-10 text-destructive" />
          </div>
        </div>
        <div className="text-center">
          <h2 className="text-2xl font-bold text-foreground mb-2">
            {personaName || 'Prospect'} hung up
          </h2>
          <p className="text-muted-foreground">Analyzing your call...</p>
        </div>
      </div>
    );
  }

  // Show analyzing state after ending call
  if (isEnding && !sessionSummary) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="w-20 h-20 border-4 border-primary/30 rounded-full animate-spin border-t-primary mx-auto" />
            <Sparkles className="w-8 h-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Analyzing your call...</h2>
          <p className="text-muted-foreground">Your performance is being evaluated</p>
        </div>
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
              <span className="w-2 h-2 bg-card rounded-full animate-pulse" />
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
            <div className="absolute -inset-3 rounded-full bg-cyan-700 animate-speaking-ring" />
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
            <AvatarFallback className="text-4xl md:text-5xl font-bold bg-cyan-700 text-white">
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
                <div className="flex items-center gap-[3px] h-6">
                  {[1, 2, 3, 4, 5].map((_, i) => (
                    <div
                      key={i}
                      className={cn(
                        "w-[3px] bg-primary rounded-full",
                        `animate-waveform-${i + 1}`
                      )}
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
