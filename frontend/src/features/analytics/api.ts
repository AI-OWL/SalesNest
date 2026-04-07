/**
 * User analytics coach endpoints (prep notes, micro-insights, peer compare).
 */

import { api } from '@/lib/api/authFetch';

export async function postSessionPrepNote(scenarioTitle?: string | null) {
  return api.post<{ note: string }>('/api/analytics/session-prep-note', {
    scenario_title: scenarioTitle ?? null,
  });
}

export async function postSessionMicroInsight(sessionId: string) {
  return api.post<{ insight: string }>('/api/analytics/session-micro-insight', {
    session_id: sessionId,
  });
}

export async function getCompareWithPeer(peerUserId: string) {
  return api.get<{
    my_stats: Record<string, unknown>;
    peer_stats: Record<string, unknown>;
    gap_analysis: Record<string, unknown>;
    ai_advice: string;
    specific_exercises: string[];
  }>(`/api/analytics/compare-with-peer?peer_user_id=${encodeURIComponent(peerUserId)}`);
}
