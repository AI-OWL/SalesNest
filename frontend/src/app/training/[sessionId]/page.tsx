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
import { api } from '@/lib/api/authFetch';
import { ScenarioReviewGate } from '@/components/training/ScenarioReviewGate';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Mic, MicOff, Phone, PhoneOff, Sparkles, ArrowLeft, Headphones } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FrustrationMeter } from '@/components/session/FrustrationMeter';
import { LiveEmotionPanel } from '@/components/session/LiveEmotionPanel';

type CallGatePhase = 'loading' | 'review' | 'live';

interface SessionMeta {
  scenario_title?: string;
  scenario_description?: string;
  user_role?: string;
  persona_role?: string;
  scenario_objectives?: string[];
  difficulty?: string;
}

interface TrainingSessionFetch {
  id: string;
  status: string;
  persona_name?: string | null;
  metadata?: SessionMeta | null;
}

function difficultyToLabel(d: string | undefined): string {
  const x = (d || '').toLowerCase();
  if (x === 'easy') return 'Beginner';
  if (x === 'hard') return 'Advanced';
  if (x === 'medium') return 'Intermediate';
  if (x === 'custom') return 'Custom';
  return 'Intermediate';
}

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
  const [callGate, setCallGate] = useState<CallGatePhase>(() =>
    mode === 'scenario-practice' || mode === 'ai-practice' ? 'loading' : 'live'
  );
  const [reviewPayload, setReviewPayload] = useState<{
    title: string;
    description: string;
    userRole: string;
    aiRole: string;
    difficultyLabel: string;
    objectives: string[];
  } | null>(null);
  const sessionEndedRef = useRef(false);
  const bargeInCooldownRef = useRef(0);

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

  // Scenario review gate (curated + AI practice only): no WebSocket until user confirms or timer ends.
  useEffect(() => {
    const reviewModes = new Set(['scenario-practice', 'ai-practice']);
    if (!sessionId || !token) return;

    if (!mode || !reviewModes.has(mode)) {
      setCallGate('live');
      return;
    }

    let cancelled = false;
    setCallGate('loading');

    (async () => {
      try {
        const res = await api.get<TrainingSessionFetch>(`/api/training/sessions/${sessionId}`);
        if (cancelled) return;
        if (res.error || !res.data) {
          setCallGate('live');
          return;
        }
        const s = res.data;
        if (s.status === 'completed') {
          setCallGate('live');
          return;
        }
        const tRes = await api.get<{ transcript?: unknown[] }>(
          `/api/training/sessions/${sessionId}/transcript`
        );
        if (cancelled) return;
        const transcript = Array.isArray(tRes.data?.transcript) ? tRes.data!.transcript! : [];
        if (transcript.length > 0) {
          setCallGate('live');
          return;
        }
        const meta = (s.metadata || {}) as SessionMeta;
        setReviewPayload({
          title: meta.scenario_title || 'Practice scenario',
          description: (meta.scenario_description || '').trim(),
          userRole: meta.user_role || 'Real estate professional (you)',
          aiRole: meta.persona_role || `Prospect — ${s.persona_name || 'AI persona'}`,
          difficultyLabel: difficultyToLabel(meta.difficulty),
          objectives: Array.isArray(meta.scenario_objectives) ? meta.scenario_objectives : [],
        });
        setCallGate('review');
      } catch {
        if (!cancelled) setCallGate('live');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [sessionId, token, mode]);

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
      if (!isMuted && isConnected && isWsReady) {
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

  // WebSocket: connect only after optional scenario review gate completes.
  useEffect(() => {
    if (token && sessionId && callGate === 'live') {
      connect(sessionId, token);
    }

    return () => {
      disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- voice session: gate + token+sessionId
  }, [token, sessionId, callGate]);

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

  if (callGate === 'loading') {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center px-4">
        <div className="text-center">
          <div className="relative mb-6">
            <div className="mx-auto h-20 w-20 animate-spin rounded-full border-4 border-primary/30 border-t-primary" />
          </div>
          <h2 className="mb-2 text-2xl font-bold text-foreground">Loading scenario…</h2>
          <p className="text-muted-foreground">One moment while we prepare your practice briefing.</p>
        </div>
      </div>
    );
  }

  if (callGate === 'review' && reviewPayload) {
    return (
      <ScenarioReviewGate
        title={reviewPayload.title}
        description={reviewPayload.description}
        userRole={reviewPayload.userRole}
        aiRole={reviewPayload.aiRole}
        difficultyLabel={reviewPayload.difficultyLabel}
        objectives={reviewPayload.objectives}
        onStart={() => setCallGate('live')}
        onCancel={() => router.push('/training')}
      />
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
    <div className="min-h-screen bg-background flex flex-col not-italic font-sans antialiased">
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

        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
          {sessionCallDirection && (
            <Badge variant="secondary" className="text-xs font-medium capitalize">
              {sessionCallDirection === 'inbound' ? 'Inbound' : 'Outbound'} practice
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
