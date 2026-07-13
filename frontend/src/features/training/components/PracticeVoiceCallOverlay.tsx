'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useLiveKitVoiceCall } from '@/features/voice/useLiveKitVoiceCall';
import { setLiveKitMicrophoneEnabled } from '@/features/voice/livekit/liveKitVoiceTransport';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Mic, MicOff, PhoneOff, X } from 'lucide-react';
import {
  PracticePersonaCard,
  PracticeCenteredLoader,
  resolvePracticeCallStatus,
} from '@/features/training/components/PracticePersonaCard';
import { MicPermissionPrompt } from '@/features/training/components/MicPermissionPrompt';
import { cn } from '@/lib/utils';

export type PracticeVoiceCallOverlayProps = {
  open: boolean;
  sessionId: string;
  token: string | null;
  mode?: string | null;
  returnTo?: string | null;
  moduleId?: string | null;
  onClose: () => void;
};

function buildResultsPath(
  sessionId: string,
  mode?: string | null,
  returnTo?: string | null,
  moduleId?: string | null,
): string {
  const qs = new URLSearchParams();
  if (mode) qs.set('mode', mode);
  if (returnTo) qs.set('return_to', returnTo);
  if (moduleId) qs.set('module_id', moduleId);
  const q = qs.toString();
  return `/training/${sessionId}/results${q ? `?${q}` : ''}`;
}

