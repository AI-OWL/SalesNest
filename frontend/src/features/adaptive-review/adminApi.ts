import { api } from '@/lib/api/authFetch';

export async function listAdminQuestions(reviewStatus = 'pending') {
  return api.get<
    Array<{
      id: string;
      item_id: string;
      item_title: string;
      format: string;
      prompt: string;
      payload: Record<string, unknown>;
      explanation?: string;
      quality_score?: number;
      review_status: string;
      source: string;
      source_text: string;
    }>
  >(`/api/practice/admin/questions?review_status=${encodeURIComponent(reviewStatus)}`);
}

export async function patchAdminQuestion(
  id: string,
  body: { review_status?: string; prompt?: string; explanation?: string },
) {
  return api.patch<{ id: string; review_status: string }>(
    `/api/practice/admin/questions/${id}`,
    body,
  );
}

export async function fetchQuestionAnalytics() {
  return api.get<
    Array<{
      id: string;
      format: string;
      prompt: string;
      attempts: number;
      accuracy: number;
      median_response_ms?: number;
      quality_score?: number;
      flag?: string | null;
    }>
  >('/api/practice/admin/analytics/questions');
}
