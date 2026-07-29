'use client';

import { useMemo, useRef, useState, useCallback, useLayoutEffect, type PointerEvent as ReactPointerEvent } from 'react';
import { cn } from '@/lib/utils';
import type { ConnectPairsConfig } from '../sandboxCheckpoints';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface ConnectPairsCheckpointProps {
  config: ConnectPairsConfig;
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

type Pt = { x: number; y: number };

export function ConnectPairsCheckpoint({
  config,
  onComplete,
  variant = 'learner',
}: ConnectPairsCheckpointProps) {
  const leftItems = config.pairs;
  const rightItems = useMemo(
    () => shuffle(config.pairs.map((p) => ({ id: p.id, text: p.right }))),
    [config.pairs],
  );

  const [matched, setMatched] = useState<Set<string>>(() => new Set());
  const [nudge, setNudge] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [anchors, setAnchors] = useState<Record<string, { left: Pt; right: Pt }>>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const leftRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rightRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const doneRef = useRef(false);

  const measure = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const br = board.getBoundingClientRect();
    const next: Record<string, { left: Pt; right: Pt }> = {};
    for (const p of config.pairs) {
      const L = leftRefs.current[p.id]?.getBoundingClientRect();
      const R = rightRefs.current[p.id]?.getBoundingClientRect();
      if (!L || !R) continue;
      next[p.id] = {
        left: { x: L.right - br.left, y: L.top + L.height / 2 - br.top },
        right: { x: R.left - br.left, y: R.top + R.height / 2 - br.top },
      };
    }
    setAnchors(next);
  }, [config.pairs]);

  useLayoutEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, matched]);

  if (variant === 'admin') return null;

  function startDrag(id: string, e: ReactPointerEvent) {
    if (doneRef.current || matched.has(id)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setNudge(null);
    setDragFrom(id);
    const board = boardRef.current?.getBoundingClientRect();
    if (board) {
      setCursor({ x: e.clientX - board.left, y: e.clientY - board.top });
    }
  }

  function moveDrag(e: ReactPointerEvent) {
    if (!dragFrom) return;
    const board = boardRef.current?.getBoundingClientRect();
    if (!board) return;
    setCursor({ x: e.clientX - board.left, y: e.clientY - board.top });
  }

  function endDrag(e: ReactPointerEvent) {
    if (!dragFrom) return;
    const from = dragFrom;
    setDragFrom(null);
    setCursor(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }

    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const targetId = el?.closest('[data-pair-right]')?.getAttribute('data-pair-right');
    if (!targetId) return;

    if (targetId === from) {
      setMatched((prev) => {
        const next = new Set(prev);
        next.add(from);
        if (next.size === config.pairs.length && !doneRef.current) {
          doneRef.current = true;
          onComplete();
        }
        return next;
      });
      setNudge(null);
      requestAnimationFrame(measure);
    } else {
      setNudge('Not that match — try another connection.');
    }
  }

  const allDone = matched.size === config.pairs.length;
  const dragStart = dragFrom ? anchors[dragFrom]?.left : null;

  return (
    <SandboxCheckpointShell title="Checkpoint · Connect pairs">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        {config.prompt ?? 'Drag from a left item onto its match on the right.'}
      </p>

      <div ref={boardRef} className="relative mt-4">
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden
        >
          {[...matched].map((id) => {
            const a = anchors[id];
            if (!a) return null;
            return (
              <line
                key={id}
                x1={a.left.x}
                y1={a.left.y}
                x2={a.right.x}
                y2={a.right.y}
                stroke="var(--blue)"
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            );
          })}
          {dragFrom && dragStart && cursor ? (
            <line
              x1={dragStart.x}
              y1={dragStart.y}
              x2={cursor.x}
              y2={cursor.y}
              stroke="var(--blue)"
              strokeWidth={2}
              strokeDasharray="4 4"
              strokeOpacity={0.7}
              strokeLinecap="round"
            />
          ) : null}
        </svg>

        <div className="grid grid-cols-2 gap-8">
          <div className="space-y-2">
            {leftItems.map((item) => {
              const isMatched = matched.has(item.id);
              return (
                <button
                  key={`L-${item.id}`}
                  type="button"
                  ref={(el) => {
                    leftRefs.current[item.id] = el;
                  }}
                  disabled={isMatched || allDone}
                  onPointerDown={(e) => startDrag(item.id, e)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className={cn(
                    'w-full touch-none rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-all',
                    isMatched
                      ? 'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
                    dragFrom === item.id && 'ring-2 ring-[color:var(--bb)]',
                    'enabled:cursor-grab enabled:active:cursor-grabbing disabled:cursor-default',
                  )}
                >
                  {item.left}
                </button>
              );
            })}
          </div>
          <div className="space-y-2">
            {rightItems.map((item) => {
              const isMatched = matched.has(item.id);
              return (
                <button
                  key={`R-${item.id}`}
                  type="button"
                  data-pair-right={item.id}
                  ref={(el) => {
                    rightRefs.current[item.id] = el;
                  }}
                  disabled={isMatched || allDone}
                  className={cn(
                    'w-full rounded-lg border px-3 py-2.5 text-left text-sm transition-all',
                    isMatched
                      ? 'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
                    'disabled:cursor-default',
                  )}
                >
                  {item.text}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {nudge && !allDone ? (
        <p className="mt-3 text-sm text-[color:var(--a)]">{nudge}</p>
      ) : null}
      {allDone ? (
        <p className="mt-3 text-sm text-[color:var(--blue)]">All pairs connected — nice read.</p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
