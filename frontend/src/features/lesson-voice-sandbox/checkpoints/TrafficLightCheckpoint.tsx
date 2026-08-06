'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { TrafficLightConfig } from '../sandboxCheckpoints';
import { SANDBOX_MOTION, settleTransition, shakeTransition } from '../sandboxMotion';
import { pickSandboxRetryNudge } from '../sandboxRetryFeedback';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

type Zone = 'green' | 'yellow' | 'red' | 'pool';

export interface TrafficLightCheckpointProps {
  config: TrafficLightConfig;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
  variant?: 'learner' | 'admin';
}

const ZONE_META: Record<
  'green' | 'yellow' | 'red',
  { accent: string }
> = {
  green: {
    accent: 'border-[color:var(--g)] bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s1))]',
  },
  yellow: {
    accent: 'border-[color:var(--a)] bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s1))]',
  },
  red: {
    accent: 'border-[color:var(--ab)] bg-[color:var(--at)]',
  },
};

export function TrafficLightCheckpoint({
  config,
  onComplete,
  onOutcome,
  variant = 'learner',
}: TrafficLightCheckpointProps) {
  const [placements, setPlacements] = useState<Record<string, Zone>>(() => {
    const init: Record<string, Zone> = {};
    for (const item of config.items) init[item.id] = 'pool';
    return init;
  });
  const [nudge, setNudge] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [shakingId, setShakingId] = useState<string | null>(null);
  const [pulseZone, setPulseZone] = useState<'green' | 'yellow' | 'red' | null>(null);
  const [justLocked, setJustLocked] = useState<string | null>(null);
  const doneRef = useRef(false);
  const checkKeyRef = useRef('');

  const byZone = useMemo(() => {
    const green: typeof config.items = [];
    const yellow: typeof config.items = [];
    const red: typeof config.items = [];
    const pool: typeof config.items = [];
    for (const item of config.items) {
      const z = placements[item.id] ?? 'pool';
      if (z === 'green') green.push(item);
      else if (z === 'yellow') yellow.push(item);
      else if (z === 'red') red.push(item);
      else pool.push(item);
    }
    return { green, yellow, red, pool };
  }, [config.items, placements]);

  const allPlaced =
    config.items.length > 0 &&
    config.items.every((i) => (placements[i.id] ?? 'pool') !== 'pool');
  const allDone = status === 'correct';

  useEffect(() => {
    if (doneRef.current || !allPlaced) return;

    const key = config.items.map((i) => `${i.id}:${placements[i.id]}`).join('|');
    if (key === checkKeyRef.current) return;
    checkKeyRef.current = key;

    const wrongIds = config.items
      .filter((i) => placements[i.id] !== i.zone)
      .map((i) => i.id);

    if (wrongIds.length === 0) {
      doneRef.current = true;
      setNudge(null);
      setStatus('correct');
      onOutcome?.('correct');
      onComplete();
      return;
    }

    setNudge(pickSandboxRetryNudge('drag-zone'));
    setStatus('wrong');
    onOutcome?.('wrong');
    setShakingId(wrongIds[0] ?? null);
    window.setTimeout(() => setShakingId(null), 420);
    setPlacements((prev) => {
      const next = { ...prev };
      for (const id of wrongIds) next[id] = 'pool';
      return next;
    });
  }, [allPlaced, placements, config.items, onComplete, onOutcome]);

  if (variant === 'admin') return null;

  function place(itemId: string, zone: Zone) {
    if (doneRef.current) return;
    if (!config.items.some((i) => i.id === itemId)) return;

    checkKeyRef.current = '';
    setNudge(null);
    if (status === 'wrong') setStatus('idle');

    if (zone !== 'pool') {
      setJustLocked(itemId);
      setPulseZone(zone);
      window.setTimeout(() => setPulseZone(null), 380);
    }

    setPlacements((prev) => ({ ...prev, [itemId]: zone }));
  }

  function onDropZone(zone: Zone) {
    return (e: DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain') || draggingId;
      setDraggingId(null);
      if (id) place(id, zone);
    };
  }

  function handleDragStart(id: string, e: DragEvent<HTMLDivElement>) {
    if (doneRef.current) return;
    setDraggingId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  }

  const zones = [
    { key: 'green' as const, items: byZone.green, label: config.greenLabel },
    { key: 'yellow' as const, items: byZone.yellow, label: config.yellowLabel },
    { key: 'red' as const, items: byZone.red, label: config.redLabel },
  ];

  return (
    <SandboxCheckpointShell title="Checkpoint · Traffic light">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        {config.prompt ?? 'Drag each line into Green, Yellow, or Red.'}
      </p>
      <p className="mt-1 text-xs text-[color:var(--t3)]">
        Place every line — we check when the pool is empty.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {zones.map((zone) => (
          <motion.div
            key={zone.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDropZone(zone.key)}
            animate={
              pulseZone === zone.key
                ? {
                    boxShadow: [
                      '0 0 0 0 transparent',
                      '0 0 0 3px color-mix(in oklab, var(--blue) 35%, transparent)',
                      '0 0 0 0 transparent',
                    ],
                  }
                : { boxShadow: '0 0 0 0 transparent' }
            }
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className={cn(
              'min-h-[8rem] rounded-xl border border-dashed p-3',
              'border-[color:var(--line2)] bg-[color:var(--s1)]',
            )}
          >
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              {zone.label}
            </p>
            <div className="space-y-2">
              {zone.items.map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ scale: 0.96, opacity: 0.85 }}
                  animate={
                    shakingId === item.id
                      ? { x: [0, -5, 5, -4, 4, 0], scale: 1, opacity: 1 }
                      : justLocked === item.id
                        ? { scale: [1.04, 1], opacity: 1 }
                        : { scale: 1, opacity: 1, x: 0 }
                  }
                  transition={
                    shakingId === item.id ? shakeTransition : settleTransition
                  }
                >
                  <div
                    draggable={!doneRef.current}
                    onDragStart={(e) => handleDragStart(item.id, e)}
                    onDragEnd={() => setDraggingId(null)}
                    className={cn(
                      'cursor-grab rounded-lg border px-2.5 py-2 text-sm text-[color:var(--t1)] active:cursor-grabbing',
                      ZONE_META[zone.key].accent,
                      draggingId === item.id && 'opacity-80',
                    )}
                  >
                    {item.text}
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      <div
        className="mt-4 space-y-2"
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDropZone('pool')}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[color:var(--t2)]">
          Pool
        </p>
        {byZone.pool.length === 0 ? (
          <p className="text-sm text-[color:var(--t2)]">
            {allDone ? 'Locked in — traffic light sorted.' : 'All lines placed — checking…'}
          </p>
        ) : (
          byZone.pool.map((item) => (
            <motion.div
              key={item.id}
              layout
              animate={
                shakingId === item.id
                  ? { x: [0, -5, 5, -4, 4, 0] }
                  : { x: 0 }
              }
              transition={shakingId === item.id ? shakeTransition : { duration: 0.15 }}
            >
              <div
                draggable={!doneRef.current}
                onDragStart={(e) => handleDragStart(item.id, e)}
                onDragEnd={() => setDraggingId(null)}
                className={cn(
                  'cursor-grab rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sm text-[color:var(--t1)] active:cursor-grabbing',
                  'transition-[transform,box-shadow,opacity] duration-150 ease-out',
                  draggingId === item.id &&
                    'scale-[1.04] opacity-90 shadow-[0_8px_20px_hsl(var(--foreground)/0.12)]',
                )}
                style={{
                  transform:
                    draggingId === item.id
                      ? `scale(${SANDBOX_MOTION.liftScale})`
                      : undefined,
                }}
              >
                {item.text}
              </div>
            </motion.div>
          ))
        )}
      </div>

      {nudge && !allDone ? (
        <p className="mt-3 text-sm text-[color:var(--a)]">{nudge}</p>
      ) : null}
      {allDone ? (
        <p className="mt-3 text-sm text-[color:var(--blue)]">Locked in — traffic light sorted.</p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
