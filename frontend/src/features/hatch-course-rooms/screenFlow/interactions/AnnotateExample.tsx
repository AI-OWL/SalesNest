'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { StandardReadMoment } from '../standardReadTypes';
import type { InteractionBaseProps } from './types';

const fontApp = 'var(--font-app)';

export interface AnnotateExampleProps extends InteractionBaseProps {
  quote: StandardReadMoment;
  avoid?: StandardReadMoment;
}

type SpanPiece =
  | { kind: 'plain'; text: string }
  | { kind: 'target'; text: string; id: string };

/**
 * TODO(pass-2): replace bold-marker heuristic with authored gold spans in content JSON.
 * Pass 1: prefer markdown bold spans; else first meaningful clause (before dash / . / ,).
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

  // Fallback: first meaningful clause (no authored bold spans).
  // Short opener + em/en dash ("Fair — compared to…") → use the phrase after the dash.
  const cleaned = text.replace(/\*\*/g, '').trim();
  const afterDash = cleaned.match(/^.{1,24}?\s+[—–-]\s+(.+)$/);
  const clauseMatch = cleaned.match(/^(.{12,}?)(?:\s+[—–-]\s+|[.!?](?:\s|$)|,\s+)/);
  const targetText = (
    afterDash?.[1]?.replace(/[.?!]+$/, '').trim() ||
    clauseMatch?.[1] ||
    cleaned.slice(0, Math.min(48, cleaned.length))
  ).trim();
  if (!targetText) {
    return { pieces: [{ kind: 'plain', text: cleaned }], targetIds: [] };
  }
  const idx = cleaned.indexOf(targetText);
  const id = 'span-0';
  const out: SpanPiece[] = [];
  if (idx > 0) out.push({ kind: 'plain', text: cleaned.slice(0, idx) });
  out.push({ kind: 'target', text: targetText, id });
  if (idx + targetText.length < cleaned.length) {
    out.push({ kind: 'plain', text: cleaned.slice(idx + targetText.length) });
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
      onArtifact?.({
        sourceFormat: 'annotate_example',
        content: text,
        label: quote.label || 'Key phrase',
      });
      onComplete();
    } else {
      setStatus('wrong');
    }
  }

  // If no tappable targets, complete on acknowledgment.
  if (targetIds.length === 0) {
    return (
      <div className="space-y-3" style={{ fontFamily: fontApp }}>
        <p className="text-sm font-semibold text-[color:var(--blue)]">
          {quote.label || 'Say this'}
        </p>
        <p className="text-[15px] leading-relaxed text-[color:var(--t1)]">{quote.text}</p>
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
        <p className="text-[15px] leading-relaxed text-[color:var(--t1)]">
          {pieces.map((piece, i) => {
            if (piece.kind === 'plain') {
              return <span key={`p-${i}`}>{piece.text}</span>;
            }
            const isSel = selected === piece.id;
            return (
              <button
                key={piece.id}
                type="button"
                onClick={() => pick(piece.id, piece.text)}
                className={cn(
                  'mx-0.5 rounded px-1 underline decoration-dotted underline-offset-2',
                  'hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)]',
                  isSel && status === 'correct' && 'bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)]',
                  isSel && status === 'wrong' && 'bg-[color:color-mix(in_oklab,var(--a)_18%,transparent)]',
                )}
              >
                {piece.text}
              </button>
            );
          })}
        </p>
        {quote.caption ? (
          <p className="mt-3 text-[13px] text-[color:var(--t2)]">{quote.caption}</p>
        ) : null}
      </div>
      {status === 'wrong' ? (
        <p className="text-sm text-[color:var(--a)]">Not that one — try another phrase.</p>
      ) : null}
      {status === 'correct' ? (
        <p className="text-sm text-[color:var(--blue)]">That’s the lever in this line.</p>
      ) : null}
    </div>
  );
}
