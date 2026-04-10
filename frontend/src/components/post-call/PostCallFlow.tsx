'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/authFetch';
import {
  NOTIFICATION_POLL_EVENT,
  NOTIFICATION_TOAST_EVENT,
  type NotificationToastEventDetail,
} from '@/lib/notifications/inboxEvents';
import { ReportCard } from './ReportCard';
import { MIN_SESSION_SECONDS_FOR_REPORT, TooShortSessionNotice } from './TooShortSessionNotice';
import './post-call.css';

interface PostCallFlowProps {
  sessionId: string;
  personaName: string;
  durationSeconds: number;
  onRestart?: () => void;
  onNextScenario?: (scenarioId: string) => void;
  onGoHome?: () => void;
}

export function PostCallFlow({
  sessionId,
  personaName,
  durationSeconds,
  onRestart,
  onNextScenario,
  onGoHome,
}: PostCallFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState<'report' | 'too_short'>(() =>
    durationSeconds < MIN_SESSION_SECONDS_FOR_REPORT ? 'too_short' : 'report',
  );
  /** Kick off report generation as soon as we land here, not only when ReportCard polls. */
  const reportKickoffRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const detail: NotificationToastEventDetail = {
      id: `call_completed_${sessionId}`,
      preference_key: 'call_completed',
      title: 'Practice call completed',
      body: 'Your debrief and score will appear on the results page when processing finishes.',
      action_url: `/training/${sessionId}/results`,
      action_label: 'View results',
    };
    window.dispatchEvent(new CustomEvent(NOTIFICATION_TOAST_EVENT, { detail }));
    window.dispatchEvent(new CustomEvent(NOTIFICATION_POLL_EVENT));
  }, [sessionId]);

  useEffect(() => {
    if (durationSeconds < MIN_SESSION_SECONDS_FOR_REPORT) {
      setStep('too_short');
    } else {
      setStep('report');
    }
  }, [durationSeconds]);

  useEffect(() => {
    if (durationSeconds < MIN_SESSION_SECONDS_FOR_REPORT) return;
    if (reportKickoffRef.current) return;
    reportKickoffRef.current = true;
    void api.get(`/api/training/sessions/${sessionId}/report-card`);
  }, [sessionId, durationSeconds]);

  const defaultGoHome = () => {
    router.push('/training');
  };

  if (step === 'too_short') {
    return (
      <TooShortSessionNotice
        durationSeconds={durationSeconds}
        personaName={personaName}
        onBackToTraining={onGoHome ?? defaultGoHome}
      />
    );
  }

  return (
    <ReportCard
      sessionId={sessionId}
      onRestart={onRestart}
      onNextScenario={onNextScenario}
      onGoHome={onGoHome ?? defaultGoHome}
    />
  );
}
