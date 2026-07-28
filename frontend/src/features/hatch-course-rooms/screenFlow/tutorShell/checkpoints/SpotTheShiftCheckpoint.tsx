'use client';

import { cn } from '@/lib/utils';
import type { StandardReadMoment } from '../../standardReadTypes';
import { AnnotateExample } from '../../interactions/AnnotateExample';
import {
  prepareSpotTheShiftQuote,
  wrapLeverInBold,
} from '../repLever';

const fontApp = 'var(--font-app)';

export interface SpotTheShiftCheckpointProps {
  quote: StandardReadMoment;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
}

/**
 * Embedded tap-the-phrase on a strong response — reuses AnnotateExample logic.
 */
export function SpotTheShiftCheckpoint({
  quote,
  onComplete,
  variant = 'learner',
}: SpotTheShiftCheckpointProps) {
  if (variant === 'admin') return null;

  return (
    <div
      className={cn(
        'rounded-xl border border-[color:var(--bb)] border-l-[3px] border-l-[color:var(--blue)]',
        'bg-[color:var(--bt)] p-4',
      )}
      style={{ fontFamily: fontApp }}
    >
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
        Checkpoint · Spot the shift
      </p>
      <AnnotateExample quote={quote} onComplete={onComplete} variant={variant} />
    </div>
  );
}

/** Pull a strong-response line from examples-shaped content for AnnotateExample. */
export function extractStrongResponseQuote(
  moments: StandardReadMoment[],
  rawContent: Record<string, unknown>,
): StandardReadMoment | null {
  const candidates: string[] = [];

  for (const m of moments) {
    if (m.kind === 'quote' && m.text.trim()) candidates.push(m.text.trim());
  }

  candidates.push(...digGoodStrings(rawContent));

  for (const m of moments) {
    if (m.kind === 'point' && m.text.trim()) candidates.push(m.text.trim());
  }

  for (const raw of candidates) {
    const prep = prepareSpotTheShiftQuote(raw);
    if (!prep) continue;
    return {
      kind: 'quote',
      label: 'Strong response',
      text: wrapLeverInBold(prep.display, prep.lever),
    };
  }
  return null;
}

function digGoodStrings(raw: Record<string, unknown>): string[] {
  const out: string[] = [];
  const visit = (value: unknown) => {
    if (typeof value === 'string' && value.trim()) {
      out.push(value.trim());
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value && typeof value === 'object') {
      const row = value as Record<string, unknown>;
      for (const key of [
        'good_example',
        'goodExample',
        'goodResponse',
        'good_response',
        'dialogue',
        'body',
        'text',
        'content',
      ]) {
        if (key in row) visit(row[key]);
      }
    }
  };
  visit(raw);
  return out;
}
