'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/utils';
import type { InteractionBaseProps } from './types';

const fontApp = 'var(--font-app)';

export interface OrderTheFlowProps extends InteractionBaseProps {
  items: string[];
  label?: string;
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Drag items into correct order; Check validates against the authored sequence. */
export function OrderTheFlow({
  items,
  label,
  onComplete,
  onArtifact,
  variant = 'learner',
}: OrderTheFlowProps) {
  const correct = useMemo(() => items.filter(Boolean), [items]);
  const [order, setOrder] = useState<string[]>(() => {
    const shuffled = shuffle(correct);
    // Avoid accidentally starting in the correct order.
    if (shuffled.length > 1 && shuffled.every((v, i) => v === correct[i])) {
      return [...shuffled].reverse();
    }
    return shuffled;
  });
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const doneRef = useRef(false);

  useEffect(() => {
    if (variant === 'admin' && !doneRef.current) {
      doneRef.current = true;
      onComplete();
    }
  }, [variant, onComplete]);

  function onDragStart(i: number) {
    setDragIndex(i);
    setChecked(false);
  }

  function onDragOver(e: DragEvent, overIndex: number) {
    e.preventDefault();
    if (dragIndex == null || dragIndex === overIndex) return;
    setOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(overIndex, 0, moved);
      return next;
    });
    setDragIndex(overIndex);
  }

  function onDragEnd() {
    setDragIndex(null);
  }

  function check() {
    const ok = order.length === correct.length && order.every((v, i) => v === correct[i]);
    setChecked(true);
    setIsCorrect(ok);
    if (ok && !doneRef.current) {
      doneRef.current = true;
      onArtifact?.({
        sourceFormat: 'order_the_flow',
        content: order.map((step, i) => `${i + 1}. ${step}`).join('\n'),
        label: label || 'Sequence',
      });
      onComplete();
    }
  }

  return (
    <div className="space-y-4" style={{ fontFamily: fontApp }}>
      <p className="text-sm text-[color:var(--t2)]">
        {label ? `${label} — ` : ''}Drag into the correct order, then check.
      </p>

      <ul className="space-y-2">
        {order.map((item, i) => (
          <li
            key={`${item}-${i}`}
            draggable
            onDragStart={() => onDragStart(i)}
            onDragOver={(e) => onDragOver(e, i)}
            onDragEnd={onDragEnd}
            className={cn(
              'cursor-grab rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 text-sm active:cursor-grabbing',
              dragIndex === i && 'opacity-60',
              checked && isCorrect && 'border-[color:var(--g)] bg-[color:var(--gt)]',
              checked && !isCorrect && 'border-[color:color-mix(in_oklab,var(--r)_40%,var(--line2))] bg-[color:var(--rt)]',
            )}
          >
            <span className="mr-2 font-semibold text-[color:var(--t2)]">{i + 1}.</span>
            {item}
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-3">
        <button
          type="button"
          className="rounded-md bg-[color:var(--blue)] px-4 py-2 text-sm font-medium text-white"
          onClick={check}
        >
          Check order
        </button>
        {checked && !isCorrect ? (
          <p className="text-sm text-[color:var(--r)]">Not quite. Rethink the order, then lock it in.</p>
        ) : null}
        {checked && isCorrect ? (
          <p className="text-sm text-[color:var(--g)]">Correct sequence.</p>
        ) : null}
      </div>
    </div>
  );
}
