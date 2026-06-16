/**
 * Stable per-onboarding RAG session id.
 *
 * Onboarding runs before an org/user exists, so document ingestion is scoped by a
 * client-generated session id persisted for the browser session. The same id is sent
 * to /ingest and used to read the AutofillMap.
 */

const STORAGE_KEY = 'onboarding_rag_session_id';

function randomId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    /* fall through */
  }
  return `rag-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOnboardingRagSessionId(): string {
  if (typeof window === 'undefined') return randomId();
  try {
    const existing = window.sessionStorage.getItem(STORAGE_KEY);
    if (existing) return existing;
    const fresh = randomId();
    window.sessionStorage.setItem(STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return randomId();
  }
}

export function resetOnboardingRagSessionId(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
