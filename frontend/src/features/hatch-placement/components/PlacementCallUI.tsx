'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Timer,
} from 'lucide-react';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { useAuthStore } from '@/store/authStore';
import type { CallScenario } from '@/features/hatch-placement/api';

interface PlacementCallUIProps {
  trainingSessionId: string;
  scenario: CallScenario;
  scenarioIndex: number;
  onComplete: (trainingSessionId: string) => void;
  className?: string;
}

export function PlacementCallUI({
  trainingSessionId,
  scenario,
  scenarioIndex,
  onComplete,
  className,
}: PlacementCallUIProps) {
  const { getToken } = useAuthStore();
  const {
    isConnected,
    isConnecting,
    isAISpeaking,
    isAIThinking,
    connectionError,
    connect,
    disconnect,
    endSession,
    sendInterrupt,
  } = useVoiceSessionStore();

  const [elapsed, setElapsed] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [callEnded, setCallEnded] = useState(false);

  // Connect on mount
  useEffect(() => {
    const startConnection = async () => {
      const token = await getToken();
      if (token) {
        connect(trainingSessionId, token);
      }
    };
    startConnection();

    return () => {
      disconnect();
    };
  }, [trainingSessionId, getToken, connect, disconnect]);

  // Timer
  useEffect(() => {
    if (!isConnected || callEnded) return;
    const interval = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isConnected, callEnded]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleEndCall = () => {
    endSession();
    setCallEnded(true);
    onComplete(trainingSessionId);
  };

  const handleInterrupt = () => {
    if (isAISpeaking) {
      sendInterrupt();
    }
  };

  return (
    <div className={cn('max-w-xl mx-auto space-y-6', className)}>
      {/* Header */}
      <div className="text-center space-y-2">
        <Badge variant="outline">Call {scenarioIndex + 1}</Badge>
        <h2 className="text-xl font-bold text-foreground">{scenario.title}</h2>
        <p className="text-sm text-muted-foreground">
          Speaking with {scenario.persona_config.name}
        </p>
      </div>

      {/* Call status card */}
      <div className="rounded-xl border border-border bg-card p-8 space-y-6">
        {/* Connection status */}
        {isConnecting && (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
            <p className="text-sm text-muted-foreground">Connecting...</p>
          </div>
        )}

        {connectionError && (
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive text-center">
            {connectionError}
          </div>
        )}

        {isConnected && !callEnded && (
          <>
            {/* Timer */}
            <div className="flex justify-center">
              <div className="flex items-center gap-2 text-lg font-mono text-foreground">
                <Timer className="w-5 h-5 text-muted-foreground" />
                {formatTime(elapsed)}
              </div>
            </div>

            {/* AI state indicator */}
            <div className="flex justify-center">
              <div
                className={cn(
                  'w-24 h-24 rounded-full flex items-center justify-center transition-all duration-500',
                  isAISpeaking && 'bg-primary/20 shadow-glow animate-pulse',
                  isAIThinking && 'bg-warning/20 animate-pulse',
                  !isAISpeaking &&
                    !isAIThinking &&
                    'bg-success/20 border-2 border-success/30'
                )}
              >
                {isAISpeaking && (
                  <Phone className="w-10 h-10 text-primary" />
                )}
                {isAIThinking && (
                  <Loader2 className="w-10 h-10 text-warning animate-spin" />
                )}
                {!isAISpeaking && !isAIThinking && (
                  <Mic className="w-10 h-10 text-success" />
                )}
              </div>
            </div>

            <p className="text-center text-sm text-muted-foreground">
              {isAISpeaking && 'Prospect is speaking...'}
              {isAIThinking && 'Prospect is thinking...'}
              {!isAISpeaking && !isAIThinking && 'Your turn to speak'}
            </p>

            {/* Controls */}
            <div className="flex items-center justify-center gap-4">
              {isAISpeaking && (
                <Button variant="outline" size="sm" onClick={handleInterrupt}>
                  Interrupt
                </Button>
              )}
              <Button
                variant="destructive"
                size="lg"
                onClick={handleEndCall}
                className="rounded-full w-14 h-14"
              >
                <PhoneOff className="w-6 h-6" />
              </Button>
            </div>
          </>
        )}

        {callEnded && (
          <div className="flex flex-col items-center gap-3 py-4">
            <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center">
              <Phone className="w-8 h-8 text-success" />
            </div>
            <p className="font-semibold text-foreground">Call Complete</p>
            <p className="text-sm text-muted-foreground">
              Duration: {formatTime(elapsed)}
            </p>
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            <p className="text-xs text-muted-foreground">
              Scoring your performance...
            </p>
          </div>
        )}
      </div>

      {/* Objectives reminder */}
      {isConnected && !callEnded && (
        <div className="rounded-lg border border-border bg-muted/30 p-4">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Remember your objectives
          </p>
          <ul className="space-y-1">
            {scenario.objectives.map((obj, i) => (
              <li
                key={i}
                className="text-xs text-muted-foreground flex items-start gap-1.5"
              >
                <span className="w-1 h-1 rounded-full bg-muted-foreground mt-1.5 flex-shrink-0" />
                {obj}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
