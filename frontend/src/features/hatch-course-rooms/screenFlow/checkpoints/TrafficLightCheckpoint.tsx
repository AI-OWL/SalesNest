'use client';

import { useMemo, useRef, useState, type DragEvent } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { TrafficLightScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, settleTransition, shakeTransition } from './checkpointMotion';
import { pickCheckpointRetryNudge } from './checkpointRetryFeedback';
import { CheckpointShell } from './CheckpointShell';
import { checkpointCoachProps } from './checkpointCoachProps';
import { cpSurface } from './checkpointUi';

type Zone = 'green' | 'yellow' | 'red' | 'pool';

export interface TrafficLightCheckpointProps {
  screen: TrafficLightScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

const ZONE_META: Record<
  'green' | 'yellow' | 'red',
  { accent: string; pulse: string; dot: string }
> = {
  green: {
    accent:
      'border-[color:color-mix(in_oklab,var(--g)_45%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s1))]',
    pulse: 'color-mix(in oklab, var(--g) 40%, transparent)',
    dot: 'bg-[color:var(--g)]',
  },
  yellow: {
    accent:
      'border-[color:color-mix(in_oklab,var(--a)_45%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s1))]',
    pulse: 'color-mix(in oklab, var(--a) 40%, transparent)',
    dot: 'bg-[color:var(--a)]',
  },
  red: {
    accent: 'border-[color:var(--ab)] bg-[color:var(--at)]',
    pulse: 'color-mix(in oklab, var(--ab) 40%, transparent)',
    dot: 'bg-[color:var(--ab)]',
  },
};

export function TrafficLightCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
}: TrafficLightCheckpointProps) {
  const config = screen.payload;
  const items = Array.isArray(config.items) ? config.items : [];
  const [placements, setPlacements] = useState<Record<string, Zone>>(() => {
    const init: Record<string, Zone> = {};
    for (const item of items) init[item.id] = 'pool';
    return init;
  });
  const [nudge, setNudge] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [shakingId, setShakingId] = useState<string | null>(null);
  const [pulseZone, setPulseZone] = useState<'green' | 'yellow' | 'red' | null>(null);
  const [justLocked, setJustLocked] = useState<string | null>(null);
  const doneRef = useRef(false);

  const byZone = useMemo(() => {
    const green: typeof items = [];
    const yellow: typeof items = [];
    const red: typeof items = [];
    const pool: typeof items = [];
    for (const item of items) {
      const z = placements[item.id] ?? 'pool';
      if (z === 'green') green.push(item);
      else if (z === 'yellow') yellow.push(item);
      else if (z === 'red') red.push(item);
      else pool.push(item);
    }
    return { green, yellow, red, pool };
  }, [items, placements]);

  const allDone =
    items.length > 0 && items.every((i) => placements[i.id] === i.zone);

  if (variant === 'admin') {
    return (
      <CheckpointShell title="Checkpoint · Traffic light" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">Preview — interaction disabled.</p>
        <p className="mt-2 text-sm text-[color:var(--t1)]">{config.prompt}</p>
        <p className="mt-2 text-xs text-[color:var(--t2)]">{items.length} lines to sort</p>
      </CheckpointShell>
    );
  }

  if (items.length < 3) {
    return (
      <CheckpointShell title="Checkpoint · Traffic light" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing sort items.</p>
      </CheckpointShell>
    );
  }

  function tryPlace(itemId: string, zone: 'green' | 'yellow' | 'red') {
    if (doneRef.current) return;
    const item = items.find((i) => i.id === itemId);
    if (!item) return;

    if (item.zone === zone) {
      setNudge(null);
      setJustLocked(itemId);
      setPulseZone(zone);
      window.setTimeout(() => setPulseZone(null), 380);
      setPlacements((prev) => {
        const next = { ...prev, [itemId]: zone };
        const ok = items.every((i) => next[i.id] === i.zone);
        if (ok && !doneRef.current) {
          doneRef.current = true;
          onComplete();
        }
        return next;
      });
    } else {
      setNudge(pickCheckpointRetryNudge('drag-zone'));
      setShakingId(itemId);
      window.setTimeout(() => setShakingId(null), 360);
      setPlacements((prev) => ({ ...prev, [itemId]: 'pool' }));
    }
  }

  function onDropZone(zone: 'green' | 'yellow' | 'red') {
    return (e: DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain') || draggingId;
      setDraggingId(null);
      if (id) tryPlace(id, zone);
    };
  }

  const zones = [
    { key: 'green' as const, zoneItems: byZone.green, label: config.greenLabel },
    { key: 'yellow' as const, zoneItems: byZone.yellow, label: config.yellowLabel },
    { key: 'red' as const, zoneItems: byZone.red, label: config.redLabel },
  ];

  return (
    <CheckpointShell
      title="Checkpoint · Traffic light"
      moduleId={moduleId}
      status={allDone ? 'correct' : nudge ? 'wrong' : 'idle'}
      nudge={nudge}
      successMessage="Locked in — traffic light sorted."
      {...checkpointCoachProps(screen, variant, 'Sort each line into the right traffic light.')}
    >
      <p className="text-sm text-[color:var(--t2)]">
        {config.prompt ?? 'Drag each line into the right zone.'}
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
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
                      `0 0 0 3px ${ZONE_META[zone.key].pulse}`,
                      '0 0 0 0 transparent',
                    ],
                  }
                : { boxShadow: '0 0 0 0 transparent' }
            }
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className={cn(
              'min-h-[8rem] rounded-2xl border border-dashed p-3',
              'border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s1)_70%,transparent)]',
            )}
          >
            <p className="mb-2.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              <span
                className={cn('h-2 w-2 rounded-full', ZONE_META[zone.key].dot)}
                aria-hidden
              />
              {zone.label}
            </p>
            <div className="space-y-2">
              {zone.zoneItems.map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ scale: 0.96, opacity: 0.85 }}
                  animate={
                    justLocked === item.id
                      ? { scale: [1.04, 1], opacity: 1 }
                      : { scale: 1, opacity: 1 }
                  }
                  transition={settleTransition}
                  className={cn(
                    'rounded-xl border px-2.5 py-2 text-sm text-[color:var(--t1)]',
                    ZONE_META[zone.key].accent,
                  )}
                >
                  {item.text}
                </motion.div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      <div className="mt-6 space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[color:var(--t2)]">
          Pool
        </p>
        {byZone.pool.length === 0 ? (
          <p className="text-sm text-[color:var(--t2)]">All lines placed.</p>
        ) : (
          byZone.pool.map((item) => (
            <motion.div
              key={item.id}
              layout
              animate={shakingId === item.id ? { x: [0, -5, 5, -4, 4, 0] } : { x: 0 }}
              transition={shakingId === item.id ? shakeTransition : { duration: 0.15 }}
            >
              <div
                draggable={!doneRef.current}
                onDragStart={(e: DragEvent<HTMLDivElement>) => {
                  setDraggingId(item.id);
                  e.dataTransfer.setData('text/plain', item.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => setDraggingId(null)}
                className={cn(
                  'cursor-grab px-4 py-2.5 text-sm text-[color:var(--t1)] active:cursor-grabbing',
                  cpSurface,
                  'transition-[transform,box-shadow,opacity] duration-150 ease-out',
                  draggingId === item.id &&
                    'scale-[1.02] opacity-90 shadow-[0_8px_20px_hsl(var(--foreground)/0.1)]',
                )}
                style={{
                  transform:
                    draggingId === item.id
                      ? `scale(${CHECKPOINT_MOTION.liftScale})`
                      : undefined,
                }}
              >
                {item.text}
              </div>
            </motion.div>
          ))
        )}
      </div>
    </CheckpointShell>
  );
}
