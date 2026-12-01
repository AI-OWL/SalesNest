'use client';

import {
  checkpointSessionUsesFallback,
  payloadMarksContentFallback,
} from './checkpointPlaceholder';
import type { PostReadCheck } from './checkpointQuestionContract';

function payloadHasFallback(payload: Record<string, unknown> | null | undefined): boolean {
  if (!payload) return false;
  if (payloadMarksContentFallback(payload)) return true;
  if (checkpointSessionUsesFallback(payload as PostReadCheck)) return true;
  const prc = payload.postReadCheck;
  if (prc && typeof prc === 'object' && !Array.isArray(prc)) {
    const pack = prc as Record<string, unknown>;
    if (payloadMarksContentFallback(pack)) return true;
    if (checkpointSessionUsesFallback(pack as PostReadCheck)) return true;
  }
  return false;
}

/** Amber strip for admin / content-review preview when a block uses catalog fallback data. */
export function AdminContentFallbackStrip({
  payload,
}: {
  payload?: Record<string, unknown> | null;
}) {
  if (!payloadHasFallback(payload)) return null;
  return (
    <p
      className="mb-4 rounded-xl border border-[color:color-mix(in_oklab,var(--a)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-3 text-sm text-[color:var(--a)]"
      role="status"
    >
      This block is using fallback or placeholder content — regenerate it before learners see this
      screen.
    </p>
  );
}