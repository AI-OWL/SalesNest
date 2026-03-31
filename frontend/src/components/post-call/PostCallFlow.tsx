'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/authFetch';
import {
  NOTIFICATION_POLL_EVENT,
  NOTIFICATION_TOAST_EVENT,
  type NotificationToastEventDetail,
} from '@/lib/notifications/inboxEvents';
import { TransitionScreen } from './TransitionScreen';
import { FeedbackForm } from './FeedbackForm';
import { ReportCard } from './ReportCard';
import './post-call.css';

type Step = 'transition' | 'feedback' | 'report';

interface PostCallFlowProps {
  sessionId: string;
  scenarioTitle?: string;
  personaName: string;
  durationSeconds: number;
  onRestart?: () => void;
  onNextScenario?: (scenarioId: string) => void;
  onGoHome?: () => void;
}

export function PostCallFlow({
  sessionId,
  scenarioTitle: scenarioTitleProp,
  personaName,
  durationSeconds,
  onRestart,
  onNextScenario,
  onGoHome,
}: PostCallFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('transition');
  const [scenarioTitle, setScenarioTitle] = useState(scenarioTitleProp ?? '');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const detail: NotificationToastEventDetail = {
      id: `call_completed_${sessionId}`,
      title: 'Practice call completed',
      body: 'Your debrief and score will appear on the results page when processing finishes.',
      action_url: `/training/${sessionId}/results`,
      action_label: 'View results',
    };
    window.dispatchEvent(new CustomEvent(NOTIFICATION_TOAST_EVENT, { detail }));
    window.dispatchEvent(new CustomEvent(NOTIFICATION_POLL_EVENT));
  }, [sessionId]);

  useEffect(() => {
    if (scenarioTitleProp) {
      setScenarioTitle(scenarioTitleProp);
      return;
    }
    let cancelled = false;
    (async () => {
      const res = await api.get<{ metadata?: { scenario_title?: string } }>(
        `/api/training/sessions/${sessionId}`,
      );
      if (cancelled || !res.data) return;
      const t = res.data.metadata?.scenario_title;
      if (t) setScenarioTitle(t);
      else if (!cancelled) setScenarioTitle('Voice practice');
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, scenarioTitleProp]);

  const goToFeedback = useCallback(() => setStep('feedback'), []);
  const goToReport = useCallback(() => setStep('report'), []);

  const defaultGoHome = useCallback(() => {
    router.push('/training');
  }, [router]);

  if (step === 'transition') {
    return (
      <TransitionScreen
        personaName={personaName}
        durationSeconds={durationSeconds}
        onComplete={goToFeedback}
      />
    );
  }

  if (step === 'feedback') {
    return (
      <FeedbackForm
        sessionId={sessionId}
        scenarioTitle={scenarioTitle}
        personaName={personaName}
        onSubmit={goToReport}
        onSkip={goToReport}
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
