'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { RankPriorityScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, shakeTransition } from './checkpointMotion';
import { pickCheckpointRetryNudge } from './checkpointRetryFeedback';
import { CheckpointChrome } from './CheckpointChrome';
import { checkpointCoachProps } from './checkpointCoachProps';
import { pulseCheckpointOutcome } from './pulseCheckpointOutcome';
import type { CheckpointInteractionProps } from './checkpointInteractionProps';
import { cpPrimaryBtn, cpPrimaryBtnDone, cpSurface, cpSurfaceSuccess } from './checkpointUi';

export interface RankByPriorityCheckpointProps extends CheckpointInteractionProps {
  screen: RankPriorityScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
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
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
  mode = 'screen',
  onIncorrect,
  explanation,
}: RankByPriorityCheckpointProps) {
  const config = screen.payload;
  const teach =
    (typeof explanation === 'string' && explanation.trim()) ||
    (typeof (config as { explanation?: string }).explanation === 'string'
      ? String((config as { explanation?: string }).explanation).trim()
      : '');
  const items = useMemo(() => {
    const raw = Array.isArray(config.items) ? config.items : [];
    return raw
      .map((item, index) => ({
        id: String(item?.id || `item-${index + 1}`),
        text: String(item?.text ?? '').trim(),
      }))
      .filter((item) => item.text.length > 0);
  }, [config.items]);
  const correctOrder = useMemo(() => items.map((i) => i.id), [items]);
  const byId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of items) map[item.id] = item.text;
    return map;
  }, [items]);

  const [order, setOrder] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [shake, setShake] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    doneRef.current = false;
    setStatus('idle');
    setNudge(null);
    if (correctOrder.length < 2) {
      setOrder(correctOrder);
      return;
    }
    let shuffled = shuffle(correctOrder);
    if (shuffled.every((id, i) => id === correctOrder[i])) {
      shuffled = [...shuffled.slice(1), shuffled[0]];
    }
    setOrder(shuffled);
  }, [correctOrder]);

  if (items.length === 0) {
    return (
      <CheckpointChrome
        mode={mode}
        title="Checkpoint · Rank by priority"
        moduleId={moduleId}
        status="idle"
        coach={checkpointCoachProps(screen, variant)}
      >
        <p className="text-sm text-[color:var(--t2)]">
          Add items in the editor to preview this ranking.
        </p>
      </CheckpointChrome>
    );
  }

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
    setNudge(null);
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
      setNudge(null);
      doneRef.current = true;
      pulseCheckpointOutcome(setStatus, 'correct');
      onComplete();
    } else {
      const nextNudge = pickCheckpointRetryNudge('rank');
      setNudge(nextNudge);
      pulseCheckpointOutcome(setStatus, 'wrong');
      setShake(true);
      window.setTimeout(() => setShake(false), 360);
      onIncorrect?.({
        correct: false,
        explanation: teach,
        nudge: nextNudge,
      });
    }
  }

  return (
    <CheckpointChrome
      mode={mode}
      title="Checkpoint · Rank by priority"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage="Priority order locked."
      coach={checkpointCoachProps(screen, variant, 'Rank these in the right priority order.')}
    >
      <p className="text-sm text-[color:var(--t2)]">
        {config.prompt ??
          'Drag to rank these by importance — highest priority at the top.'}
      </p>

      <motion.ol
        className="mt-5 space-y-2.5"
        animate={shake ? { x: [0, -4, 4, -3, 3, 0] } : { x: 0 }}
        transition={shakeTransition}
      >
        {order.filter((id) => byId[id]).map((id, index) => (
          <motion.li key={id} layout transition={{ duration: 0.2, ease: 'easeOut' }}>
            <div
              draggable={!doneRef.current}
              onDragStart={(e) => handleDragStart(id, e)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => onDropOn(id, e)}
              onDragEnd={() => setDraggingId(null)}
              className={cn(
                'flex cursor-grab items-start gap-3 px-4 py-3 active:cursor-grabbing',
                cpSurface,
                'transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out',
                draggingId === id &&
                  'scale-[1.02] opacity-90 shadow-[0_8px_20px_hsl(var(--foreground)/0.1)]',
                status === 'correct' && cpSurfaceSuccess,
              )}
              style={
                status === 'correct'
                  ? undefined
                  : draggingId === id
                    ? { transform: `scale(${CHECKPOINT_MOTION.liftScale})` }
                    : undefined
              }
            >
              <span className="mt-0.5 w-5 text-xs font-bold tabular-nums text-[color:var(--t2)]">
                {index + 1}
              </span>
              <span className="text-sm leading-snug text-[color:var(--t1)]">{byId[id]}</span>
            </div>
          </motion.li>
        ))}
      </motion.ol>

      <button
        type="button"
        onClick={check}
        disabled={doneRef.current || items.length < 2}
        className={cn('mt-5', doneRef.current ? cpPrimaryBtnDone : cpPrimaryBtn)}
      >
        {doneRef.current ? 'Locked in' : 'Check ranking'}
      </button>
    </CheckpointChrome>
  );
}
