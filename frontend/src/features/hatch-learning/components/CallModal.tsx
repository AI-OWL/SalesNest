'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff, Mic, MicOff, X, Target, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLiveKitVoiceCall } from '@/features/voice/useLiveKitVoiceCall';
import { setLiveKitMicrophoneEnabled } from '@/features/voice/livekit/liveKitVoiceTransport';
import { cn } from '@/lib/utils';

interface CallModalProps {
  isOpen: boolean;
  sessionId: string;
  personaName: string;
  objectives: string[];
  /** Minimum score (0 to 100) to count as passed; defaults to 70. */
  passThreshold?: number;
  /** Header title for the modal shell. */
  title?: string;
  onClose: () => void;
  onComplete: (result: { score: number; passed: boolean }) => void;
}

export function CallModal({
  isOpen,
  sessionId,
  personaName,
  objectives,
  passThreshold: _passThreshold = 70,
  title = 'Practice Call',
  onClose,
  onComplete,
}: CallModalProps) {
  const [isMuted, setIsMuted] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [isEnding, setIsEnding] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const completedRef = useRef(false);

  const {
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAISpeaking,
    isAIThinking,
    hangUp,
    reset,
  } = useLiveKitVoiceCall({
    sessionId: isOpen ? sessionId : null,
    enabled: isOpen,
  });

  useEffect(() => {
    if (!isOpen) {
      completedRef.current = false;
      setIsEnding(false);
      setCallDuration(0);
      setIsMuted(false);
      reset();
    }
  }, [isOpen, sessionId, reset]);

  useEffect(() => {
    if (isOpen && isConnected) {
      timerRef.current = setInterval(() => {
        setCallDuration((d) => d + 1);
      }, 1000);
      return () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };
    }
  }, [isOpen, isConnected]);

  useEffect(() => {
    if (isConnected) {
      void setLiveKitMicrophoneEnabled(!isMuted);
    }
  }, [isMuted, isConnected]);

  const finishCall = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    hangUp();
    onComplete({ score: 0, passed: false });
  }, [hangUp, onComplete]);

  const handleEndCall = useCallback(() => {
    if (isEnding) return;
    setIsEnding(true);
    finishCall();
  }, [isEnding, finishCall]);

  const handleClose = useCallback(() => {
    hangUp();
    reset();
    onClose();
  }, [hangUp, reset, onClose]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  const ready = isConnected && isWsReady;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex flex-col bg-background"
      >
        <div className="flex items-center justify-between border-b border-border p-4">
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <Button variant="ghost" size="icon" onClick={handleClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center p-8">
          {(isConnecting || (isOpen && !ready && !connectionError)) && (
            <div className="mb-8 flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              <span className="text-muted-foreground">Connecting to voice agent…</span>
            </div>
          )}

          {connectionError && (
            <div className="mb-8 rounded-lg border border-destructive/30 bg-destructive/10 p-4">
              <p className="text-sm text-destructive">{connectionError}</p>
            </div>
          )}

          <div className="relative mb-6">
            <div
              className={cn(
                'flex h-28 w-28 items-center justify-center rounded-full bg-muted transition-all duration-300',
                isAISpeaking && 'animate-pulse ring-4 ring-muted-foreground/25',
                isAIThinking && 'ring-2 ring-muted-foreground/20',
              )}
            >
              <Phone className="h-10 w-10 text-muted-foreground" />
            </div>
            {isAIThinking && (
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-muted-foreground"
              >
                Thinking...
              </motion.div>
            )}
          </div>

          <h3 className="mb-1 text-xl font-bold text-foreground">{personaName}</h3>
          <p className="mb-6 text-muted-foreground">
            {isConnecting ? 'Connecting...' : ready ? formatTime(callDuration) : 'Disconnected'}
          </p>

          {objectives.length > 0 && (
            <div className="mb-8 w-full max-w-md rounded-lg border border-border bg-card p-4">
              <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Target className="h-4 w-4 text-muted-foreground" />
                Call Objectives
              </h4>
              <ul className="space-y-2">
                {objectives.map((obj, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground" />
                    {obj}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-center justify-center gap-4">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className={cn(
                'h-14 w-14 rounded-full border-2',
                isMuted && 'border-amber-500/45 bg-amber-500/10 text-amber-700 dark:text-amber-200',
              )}
              onClick={() => setIsMuted(!isMuted)}
              disabled={!ready || isEnding}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {isMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6 text-muted-foreground" />}
            </Button>

            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="h-14 w-14 rounded-full shadow-md"
              onClick={handleEndCall}
              disabled={isEnding || !ready}
              aria-label="End call"
            >
              {isEnding ? (
                <Loader2 className="h-6 w-6 animate-spin text-destructive-foreground" />
              ) : (
                <PhoneOff className="h-6 w-6" />
              )}
            </Button>
          </div>

          {ready && (
            <p className="mt-6 text-xs text-muted-foreground">
              {isMuted ? 'Microphone muted' : 'LiveKit voice · microphone active'}
            </p>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
