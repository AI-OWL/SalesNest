import { repAnalyticsHref } from '@/features/analytics/rep/repAnalyticsNav';

export type TrainingPracticeHistoryVariant = 'rep' | 'admin';

export function trainingPracticeHistoryPaths(variant: TrainingPracticeHistoryVariant) {
  if (variant === 'admin') {
    const listHref = '/training/history';
    return {
      listHref,
      transcriptHref: (sessionId: string) => `/training/${encodeURIComponent(sessionId)}/transcript`,
      feedbackHref: (sessionId: string) =>
        `/training/${encodeURIComponent(sessionId)}/results?return_to=${encodeURIComponent(listHref)}`,
      practiceHref: '/training',
      analyticsHref: '/analytics?section=training-calls',
    };
  }
  return {
    listHref: '/hatch/learn/history',
    transcriptHref: (sessionId: string) =>
      `/hatch/learn/training/${encodeURIComponent(sessionId)}/transcript`,
    feedbackHref: (sessionId: string) => `/hatch/learn/history/${encodeURIComponent(sessionId)}`,
    practiceHref: '/training',
    analyticsHref: repAnalyticsHref('training-calls'),
  };
}
