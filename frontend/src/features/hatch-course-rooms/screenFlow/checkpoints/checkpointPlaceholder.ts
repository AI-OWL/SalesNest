/**
 * Detect catalog / generation fallback checkpoint packs (knowledge_check + postReadCheck).
 * Mirrors apps/api/app/features/hatch_courses/checkpoint_content_gate.py.
 */

import type { PostReadCheck } from './checkpointQuestionContract';

export const CONTENT_FALLBACK_FLAG = '__contentFallback';

const PLACEHOLDER_ID_RE = /^(kc-)?placeholder-\d+$/i;
const PLACEHOLDER_TAUGHT_RE = /^placeholder\s*[—–-]/i;

export function payloadMarksContentFallback(
  payload: Record<string, unknown> | null | undefined,
): boolean {
  if (!payload || typeof payload !== 'object') return false;
  if (payload[CONTENT_FALLBACK_FLAG] === true) return true;
  return false;
}

export function checkpointItemUsesFallback(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const row = item as Record<string, unknown>;
  const id = String(row.id ?? '').trim();
  if (id && PLACEHOLDER_ID_RE.test(id)) return true;
  const taught = String(row.taughtPoint ?? row.taught_point ?? '').trim();
  if (taught && PLACEHOLDER_TAUGHT_RE.test(taught)) return true;
  return false;
}

/** True when the session is a catalog placeholder, not lesson-grounded checks. */
export function checkpointSessionUsesFallback(
  session: PostReadCheck | null | undefined,
): boolean {
  if (!session || typeof session !== 'object') return false;
  const row = session as Record<string, unknown>;
  if (row[CONTENT_FALLBACK_FLAG] === true) return true;
  const items = Array.isArray(row.items) ? row.items : [];
  if (!items.length) return false;
  return items.every(checkpointItemUsesFallback);
}