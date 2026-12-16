'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useLiveKitVoiceCall } from '@/features/voice/useLiveKitVoiceCall';
import { setLiveKitMicrophoneEnabled } from '@/features/voice/livekit/liveKitVoiceTransport';
import { primeCallRecording } from '@/features/voice/livekit/callRecorder';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { MeetStyleCallSurface } from '@/features/voice/components/MeetStyleCallSurface';
import { PracticeCenteredLoader } from '@/features/training/components/PracticePersonaCard';
import { MicPermissionPrompt } from '@/features/training/components/MicPermissionPrompt';
import { abandonTrainingSession } from '@/features/training/api';
import { learnerSpokeEnough } from '@/features/training/normalizeTranscript';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { useScenarioAmbientBed } from '@/features/voice/ambient/useScenarioAmbientBed';
import type { AmbientSetting } from '@/features/voice/ambient/scenarioAmbient';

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
  const connectedOnceRef = useRef(false);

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
    frustrationCallLost,
    sessionCallDirection,
    sessionTrainingCase,
    scenarioTitle,
    ambientSetting,
    hangUp,
    reset,
  } = useLiveKitVoiceCall({
    sessionId: open ? sessionId : null,
    enabled: open && micPermission === 'granted' && Boolean(token),
    onSessionSummary: navigateToResults,
  });

  const ambient = useScenarioAmbientBed({
    enabled: open && micPermission === 'granted' && isConnected,
    duck: isAISpeaking,
    settingOverride: (ambientSetting as AmbientSetting | null) ?? null,
    meta: {
      ambient_setting: ambientSetting,
      scenario_title: scenarioTitle,
    },
  });

  useEffect(() => {
    if (!open) {
      sessionEndedRef.current = false;
      connectedOnceRef.current = false;
      setMicPermission('pending');
      setIsMuted(false);
      setSessionTime(0);
      setIsEnding(false);
      reset();
    }
  }, [open, sessionId, reset]);

  useEffect(() => {
    if (isConnected) connectedOnceRef.current = true;
  }, [isConnected]);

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
    primeCallRecording();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicPermission('granted');
    } catch {
      setMicPermission('denied');
    }
  }, []);

  const handleDismiss = useCallback(() => {
    const neverConnected = !connectedOnceRef.current;
    hangUp();
    reset();
    if (neverConnected && sessionId) {
      void abandonTrainingSession(sessionId).catch(() => undefined);
    }
    onClose();
  }, [hangUp, reset, onClose, sessionId]);

  const handleEndSession = useCallback(() => {
    if (isEnding) return;
    setIsEnding(true);
    const localTranscript = useVoiceSessionStore.getState().transcript;
    // Silent / near-silent hang-ups must not race into scoring — mark abandoned first.
    if (!learnerSpokeEnough(localTranscript)) {
      void abandonTrainingSession(sessionId).catch(() => undefined);
    }
    hangUp();
    navigateToResults();
  }, [isEnding, hangUp, navigateToResults, sessionId]);

  if (!open || !mounted) return null;

  const showMicDialog = micPermission === 'pending' || micPermission === 'denied';
  const showConnecting =
    micPermission === 'granted' && !connectionError && (!isConnected || !isWsReady);
  const showActiveCall =
    micPermission === 'granted' && !connectionError && isConnected && isWsReady;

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
            meetingLabel={
              ambient.setting !== 'quiet'
                ? `Practice call · ${ambient.label}`
                : 'Practice call'
            }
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
              <p className="mt-4 text-sn-base font-medium text-[color:var(--t1)]">
                {!isConnected && isConnecting ? 'Connecting…' : 'Almost ready…'}
              </p>
              <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">Setting up your practice call</p>
              <button
                type="button"
                onClick={handleDismiss}
                className="mt-5 text-sn-sm font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)]"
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
                <p className="mt-2 text-sn-sm text-[color:var(--t2)]">{connectionError}</p>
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
              <p className="mt-4 text-sn-base font-medium text-[color:var(--t1)]">Signing in…</p>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );

  return createPortal(overlay, document.body);
}