export function PracticeVoiceCallOverlay({
  open,
  sessionId,
  token,
  mode,
  returnTo,
  moduleId,
  onClose,
}: PracticeVoiceCallOverlayProps) {
  const router = useRouter();

  const [isMuted, setIsMuted] = useState(false);
  const [micPermission, setMicPermission] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [sessionTime, setSessionTime] = useState(0);
  const [isEnding, setIsEnding] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const sessionEndedRef = useRef(false);

  const navigateToResults = useCallback(() => {
    if (sessionEndedRef.current) return;
    sessionEndedRef.current = true;
    router.push(buildResultsPath(sessionId, mode, returnTo, moduleId));
  }, [router, sessionId, mode, returnTo, moduleId]);

  const {
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAIThinking,
    isAISpeaking,
    userSpeechActive,
    personaName,
    frustrationLevel,
    frustrationCallLost,
    hangUp,
    reset,
  } = useLiveKitVoiceCall({
    sessionId: open ? sessionId : null,
    enabled: open && micPermission === 'granted' && Boolean(token),
    onSessionSummary: navigateToResults,
  });

  useEffect(() => {
    if (!open) {
      sessionEndedRef.current = false;
      setMicPermission('pending');
      setIsMuted(false);
      setSessionTime(0);
      setIsEnding(false);
      reset();
    }
  }, [open, sessionId, reset]);

  useEffect(() => {
    if (open && isConnected) {
      const interval = setInterval(() => {
        setSessionTime((prev) => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [open, isConnected]);

  useEffect(() => {
    if (isConnected) {
      void setLiveKitMicrophoneEnabled(!isMuted);
    }
  }, [isMuted, isConnected]);

  const handleAllowMicrophoneAndJoin = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicPermission('granted');
    } catch {
      setMicPermission('denied');
    }
  }, []);

  const handleDismiss = useCallback(() => {
    hangUp();
    reset();
    onClose();
  }, [hangUp, reset, onClose]);

  const handleEndSession = useCallback(() => {
    if (isEnding) return;
    setIsEnding(true);
    hangUp();
    navigateToResults();
  }, [isEnding, hangUp, navigateToResults]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!open || !mounted) return null;

  const showMicDialog = micPermission === 'pending' || micPermission === 'denied';
  const showConnecting =
    micPermission === 'granted' && !connectionError && (!isConnected || !isWsReady);
  const showActiveCall =
    micPermission === 'granted' && !connectionError && isConnected && isWsReady;

  const overlay = (
    <div className="fixed inset-0 z-[200] flex flex-col bg-[color:var(--bg)]">
      {showActiveCall ? (
        <div className="relative flex h-full w-full flex-col">
          {isEnding ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[color:var(--bg)]">
              <PracticeCenteredLoader label="Wrapping up your call…" />
            </div>
          ) : null}

          <header className="relative z-[1] flex shrink-0 items-center justify-between border-b border-white/[0.05] px-6 py-4 sm:px-10">
            <button
              type="button"
              onClick={handleDismiss}
              disabled={isEnding}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-medium text-[color:var(--t3)] transition-colors hover:bg-white/[0.04] hover:text-[color:var(--t1)] disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden />
              Close
            </button>

            <div className="flex flex-col items-center">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                Live practice call
              </span>
              <div className="mt-0.5 flex items-center gap-1.5 text-[13px] tabular-nums">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" aria-hidden />
                <span className="font-semibold text-[color:var(--t1)]">{formatTime(sessionTime)}</span>
              </div>
            </div>

            <div className="w-[68px]" aria-hidden />
          </header>

          <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-6 pb-32 pt-4">
            <PracticePersonaCard
              variant="live"
              minimal
              name={personaName ?? 'Prospect'}
              status={resolvePracticeCallStatus({
                userSpeechActive,
                isAIThinking,
                isAISpeaking,
                isLocalPlaybackActive: isAISpeaking,
              })}
              frustrationLevel={frustrationLevel}
              active={isAISpeaking}
              thinking={isAIThinking && !isAISpeaking}
            />

            {frustrationCallLost ? (
              <p className="mt-8 max-w-sm text-center text-[13px] text-red-300/90" role="alert">
                The prospect ended the call. Preparing your analysis…
              </p>
            ) : null}
          </div>

          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-5 pb-10 pt-6">
            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              disabled={!isConnected || isEnding}
              className={cn(
                'flex h-[3.75rem] w-[3.75rem] items-center justify-center rounded-full transition-all',
                isMuted
                  ? 'bg-amber-500/12 text-amber-200 ring-1 ring-amber-500/30'
                  : 'bg-[color:var(--s2)] text-[color:var(--t1)] ring-1 ring-[color:var(--line2)] hover:bg-[color:var(--s3)]',
                (!isConnected || isEnding) && 'cursor-not-allowed opacity-40',
              )}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {isMuted ? <MicOff className="h-6 w-6" aria-hidden /> : <Mic className="h-6 w-6" aria-hidden />}
            </button>

            <button
              type="button"
              onClick={handleEndSession}
              disabled={isEnding}
              className={cn(
                'flex h-[3.75rem] w-[3.75rem] items-center justify-center rounded-full bg-red-600 text-white shadow-[0_8px_28px_-6px_rgba(220,38,38,0.55)] transition-all hover:bg-red-500 active:scale-[0.98]',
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
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          {showMicDialog && token ? (
            <MicPermissionPrompt
              embedded
              state={micPermission === 'denied' ? 'denied' : 'pending'}
              onAllow={handleAllowMicrophoneAndJoin}
              onRetry={() => setMicPermission('pending')}
              onBack={handleDismiss}
              backLabel="Cancel"
              preparing={false}
            />
          ) : null}

          {showConnecting ? (
            <div className="relative w-full max-w-[340px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-8 text-center shadow-2xl">
              <div className="mx-auto h-10 w-10 animate-spin rounded-full border-[3px] border-[color:var(--line2)] border-t-[color:var(--blue)]" />
              <p className="mt-4 text-[15px] font-medium text-[color:var(--t1)]">
                {!isConnected && isConnecting ? 'Connecting…' : 'Almost ready…'}
              </p>
              <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">Setting up your practice call</p>
              <button
                type="button"
                onClick={handleDismiss}
                className="mt-5 text-[13px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)]"
              >
                Cancel
              </button>
            </div>
          ) : null}

          {connectionError && micPermission === 'granted' ? (
            <Card className="relative max-w-md w-full border-[color:var(--line2)] bg-[color:var(--s2)] text-center shadow-2xl">
              <CardContent className="px-6 pb-6 pt-8">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
                  <span className="text-2xl" aria-hidden>
                    ⚠️
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-[color:var(--t1)]">Connection failed</h2>
                <p className="mt-2 text-[13px] text-[color:var(--t2)]">{connectionError}</p>
                <Button
                  onClick={handleDismiss}
                  className="mt-5 bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
                >
                  Back to hub
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {!token && showMicDialog ? (
            <div className="relative w-full max-w-[340px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-8 text-center shadow-2xl">
              <div className="mx-auto h-10 w-10 animate-spin rounded-full border-[3px] border-[color:var(--line2)] border-t-[color:var(--blue)]" />
              <p className="mt-4 text-[15px] font-medium text-[color:var(--t1)]">Signing in…</p>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );

  return createPortal(overlay, document.body);
}
