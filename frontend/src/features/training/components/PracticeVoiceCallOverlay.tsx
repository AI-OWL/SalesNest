'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { PhoneCall } from 'lucide-react';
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
import { createPhoneRingtone, type RingtoneController } from '@/features/voice/audio/ringtone';
import {
  createAmbientMixer,
  normalizeAmbientSituation,
  type AmbientMixerController,
} from '@/features/voice/audio/ambientMixer';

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
  const [ambientMuted, setAmbientMuted] = useState(false);
  const [ambientVolume, setAmbientVolume] = useState(0.75);
  const [micPermission, setMicPermission] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [sessionTime, setSessionTime] = useState(0);
  const [isEnding, setIsEnding] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const sessionEndedRef = useRef(false);
  const connectedOnceRef = useRef(false);
  const ringtoneRef = useRef<RingtoneController | null>(null);
  const ambientMixerRef = useRef<AmbientMixerController | null>(null);
  const prevFrustrationRef = useRef(0);
  const monologueStartRef = useRef<number | null>(null);

  const navigateToResults = useCallback(() => {
    if (sessionEndedRef.current) return;
    sessionEndedRef.current = true;
    router.push(buildResultsPath(sessionId, mode, returnTo, moduleId));
  }, [router, sessionId, mode, returnTo, moduleId]);

  const {
    callPhase,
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
    sessionCallDirection,
    sessionTrainingCase,
    ambientSetting,
    situation,
    difficulty,
    customerMood,
    ambientEnabled,
    ambientLayers,
    ringtoneEnabled,
    hangUp,
    reset,
  } = useLiveKitVoiceCall({
    sessionId: open ? sessionId : null,
    enabled: open && micPermission === 'granted' && Boolean(token),
    onSessionSummary: navigateToResults,
  });

  const resolvedSituation = normalizeAmbientSituation(situation ?? ambientSetting);
  const showMicDialog = micPermission === 'pending' || micPermission === 'denied';
  const showConnecting =
    micPermission === 'granted' && !connectionError && (!isConnected || !isWsReady);
  const showActiveCall =
    micPermission === 'granted' && !connectionError && isConnected && isWsReady;

  // Ringtone lifecycle: ring from the moment mic is granted & call is connecting/ringing
  // until remote customer audio / agent_ready arrives (then smoothly crossfade out).
  useEffect(() => {
    const shouldRing =
      open &&
      micPermission === 'granted' &&
      !connectionError &&
      ringtoneEnabled &&
      !showActiveCall &&
      !isEnding &&
      (callPhase === 'connecting' || callPhase === 'ringing' || showConnecting);

    if (shouldRing) {
      if (!ringtoneRef.current) {
        ringtoneRef.current = createPhoneRingtone();
      }
      ringtoneRef.current.start();
    } else if (ringtoneRef.current) {
      ringtoneRef.current.stop({ fadeOutMs: showActiveCall ? 200 : 40 });
      ringtoneRef.current = null;
    }

    return () => {
      if (!shouldRing && ringtoneRef.current) {
        ringtoneRef.current.stop({ fadeOutMs: 40 });
        ringtoneRef.current = null;
      }
    };
  }, [open, micPermission, connectionError, ringtoneEnabled, showActiveCall, isEnding, callPhase, showConnecting]);

  // Multi-layer realistic ambient mixer lifecycle (crossfades in on connect).
  useEffect(() => {
    if (!open || !showActiveCall || !ambientEnabled) {
      ambientMixerRef.current?.stop({ fadeOutMs: 120 });
      ambientMixerRef.current = null;
      return;
    }

    const mixer = createAmbientMixer({
      situation: resolvedSituation,
      mood: customerMood,
      difficulty,
      layers: ambientLayers,
      enabled: ambientEnabled,
      initialVolume: ambientVolume,
      initialMuted: ambientMuted,
    });
    ambientMixerRef.current = mixer;
    mixer.start({ fadeInMs: 280 });

    return () => {
      mixer.stop({ fadeOutMs: 120 });
      if (ambientMixerRef.current === mixer) {
        ambientMixerRef.current = null;
      }
    };
    // Initial volume/mute are synced live via the dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, showActiveCall, ambientEnabled, resolvedSituation, customerMood, difficulty]);

  // Duck ambient bed automatically while either the customer OR rep speaks.
  useEffect(() => {
    ambientMixerRef.current?.setDucking(Boolean(isAISpeaking || userSpeechActive));
  }, [isAISpeaking, userSpeechActive]);

  // Live HUD controls (do not mutate persisted CallSetupConfig).
  useEffect(() => {
    ambientMixerRef.current?.setMuted(ambientMuted);
  }, [ambientMuted]);

  useEffect(() => {
    ambientMixerRef.current?.setVolume(ambientVolume);
  }, [ambientVolume]);

  // Dynamic distraction spike on frustration rise.
  useEffect(() => {
    if (frustrationLevel > prevFrustrationRef.current + 12) {
      ambientMixerRef.current?.triggerDistractionSpike(1.25);
    }
    prevFrustrationRef.current = frustrationLevel;
  }, [frustrationLevel]);

  // Dynamic distraction spike if rep monologues continuously > 18 seconds.
  useEffect(() => {
    if (!showActiveCall) {
      monologueStartRef.current = null;
      return;
    }
    if (userSpeechActive && !isAISpeaking) {
      if (monologueStartRef.current === null) {
        monologueStartRef.current = Date.now();
      }
      const timer = setTimeout(() => {
        if (monologueStartRef.current !== null) {
          ambientMixerRef.current?.triggerDistractionSpike(1.15);
        }
      }, 18_000);
      return () => clearTimeout(timer);
    }
    monologueStartRef.current = null;
  }, [showActiveCall, userSpeechActive, isAISpeaking]);

  // Cleanup audio on unmount.
  useEffect(() => {
    return () => {
      ringtoneRef.current?.stop({ fadeOutMs: 0 });
      ringtoneRef.current = null;
      ambientMixerRef.current?.stop({ fadeOutMs: 0 });
      ambientMixerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      sessionEndedRef.current = false;
      connectedOnceRef.current = false;
      setMicPermission('pending');
      setIsMuted(false);
      setAmbientMuted(false);
      setAmbientVolume(0.75);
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
    ringtoneRef.current?.stop({ fadeOutMs: 0 });
    ringtoneRef.current = null;
    ambientMixerRef.current?.stop({ fadeOutMs: 0 });
    ambientMixerRef.current = null;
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
    ringtoneRef.current?.stop({ fadeOutMs: 0 });
    ringtoneRef.current = null;
    ambientMixerRef.current?.stop({ fadeOutMs: 100 });
    ambientMixerRef.current = null;
    const localTranscript = useVoiceSessionStore.getState().transcript;
    if (!learnerSpokeEnough(localTranscript)) {
      void abandonTrainingSession(sessionId).catch(() => undefined);
    }
    hangUp();
    navigateToResults();
  }, [isEnding, hangUp, navigateToResults, sessionId]);

  if (!open || !mounted) return null;

  const situationLabel = ambientMixerRef.current?.label ?? resolvedSituation.replace(/_/g, ' ');
  const isRingingPhase = callPhase === 'ringing' || (isConnecting && !isConnected);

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
              ambientEnabled && resolvedSituation !== 'quiet'
                ? `Practice call · ${situationLabel}`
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
            ambientLabel={ambientEnabled ? situationLabel : null}
            ambientMuted={ambientMuted}
            ambientVolume={ambientVolume}
            onToggleAmbientMute={
              ambientEnabled ? () => setAmbientMuted((prev) => !prev) : undefined
            }
            onAmbientVolumeChange={
              ambientEnabled
                ? (vol) => {
                    setAmbientVolume(vol);
                    if (vol > 0 && ambientMuted) setAmbientMuted(false);
                  }
                : undefined
            }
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
            <div className="relative w-full max-w-[360px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-8 text-center shadow-2xl">
              <div className="relative mx-auto flex size-16 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)]">
                <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-[color:color-mix(in_oklab,var(--blue)_22%,transparent)]" />
                <PhoneCall className="relative size-7" aria-hidden />
              </div>
              <p className="mt-5 text-sn-base font-semibold text-[color:var(--t1)]">
                {isRingingPhase
                  ? `Ringing ${personaName || 'customer'}…`
                  : 'Connecting…'}
              </p>
              <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
                {isRingingPhase
                  ? 'Waiting for the customer to pick up'
                  : 'Setting up your practice call'}
              </p>
              <button
                type="button"
                onClick={handleDismiss}
                className="mt-6 inline-flex h-9 items-center justify-center rounded-xl border border-[color:var(--line2)] px-4 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              >
                Cancel call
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
