'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { StandardReadMoment } from '../standardReadTypes';
import type { InteractionBaseProps } from './types';
import {
  extractLeverPhrase,
  extractRepSpeech,
  prepareSpotTheShiftQuote,
} from '../tutorShell/repLever';

const fontApp = 'var(--font-app)';

export interface AnnotateExampleProps extends InteractionBaseProps {
  quote: StandardReadMoment;
  avoid?: StandardReadMoment;
  /** Optional mascot reaction hook (correct / wrong phrase tap). */
  onOutcome?: (result: 'correct' | 'wrong') => void;
}

type SpanPiece =
  | { kind: 'plain'; text: string }
  | { kind: 'target'; text: string; id: string };

/**
 * Prefer authored **bold** spans. Else isolate the rep's lever phrase —
 * never fall back to "first clause before a comma" (that lands on buyer/setup).
 * Returns no targets when confidence is low (caller shows Got-it ack).
 */
function extractTargetSpans(text: string): { pieces: SpanPiece[]; targetIds: string[] } {
  const boldPattern = /\*\*([\s\S]+?)\*\*/g;
  const pieces: SpanPiece[] = [];
  const targetIds: string[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let n = 0;

  while ((match = boldPattern.exec(text)) !== null) {
    if (match.index > last) {
      pieces.push({ kind: 'plain', text: text.slice(last, match.index) });
    }
    const id = `span-${n++}`;
    targetIds.push(id);
    pieces.push({ kind: 'target', text: match[1], id });
    last = match.index + match[0].length;
  }

  if (targetIds.length > 0) {
    if (last < text.length) pieces.push({ kind: 'plain', text: text.slice(last) });
    return { pieces, targetIds };
  }

  const cleaned = text.replace(/\*\*/g, '').trim();
  // Prefer full prepare (rep speech + lever); else lever within already-isolated speech.
  const prep = prepareSpotTheShiftQuote(cleaned);
  const speech = prep?.display ?? extractRepSpeech(cleaned) ?? cleaned;
  const lever = prep?.lever ?? extractLeverPhrase(speech);

  if (!lever || !speech.includes(lever)) {
    return { pieces: [{ kind: 'plain', text: cleaned }], targetIds: [] };
  }

  const display = speech === cleaned ? cleaned : speech;
  const idx = display.indexOf(lever);
  const id = 'span-0';
  const out: SpanPiece[] = [];
  if (idx > 0) out.push({ kind: 'plain', text: display.slice(0, idx) });
  out.push({ kind: 'target', text: lever, id });
  if (idx + lever.length < display.length) {
    out.push({ kind: 'plain', text: display.slice(idx + lever.length) });
  }
  return { pieces: out, targetIds: [id] };
}

/**
 * Show the good example (labeled, not hidden). Rep taps the phrase that makes it work.
 * Deliberately avoids good-vs-bad judgment scoring (PitchJudge territory).
 */
export function AnnotateExample({
  quote,
  avoid: _avoid,
  onComplete,
  onArtifact,
  onOutcome,
  variant = 'learner',
}: AnnotateExampleProps) {
  const { pieces, targetIds } = useMemo(
    () => extractTargetSpans(quote.text),
    [quote.text],
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const doneRef = useRef(false);

  useEffect(() => {
    if (variant === 'admin' && !doneRef.current) {
      doneRef.current = true;
      onComplete();
    }
  }, [variant, onComplete]);

  function pick(id: string, text: string) {
    if (doneRef.current) return;
    setSelected(id);
    if (targetIds.includes(id)) {
      setStatus('correct');
      doneRef.current = true;
      onOutcome?.('correct');
      onArtifact?.({
        sourceFormat: 'annotate_example',
        content: text,
        label: quote.label || 'Key phrase',
      });
      onComplete();
    } else {
      setStatus('wrong');
      onOutcome?.('wrong');
    }
  }

  // If no tappable targets, complete on acknowledgment.
  if (targetIds.length === 0) {
    return (
      <div className="space-y-3" style={{ fontFamily: fontApp }}>
        <p className="text-sm font-semibold text-[color:var(--blue)]">
          {quote.label || 'Say this'}
        </p>
        <p className="text-sn-base leading-relaxed text-[color:var(--t1)]">{quote.text}</p>
        <button
          type="button"
          className="rounded-md bg-[color:var(--blue)] px-3 py-2 text-sm font-medium text-white"
          onClick={() => {
            if (doneRef.current) return;
            doneRef.current = true;
            onArtifact?.({
              sourceFormat: 'annotate_example',
              content: quote.text,
              label: quote.label || 'Example',
            });
            onComplete();
          }}
        >
          Got it
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4" style={{ fontFamily: fontApp }}>
      <p className="text-sm text-[color:var(--t2)]">
        Tap the phrase that makes this line work.
      </p>
      <div className="rounded-xl border border-[color:var(--line2)] border-l-4 border-l-[color:var(--blue)] bg-[color:var(--s1)] p-5">
        <p className="mb-3 text-sm font-semibold text-[color:var(--blue)]">
          {quote.label || 'Say this'}
        </p>
        <p className="text-sn-base leading-relaxed">
          {pieces.map((piece, i) => {
            if (piece.kind === 'plain') {
              return (
                <span key={`p-${i}`} className="text-[color:var(--t2)]">
                  {piece.text}
                </span>
              );
            }
            const isSel = selected === piece.id;
            return (
              <button
                key={piece.id}
                type="button"
                onClick={() => pick(piece.id, piece.text)}
                className={cn(
                  'mx-0.5 inline rounded-md px-1.5 py-0.5 align-baseline font-medium text-[color:var(--t1)]',
                  'bg-[color:var(--bt)] ring-1 ring-inset ring-[color:var(--bb)]',
                  'transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)] hover:ring-[color:var(--blue)]',
                  'active:bg-[color:color-mix(in_oklab,var(--blue)_24%,transparent)]',
                  isSel &&
                    status === 'correct' &&
                    'bg-[color:color-mix(in_oklab,var(--blue)_22%,transparent)] ring-[color:var(--blue)]',
                  isSel &&
                    status === 'wrong' &&
                    'bg-[color:var(--rt)] ring-[color:color-mix(in_oklab,var(--r)_40%,var(--line2))]',
                )}
              >
                {piece.text}
              </button>
            );
          })}
        </p>
        {quote.caption ? (
          <p className="mt-3 text-sn-sm text-[color:var(--t2)]">{quote.caption}</p>
        ) : null}
      </div>
      {status === 'wrong' ? (
        <p className="text-sm text-[color:var(--r)]">Not that one — try another phrase.</p>
      ) : null}
      {status === 'correct' ? (
        <p className="text-sm text-[color:var(--g)]">That’s the lever in this line.</p>
      ) : null}
    </div>
  );
}
