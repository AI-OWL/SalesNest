'use client';

import { useMemo, useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/utils';
import type { TrafficLightConfig } from '../sandboxCheckpoints';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

type Zone = 'green' | 'yellow' | 'red' | 'pool';

export interface TrafficLightCheckpointProps {
  config: TrafficLightConfig;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
}

const ZONE_META: Record<
  'green' | 'yellow' | 'red',
  { labelKey: 'greenLabel' | 'yellowLabel' | 'redLabel'; accent: string; border: string }
> = {
  green: {
    labelKey: 'greenLabel',
    accent: 'border-[color:var(--g)] bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s1))]',
    border: 'border-[color:var(--g)]',
  },
  yellow: {
    labelKey: 'yellowLabel',
    accent: 'border-[color:var(--a)] bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s1))]',
    border: 'border-[color:var(--a)]',
  },
  red: {
    labelKey: 'redLabel',
    accent: 'border-[color:var(--ab)] bg-[color:var(--at)]',
    border: 'border-[color:var(--ab)]',
  },
};

export function TrafficLightCheckpoint({
  config,
  onComplete,
  variant = 'learner',
}: TrafficLightCheckpointProps) {
  const [placements, setPlacements] = useState<Record<string, Zone>>(() => {
    const init: Record<string, Zone> = {};
    for (const item of config.items) init[item.id] = 'pool';
    return init;
  });
  const [nudge, setNudge] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const doneRef = useRef(false);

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

  if (variant === 'admin') return null;

  function tryPlace(itemId: string, zone: 'green' | 'yellow' | 'red') {
    if (doneRef.current) return;
    const item = config.items.find((i) => i.id === itemId);
    if (!item) return;

    if (item.zone === zone) {
      setNudge(null);
      setPlacements((prev) => {
        const next = { ...prev, [itemId]: zone };
        const allCorrect = config.items.every((i) => next[i.id] === i.zone);
        if (allCorrect && !doneRef.current) {
          doneRef.current = true;
          onComplete();
        }
        return next;
      });
    } else {
      const label =
        zone === 'green'
          ? config.greenLabel
          : zone === 'yellow'
            ? config.yellowLabel
            : config.redLabel;
      setNudge(`Not quite — that line doesn't belong in "${label}".`);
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

  const allDone = config.items.every((i) => placements[i.id] === i.zone);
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

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {zones.map((zone) => (
          <div
            key={zone.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDropZone(zone.key)}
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
                <div
                  key={item.id}
                  className={cn(
                    'rounded-lg border px-2.5 py-2 text-sm text-[color:var(--t1)]',
                    ZONE_META[zone.key].accent,
                  )}
                >
                  {item.text}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[color:var(--t2)]">
          Pool
        </p>
        {byZone.pool.length === 0 ? (
          <p className="text-sm text-[color:var(--t2)]">All lines placed.</p>
        ) : (
          byZone.pool.map((item) => (
            <div
              key={item.id}
              draggable={!doneRef.current}
              onDragStart={(e) => {
                setDraggingId(item.id);
                e.dataTransfer.setData('text/plain', item.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => setDraggingId(null)}
              className={cn(
                'cursor-grab rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sm text-[color:var(--t1)] active:cursor-grabbing',
                draggingId === item.id && 'opacity-60',
              )}
            >
              {item.text}
            </div>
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
