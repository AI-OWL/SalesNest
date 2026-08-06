'use client';

import { useMemo, useRef, useState, type DragEvent } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { RankByPriorityConfig } from '../sandboxCheckpoints';
import { SANDBOX_MOTION, shakeTransition } from '../sandboxMotion';
import { pickSandboxRetryNudge } from '../sandboxRetryFeedback';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface RankByPriorityCheckpointProps {
  config: RankByPriorityConfig;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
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
  onOutcome,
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
    if (shuffled.every((id, i) => id === correctOrder[i]) && shuffled.length > 1) {
      shuffled = [...shuffled.slice(1), shuffled[0]];
    }
    return shuffled;
  });
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [shake, setShake] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  if (variant === 'admin') return null;

  function handleDragStart(id: string, e: DragEvent) {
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
      setNudge(null);
      doneRef.current = true;
      onOutcome?.('correct');
      onComplete();
    } else {
      setStatus('wrong');
      onOutcome?.('wrong');
      setNudge(pickSandboxRetryNudge('rank'));
      setShake(true);
      window.setTimeout(() => setShake(false), 360);
    }
  }

  return (
    <SandboxCheckpointShell title="Checkpoint · Rank by priority">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        {config.prompt ??
          'Drag to rank these by importance — highest priority at the top.'}
      </p>

      <motion.ol
        className="mt-4 space-y-2"
        animate={shake ? { x: [0, -4, 4, -3, 3, 0] } : { x: 0 }}
        transition={shakeTransition}
      >
        {order.map((id, index) => (
          <motion.li key={id} layout transition={{ duration: 0.2, ease: 'easeOut' }}>
            <div
              draggable={!doneRef.current}
              onDragStart={(e) => handleDragStart(id, e)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => onDropOn(id, e)}
              onDragEnd={() => setDraggingId(null)}
              className={cn(
                'flex cursor-grab items-start gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 active:cursor-grabbing',
                'transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out',
                draggingId === id &&
                  'scale-[1.04] opacity-90 shadow-[0_8px_20px_hsl(var(--foreground)/0.12)]',
                status === 'correct' &&
                  'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))]',
              )}
              style={
                status === 'correct'
                  ? undefined
                  : draggingId === id
                    ? { transform: `scale(${SANDBOX_MOTION.liftScale})` }
                    : undefined
              }
            >
              <span className="mt-0.5 text-xs font-bold tabular-nums text-[color:var(--t2)]">
                {index + 1}
              </span>
              <span className="text-sm text-[color:var(--t1)]">{byId[id]}</span>
            </div>
          </motion.li>
        ))}
      </motion.ol>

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

      {status === 'wrong' && nudge ? (
        <p className="mt-2 text-sm text-[color:var(--a)]">{nudge}</p>
      ) : null}
      {status === 'correct' ? (
        <motion.p
          className="mt-2 text-sm text-[color:var(--blue)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.22 }}
        >
          Priority order locked.
        </motion.p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
