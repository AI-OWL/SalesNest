'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff, Mic, MicOff, X, Target, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { useAudioRecorder } from '@/lib/audio/useAudioRecorder';
import { useAudioPlayback } from '@/lib/audio/useAudioPlayback';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

interface CallModalProps {
  isOpen: boolean;
  sessionId: string;
  wsUrl: string;
  personaName: string;
  objectives: string[];
  /** Minimum score (0–100) to count as passed; defaults to 70. */
  passThreshold?: number;
  /** Header title for the modal shell. */
  title?: string;
  onClose: () => void;
  onComplete: (result: { score: number; passed: boolean }) => void;
}

export function CallModal({
  isOpen,
  sessionId,
  wsUrl,
  personaName,
  objectives,
  passThreshold = 70,
  title = 'Practice Call',
  onClose,
  onComplete,
}: CallModalProps) {
  const [isMuted, setIsMuted] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [isEnding, setIsEnding] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const { getToken } = useAuthStore();
  const {
    isConnected,
    isConnecting,
    isAISpeaking,
    isAIThinking,
    sessionSummary,
    connectionError,
    connect,
    sendAudio,
    endSession,
    disconnect,
  } = useVoiceSessionStore();

  const { startRecording, stopRecording, isRecording } = useAudioRecorder({
    onAudioData: (base64) => {
      if (!isMuted && isConnected) {
        sendAudio(base64);
      }
    },
  });

  const { queueAudio, clearQueue, resumeAudioFromUserGesture } = useAudioPlayback();

  // Connect on mount; cleanup: disconnect and release mic when modal closes or session changes
  useEffect(() => {
    if (isOpen && sessionId) {
      const initConnection = async () => {
        await resumeAudioFromUserGesture();
        const token = await getToken();
        if (token) {
          connect(sessionId, token);
        }
      };
      initConnection();
    }
    return () => {
      stopRecording();
      disconnect();
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isOpen, sessionId, connect, disconnect, getToken, stopRecording, resumeAudioFromUserGesture]);

  // Start recording when connected; do not restart when call is ending (so mic is released)
  useEffect(() => {
    if (isConnected && !isRecording && !isEnding) {
      startRecording();
      timerRef.current = setInterval(() => {
        setCallDuration((d) => d + 1);
      }, 1000);
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isConnected, isRecording, isEnding, startRecording]);

  // Handle AI audio events
  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<{ data: string }>;
      if (customEvent.detail?.data) {
        queueAudio(customEvent.detail.data);
      }
    };
    window.addEventListener('ai-audio', handler);
    return () => window.removeEventListener('ai-audio', handler);
  }, [queueAudio]);

  // Handle session end
  useEffect(() => {
    if (sessionSummary && isEnding) {
      stopRecording();
      clearQueue();
      onComplete({
        score: sessionSummary.score || 0,
        passed: (sessionSummary.score || 0) >= passThreshold,
      });
    }
  }, [sessionSummary, isEnding, onComplete, passThreshold, stopRecording, clearQueue]);

  const handleEndCall = useCallback(() => {
    setIsEnding(true);
    stopRecording();
    clearQueue();
    endSession();
  }, [stopRecording, clearQueue, endSession]);

  const handleClose = useCallback(() => {
    stopRecording();
    clearQueue();
    disconnect();
    onClose();
  }, [stopRecording, clearQueue, disconnect, onClose]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex flex-col bg-background"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
            <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <Button variant="ghost" size="icon" onClick={handleClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col items-center justify-center p-8">
          {/* Connection status */}
          {isConnecting && (
            <div className="flex items-center gap-3 mb-8">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              <span className="text-muted-foreground">Connecting...</span>
            </div>
          )}

          {connectionError && (
            <div className="mb-8 p-4 rounded-lg bg-destructive/10 border border-destructive/30">
              <p className="text-sm text-destructive">{connectionError}</p>
            </div>
          )}

          {/* Persona Avatar */}
          <div className="relative mb-6">
            <div
              className={cn(
                'w-28 h-28 rounded-full bg-muted flex items-center justify-center transition-all duration-300',
                isAISpeaking && 'ring-4 ring-muted-foreground/25 animate-pulse',
                isAIThinking && 'ring-2 ring-muted-foreground/20',
              )}
            >
              <Phone className="w-10 h-10 text-muted-foreground" />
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

          {/* Persona Name & Status */}
          <h3 className="text-xl font-bold text-foreground mb-1">{personaName}</h3>
          <p className="text-muted-foreground mb-6">
            {isConnecting
              ? 'Connecting...'
              : isConnected
                ? formatTime(callDuration)
                : 'Disconnected'}
          </p>

          {/* Objectives */}
          {objectives.length > 0 && (
            <div className="bg-card border border-border rounded-lg p-4 mb-8 max-w-md w-full">
              <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Target className="w-4 h-4 text-muted-foreground" />
                Call Objectives
              </h4>
              <ul className="space-y-2">
                {objectives.map((obj, i) => (
                  <li
                    key={i}
                    className="text-sm text-muted-foreground flex items-start gap-2"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground mt-1.5 shrink-0" />
                    {obj}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Controls — mute and end call side by side */}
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
              disabled={!isConnected || isEnding}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {isMuted ? (
                <MicOff className="h-6 w-6" />
              ) : (
                <Mic className="h-6 w-6 text-muted-foreground" />
              )}
            </Button>

            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="h-14 w-14 rounded-full shadow-md"
              onClick={handleEndCall}
              disabled={isEnding}
              aria-label="End call"
            >
              {isEnding ? (
                <Loader2 className="h-6 w-6 animate-spin text-destructive-foreground" />
              ) : (
                <PhoneOff className="h-6 w-6" />
              )}
            </Button>
          </div>

          {/* Status indicator */}
          {isConnected && (
            <p className="mt-6 text-xs text-muted-foreground">
              {isMuted ? 'Microphone muted' : 'Microphone active'}
            </p>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
