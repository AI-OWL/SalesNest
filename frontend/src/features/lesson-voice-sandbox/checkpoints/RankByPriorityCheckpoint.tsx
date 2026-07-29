'use client';

import { useMemo, useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/utils';
import type { RankByPriorityConfig } from '../sandboxCheckpoints';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface RankByPriorityCheckpointProps {
  config: RankByPriorityConfig;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function RankByPriorityCheckpoint({
  config,
  onComplete,
  variant = 'learner',
}: RankByPriorityCheckpointProps) {
  const correctOrder = config.items.map((i) => i.id);
  const byId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of config.items) map[item.id] = item.text;
    return map;
  }, [config.items]);

  const [order, setOrder] = useState<string[]>(() => {
    let shuffled = shuffle(correctOrder);
    // Avoid starting already correct
    if (shuffled.every((id, i) => id === correctOrder[i]) && shuffled.length > 1) {
      shuffled = [...shuffled.slice(1), shuffled[0]];
    }
    return shuffled;
  });
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const doneRef = useRef(false);

  if (variant === 'admin') return null;

  function onDragStart(id: string, e: DragEvent) {
    if (doneRef.current) return;
    setDraggingId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  }

  function onDropOn(targetId: string, e: DragEvent) {
    e.preventDefault();
    const fromId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    if (!fromId || fromId === targetId || doneRef.current) return;
    setStatus('idle');
    setOrder((prev) => {
      const next = [...prev];
      const from = next.indexOf(fromId);
      const to = next.indexOf(targetId);
      if (from < 0 || to < 0) return prev;
      next.splice(from, 1);
      next.splice(to, 0, fromId);
      return next;
    });
  }

  function check() {
    if (doneRef.current) return;
    const ok = order.every((id, i) => id === correctOrder[i]);
    if (ok) {
      setStatus('correct');
      doneRef.current = true;
      onComplete();
    } else {
      setStatus('wrong');
    }
  }

  return (
    <SandboxCheckpointShell title="Checkpoint · Rank by priority">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        {config.prompt ??
          'Drag to rank these by importance — highest priority at the top.'}
      </p>

      <ol className="mt-4 space-y-2">
        {order.map((id, index) => (
          <li key={id}>
            <div
              draggable={!doneRef.current}
              onDragStart={(e) => onDragStart(id, e)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => onDropOn(id, e)}
              onDragEnd={() => setDraggingId(null)}
              className={cn(
                'flex cursor-grab items-start gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 active:cursor-grabbing',
                draggingId === id && 'opacity-55',
                status === 'correct' &&
                  'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))]',
              )}
            >
              <span className="mt-0.5 text-xs font-bold tabular-nums text-[color:var(--t2)]">
                {index + 1}
              </span>
              <span className="text-sm text-[color:var(--t1)]">{byId[id]}</span>
            </div>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={check}
        disabled={doneRef.current}
        className={cn(
          'mt-4 rounded-lg px-4 py-2 text-sm font-semibold transition-colors',
          doneRef.current
            ? 'bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] text-[color:var(--blue)]'
            : 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]',
        )}
      >
        {doneRef.current ? 'Locked in' : 'Check ranking'}
      </button>

      {status === 'wrong' ? (
        <p className="mt-2 text-sm text-[color:var(--a)]">
          Not quite — rethink which signal carries the most weight.
        </p>
      ) : null}
      {status === 'correct' ? (
        <p className="mt-2 text-sm text-[color:var(--blue)]">Priority order locked.</p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
