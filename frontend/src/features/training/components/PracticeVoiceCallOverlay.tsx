'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useLiveKitVoiceCall } from '@/features/voice/useLiveKitVoiceCall';
import { setLiveKitMicrophoneEnabled } from '@/features/voice/livekit/liveKitVoiceTransport';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { MeetStyleCallSurface } from '@/features/voice/components/MeetStyleCallSurface';
import { PracticeCenteredLoader } from '@/features/training/components/PracticePersonaCard';
import { MicPermissionPrompt } from '@/features/training/components/MicPermissionPrompt';
import {
  abandonTrainingSession,
} from '@/features/training/api';
import {
  startPlaygroundSession,
} from '@/features/playground/api';
import type { PlaygroundConfirmedScenario } from '@/features/training/api/playgroundScenarioDraft';

export type PendingPracticeStart = {
  scenario_id?: string;
  custom_prompt?: string;
  confirmed_scenario?: PlaygroundConfirmedScenario;
  call_direction?: 'inbound' | 'outbound';
  training_case?: 'worst_case' | 'typical' | 'best_case';
};

export type PracticeVoiceCallOverlayProps = {
  open: boolean;
  /** Existing session (deep link / already created). */
  sessionId?: string | null;
  /** Create the DB session only after mic is granted (preview / composer start). */
  pendingStart?: PendingPracticeStart | null;
  token: string | null;
  mode?: string | null;
  returnTo?: string | null;
  moduleId?: string | null;
  onSessionCreated?: (sessionId: string) => void;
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
  sessionId = null,
  pendingStart = null,
  token,
  mode,
  returnTo,
  moduleId,
  onSessionCreated,
  onClose,
}: PracticeVoiceCallOverlayProps) {
  const router = useRouter();

  const [resolvedSessionId, setResolvedSessionId] = useState<string | null>(sessionId);
  const [isMuted, setIsMuted] = useState(false);
  const [micPermission, setMicPermission] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [sessionTime, setSessionTime] = useState(0);
  const [isEnding, setIsEnding] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const sessionEndedRef = useRef(false);
  const everConnectedRef = useRef(false);
  const creatingRef = useRef(false);
  const abandonedRef = useRef(false);
  const dismissedRef = useRef(false);

  const navigateToResults = useCallback(
    (id: string) => {
      if (sessionEndedRef.current) return;
      sessionEndedRef.current = true;
      router.push(buildResultsPath(id, mode, returnTo, moduleId));
    },
    [router, mode, returnTo, moduleId],
  );

  const {
    isConnected,
    isConnecting,
    isWsReady,
    connectionError,
    isAIThinking,
    isAISpeaking,
    userSpeechActive,
    personaName,
    frustrationCallLost,
    sessionCallDirection,
    sessionTrainingCase,
    hangUp,
    reset,
  } = useLiveKitVoiceCall({
    sessionId: open && micPermission === 'granted' ? resolvedSessionId : null,
    enabled: open && micPermission === 'granted' && Boolean(token) && Boolean(resolvedSessionId),
    onSessionSummary: () => {
      if (resolvedSessionId) navigateToResults(resolvedSessionId);
    },
  });

  useEffect(() => {
    if (isConnected) everConnectedRef.current = true;
  }, [isConnected]);

  useEffect(() => {
    if (!open) {
      sessionEndedRef.current = false;
      everConnectedRef.current = false;
      abandonedRef.current = false;
      creatingRef.current = false;
      setMicPermission('pending');
      setIsMuted(false);
      setSessionTime(0);
      setIsEnding(false);
      setIsCreatingSession(false);
      setStartError(null);
      setResolvedSessionId(sessionId ?? null);
      reset();
      return;
    }
    // Clear dismiss latch only when opening a new overlay attempt.
    dismissedRef.current = false;
    setResolvedSessionId(sessionId ?? null);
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

  const abandonIfNeeded = useCallback(async (id: string | null) => {
    if (!id || !token || abandonedRef.current || everConnectedRef.current) return;
    abandonedRef.current = true;
    try {
      await abandonTrainingSession(id, { token });
    } catch {
      // Best-effort cleanup; don't block closing the overlay.
    }
  }, [token]);

  const handleAllowMicrophoneAndJoin = useCallback(async () => {
    setStartError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setMicPermission('denied');
      return;
    }

    let id = resolvedSessionId;
    if (!id && pendingStart && token) {
      if (creatingRef.current) return;
      creatingRef.current = true;
      setIsCreatingSession(true);
      try {
        const result = await startPlaygroundSession(pendingStart, token);
        id = result.session_id;
        if (dismissedRef.current) {
          await abandonIfNeeded(id);
          return;
        }
        setResolvedSessionId(id);
        onSessionCreated?.(id);
      } catch (err) {
        if (!dismissedRef.current) {
          setStartError(err instanceof Error ? err.message : 'Failed to start practice session');
        }
        return;
      } finally {
        creatingRef.current = false;
        setIsCreatingSession(false);
      }
    }

    if (dismissedRef.current) return;

    if (!id) {
      setStartError('Could not start this practice session. Please try again.');
      return;
    }

    setMicPermission('granted');
  }, [resolvedSessionId, pendingStart, token, onSessionCreated, abandonIfNeeded]);

  const handleDismiss = useCallback(() => {
    dismissedRef.current = true;
    const id = resolvedSessionId;
    hangUp();
    reset();
    if (everConnectedRef.current && id) {
      navigateToResults(id);
      return;
    }
    void abandonIfNeeded(id);
    onClose();
  }, [resolvedSessionId, hangUp, reset, navigateToResults, abandonIfNeeded, onClose]);

  const handleEndSession = useCallback(() => {
    if (isEnding || !resolvedSessionId) return;
    setIsEnding(true);
    hangUp();
    navigateToResults(resolvedSessionId);
  }, [isEnding, resolvedSessionId, hangUp, navigateToResults]);

  if (!open || !mounted) return null;

  const canPromptMic = Boolean(token) && (Boolean(resolvedSessionId) || Boolean(pendingStart));
  const showMicDialog =
    canPromptMic &&
    !startError &&
    (micPermission === 'pending' || micPermission === 'denied');
  const showConnecting =
    micPermission === 'granted' &&
    Boolean(resolvedSessionId) &&
    !connectionError &&
    (!isConnected || !isWsReady);
  const showActiveCall =
    micPermission === 'granted' &&
    Boolean(resolvedSessionId) &&
    !connectionError &&
    isConnected &&
    isWsReady;

  const overlay = (
    <div className="fixed inset-0 z-[200] flex flex-col bg-[color:var(--s1)]">
      {showActiveCall ? (
        <div className="relative flex h-full w-full flex-col">
          {isEnding ? (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-[color:var(--s1)]">
              <PracticeCenteredLoader label="Wrapping up your call…" />
            </div>
          ) : null}

          <MeetStyleCallSurface
            className="h-full min-h-0"
            personaName={personaName ?? 'Prospect'}
            sessionTime={sessionTime}
            sessionCallDirection={sessionCallDirection}
            sessionTrainingCase={sessionTrainingCase}
            meetingLabel="Practice call"
            frustrationCallLost={frustrationCallLost}
            userSpeechActive={userSpeechActive}
            isAIThinking={isAIThinking}
            isAISpeaking={isAISpeaking}
            isMuted={isMuted}
            isConnected={isConnected}
            isEnding={isEnding}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onEndCall={handleEndSession}
            onExit={handleDismiss}
            exitLabel="Close"
          />
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          {showMicDialog ? (
            <MicPermissionPrompt
              embedded
              state={micPermission === 'denied' ? 'denied' : 'pending'}
              onAllow={handleAllowMicrophoneAndJoin}
              onRetry={() => setMicPermission('pending')}
              onBack={handleDismiss}
              backLabel="Cancel"
              preparing={isCreatingSession}
              starting={isCreatingSession}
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

          {(startError || (connectionError && micPermission === 'granted')) ? (
            <Card className="relative max-w-md w-full border-[color:var(--line2)] bg-[color:var(--s2)] text-center shadow-2xl">
              <CardContent className="px-6 pb-6 pt-8">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
                  <span className="text-2xl" aria-hidden>
                    ⚠️
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-[color:var(--t1)]">
                  {startError ? 'Couldn’t start practice' : 'Connection failed'}
                </h2>
                <p className="mt-2 text-[13px] text-[color:var(--t2)]">
                  {startError || connectionError}
                </p>
                <Button
                  onClick={handleDismiss}
                  className="mt-5 bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
                >
                  Back to hub
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {!token && !startError ? (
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
