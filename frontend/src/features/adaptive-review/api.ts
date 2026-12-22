import { api } from '@/lib/api/authFetch';

export type SessionKind =
  | 'warmup'
  | 'due_review'
  | 'mistakes'
  | 'course_checkin'
  | 'mastery_test'
  | 'cross_course'
  | 'interleaved';

export interface PracticeHub {
  due: number;
  weak: number;
  mistakes: number;
  predicted_forgetting: number;
  mastery_tests_available: number;
  backlog_estimate_days: number;
  backlog_items: number;
  enabled: boolean;
}

export interface PracticeQuestion {
  id: string;
  item_id: string;
  format: string;
  prompt: string;
  payload: Record<string, unknown>;
  hints_available: boolean;
  difficulty: number;
  item_title?: string | null;
}

export interface PracticeSession {
  id: string;
  kind: SessionKind;
  course_id?: string | null;
  lesson_id?: string | null;
  started_at: string;
  questions: PracticeQuestion[];
  backlog_estimate_days: number;
  total: number;
}

export interface AnswerResult {
  correct: boolean;
  score: number;
  explanation?: string | null;
  feedback?: string | null;
  requeue: boolean;
  next_question?: PracticeQuestion | null;
  lesson_deep_link?: string | null;
  attempt_id: string;
}

export interface SessionSummary {
  session_id: string;
  accuracy: number;
  items_strengthened: number;
  items_to_revisit: Array<{
    item_id: string;
    title: string;
    lesson_id?: string | null;
    lesson_path?: string | null;
  }>;
  next_review_at?: string | null;
  xp: number;
  summary: Record<string, unknown>;
}

export interface LoginEvent {
  days_inactive: number;
  suggested_session_kind?: SessionKind | null;
  message?: string | null;
}

export async function fetchPracticeHub() {
  return api.get<PracticeHub>('/api/practice/hub');
}

export async function createPracticeSession(body: {
  kind: SessionKind;
  course_id?: string;
  lesson_id?: string;
}) {
  return api.post<PracticeSession>('/api/practice/sessions', body);
}

export async function submitPracticeAnswer(
  sessionId: string,
  body: {
    question_id: string;
    answer: unknown;
    response_ms: number;
    hint_used?: boolean;
    confidence?: number;
    idempotency_key?: string;
  },
) {
  return api.post<AnswerResult>(`/api/practice/sessions/${sessionId}/answers`, body);
}

export async function completePracticeSession(sessionId: string) {
  return api.post<SessionSummary>(`/api/practice/sessions/${sessionId}/complete`, {});
}

export async function explainPracticeQuestion(questionId: string) {
  return api.post<{ explanation: string; example?: string | null; cached: boolean }>(
    `/api/practice/questions/${questionId}/explain`,
    {},
  );
}

export async function postPracticeLoginEvent() {
  return api.post<LoginEvent>('/api/practice/events/login', {});
}

export async function fetchConceptProgress() {
  return api.get<{
    concepts: Array<{ concept_id: string; name: string; mastery: number }>;
    weak: Array<{ concept_id: string; name: string; mastery: number }>;
    strong: Array<{ concept_id: string; name: string; mastery: number }>;
  }>('/api/practice/progress/concepts');
}

export async function fetchPrerequisiteCheck(courseId: string) {
  return api.get<{
    has_gaps: boolean;
    gaps: Array<{ concept_id: string; name: string; mastery: number }>;
    estimated_minutes: number;
  }>(`/api/practice/courses/${courseId}/prerequisite-check`);
}
