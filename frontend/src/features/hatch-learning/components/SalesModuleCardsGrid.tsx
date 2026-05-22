'use client';

import { CheckCircle2, Clock, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ModuleSummary } from '@/features/hatch-learning/api';
import {
  MODULE_METAS,
  ModuleArt,
  moduleArtBgStyle,
} from '@/features/home/SalesRepHomeDashboard';

type ExtendedStatus = 'completed' | 'active' | 'locked';

// allModules = full unfiltered list (for finding the true next incomplete)
// mod = the specific module to resolve status for
function resolveStatus(mod: ModuleSummary, allModules: ModuleSummary[]): ExtendedStatus {
  if (mod.progress_status === 'completed') return 'completed';
  const nextIncomplete = allModules.find((m) => m.progress_status !== 'completed');
  return mod.id === nextIncomplete?.id ? 'active' : 'locked';
}

export function SalesModuleCardsGrid({
  modules,
  allModules,
  maxCards,
  lockIncomplete = false,
  compact = false,
  showRoad = true,
  onOpenModule,
}: {
  modules: ModuleSummary[];       // filtered list to display
  allModules?: ModuleSummary[];   // full unfiltered list for status resolution (optional, falls back to modules)
  maxCards?: number;
  lockIncomplete?: boolean;
  compact?: boolean;
  showRoad?: boolean;
  onOpenModule: (moduleId: string) => void;
}) {
  // Use allModules for status resolution if provided, otherwise fall back to modules
  const sourceModules = allModules ?? modules;

  const buildSnakeOrder = (n: number, cols: number) => {
    const ordered: number[] = [];
    for (let rowStart = 0, row = 0; rowStart < n; rowStart += cols, row += 1) {
      const rowItems = Array.from(
        { length: Math.min(cols, n - rowStart) },
        (_, offset) => rowStart + offset,
      );
      if (row % 2 === 1) rowItems.reverse();
      ordered.push(...rowItems);
    }
    return ordered;
  };

  const count = maxCards
    ? Math.min(maxCards, MODULE_METAS.length)
    : Math.min(modules.length, MODULE_METAS.length);
  const display = buildSnakeOrder(count, 3);

  // nextIncompleteIndex is based on the FULL module list, not the filtered one
  const nextIncompleteIndex = sourceModules.findIndex((m) => m.progress_status !== 'completed');
  const nextIncompleteDisplayIndex = modules.findIndex((m) => m.progress_status !== 'completed');

  // Color the road through completed modules and up to the current card entry.
  // A half-step avoids bleeding toward the next module on long curved segments.
  const activePathPct =
    display.length > 0
      ? nextIncompleteDisplayIndex >= 0
        ? (Math.min(nextIncompleteDisplayIndex + 0.5, display.length) / display.length) * 100
        : 100
      : 0;

  // --- DYNAMIC PATH CALCULATION ---
  const rowCount = Math.max(1, Math.ceil(display.length / 3));
  
  const cardHeight = compact ? 180 : 240;
  const gapY = compact && showRoad ? 56 : showRoad ? 44 : compact ? 32 : 44;
  
  const totalHeight = (cardHeight * rowCount) + (gapY * (rowCount - 1));
  const arcRy = (cardHeight + gapY) / 2;

  /** Left / right spine of the road in viewBox units (0–1000). Shifted left so START/END sit nearer the cards. */
  const pathLeft = 52;
  const pathRight = 805;
  const pathInnerLeft = 150;
  /** Last segment when the final row runs left-to-right (road ends on the right, shifted left from 925). */
  const pathEndRight = 892;

  let roadPathStr = '';

  const startX = pathLeft;
  const startY = -128;

  let finishX = pathEndRight;
  let finishY = 0;

  for (let i = 0; i < rowCount; i++) {
    const isLastRow = i === rowCount - 1;
    const y = (cardHeight / 2) + i * (cardHeight + gapY);
    const nextY = y + cardHeight + gapY;
    const isLeftToRight = i % 2 === 0;

    if (i === 0) {
      roadPathStr += `M ${startX} ${startY} L ${pathLeft} ${y} `;
    }

    if (isLeftToRight) {
      if (isLastRow) {
        finishX = pathEndRight;
        finishY = y + cardHeight / 2 + 60;
        roadPathStr += `H ${finishX} L ${finishX} ${finishY}`;
      } else {
        roadPathStr += `H ${pathRight} A 85 ${arcRy} 0 0 1 ${pathRight} ${nextY} `;
      }
    } else {
      if (isLastRow) {
        finishX = pathLeft;
        finishY = y + cardHeight / 2 + 60;
        roadPathStr += `H ${finishX} L ${finishX} ${finishY}`;
      } else {
        roadPathStr += `H ${pathInnerLeft} A 85 ${arcRy} 0 0 0 ${pathInnerLeft} ${nextY} `;
      }
    }
  }

  return (
    <div className={cn('relative isolate', showRoad && 'mx-auto w-full max-w-[1080px] mt-[160px] mb-[100px]')}>
      {showRoad ? (
        <div
          className="pointer-events-none absolute inset-0 z-0 hidden lg:block"
          style={{ overflow: 'visible' }}
          aria-hidden
        >
          <svg
            className="h-full w-full"
            viewBox={`0 0 1000 ${totalHeight}`}
            preserveAspectRatio="none"
            style={{ overflow: 'visible' }}
          >
          <defs>
            <filter id="roadBlur" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
          </defs>
          <path d={roadPathStr} fill="none" stroke="color-mix(in oklab, var(--t3) 45%, transparent)" strokeWidth="42" strokeLinecap="round" strokeLinejoin="round" opacity="0.12" filter="url(#roadBlur)" />
          <path d={roadPathStr} fill="none" stroke="color-mix(in oklab, var(--t3) 50%, var(--s3))" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" opacity="0.4" />
          <path d={roadPathStr} fill="none" stroke="color-mix(in oklab, var(--blue) 55%, var(--s3))" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${activePathPct} 100`} pathLength={100} opacity="0.55" />
          <path d={roadPathStr} fill="none" stroke="color-mix(in oklab, var(--t1) 20%, transparent)" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" opacity="0.15" />
          <path d={roadPathStr} fill="none" stroke="color-mix(in oklab, var(--t1) 55%, transparent)" strokeWidth="2.5" strokeDasharray="16 10" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" />

          <circle cx={startX} cy={startY} r="28" fill="none" stroke="color-mix(in oklab, var(--blue) 60%, transparent)" strokeWidth="8" opacity="0.3" />
          <circle cx={startX} cy={startY} r="20" fill="color-mix(in oklab, var(--blue) 22%, var(--s2))" stroke="color-mix(in oklab, var(--blue) 75%, transparent)" strokeWidth="2" />
          <text x={startX} y={startY + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="color-mix(in oklab, var(--blue) 95%, white)" fontFamily="monospace">S</text>
          <text x={startX} y={startY + 32} textAnchor="middle" fontSize="10" fontWeight="700" fill="color-mix(in oklab, var(--blue) 80%, white)" fontFamily="monospace" letterSpacing="0.1em">START</text>

          <circle cx={finishX} cy={finishY} r="28" fill="none" stroke="color-mix(in oklab, var(--g) 60%, transparent)" strokeWidth="8" opacity="0.3" />
          <circle cx={finishX} cy={finishY} r="20" fill="color-mix(in oklab, var(--g) 22%, var(--s2))" stroke="color-mix(in oklab, var(--g) 75%, transparent)" strokeWidth="2" />
          <rect x={finishX - 9} y={finishY - 9} width="9" height="9" fill="color-mix(in oklab, var(--g) 95%, white)" rx="1" />
          <rect x={finishX} y={finishY - 9} width="9" height="9" fill="none" />
          <rect x={finishX - 9} y={finishY} width="9" height="9" fill="none" />
          <rect x={finishX} y={finishY} width="9" height="9" fill="color-mix(in oklab, var(--g) 95%, white)" rx="1" />
          <text x={finishX} y={finishY + 32} textAnchor="middle" fontSize="10" fontWeight="700" fill="color-mix(in oklab, var(--g) 80%, white)" fontFamily="monospace" letterSpacing="0.1em">END</text>
          </svg>
        </div>
      ) : null}

      <div
        className={cn(
          'relative z-10 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 md:grid-cols-4',
          showRoad ? 'lg:grid-cols-3 lg:gap-x-10' : 'lg:grid-cols-4 lg:gap-6',
          showRoad && (compact ? 'lg:gap-y-14' : 'lg:gap-y-11'),
          compact && 'gap-3 sm:gap-4',
          compact && !showRoad && 'lg:gap-4',
        )}
      >
        {display.map((index) => {
          const mod = modules[index];
          if (!mod) return null;

          const status = resolveStatus(mod, sourceModules);
          const isLocked = status === 'locked' || (lockIncomplete && status === 'active');
          const isActive = status === 'active';
          const isCompleted = status === 'completed';

          const blocksTotal = mod.blocks_total ?? 0;
          const blocksDone =
            mod.progress_status === 'completed' ? blocksTotal : (mod.blocks_completed ?? 0);
          const modulePct =
            blocksTotal > 0 ? Math.round((blocksDone / blocksTotal) * 100) : isCompleted ? 100 : 0;

          // ✅ FIX: use order_index (1-based) to look up the correct meta and card number
          // instead of the array position `index` which shifts when the list is filtered
          const metaIndex = Math.min(mod.order_index - 1, MODULE_METAS.length - 1);
          const meta = MODULE_METAS[metaIndex];

          // lockHint uses full sourceModules index for correct messaging
          const fullIndex = sourceModules.findIndex((m) => m.id === mod.id);
          const lockHint =
            fullIndex === nextIncompleteIndex + 1
              ? 'Finish current module to unlock'
              : fullIndex > nextIncompleteIndex + 1
                ? 'Progress further to unlock'
                : 'Unavailable';

          const numberColor = isCompleted
            ? 'text-[color:var(--g)]'
            : isActive
              ? 'text-[color:var(--blue)]'
              : 'text-[color:var(--t3)]';

          return (
            <button
              key={mod.id}
              type="button"
              disabled={isLocked}
              onClick={() => onOpenModule(mod.id)}
              className={cn(
                'group relative flex w-full flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] text-left transition-all',
                'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
                showRoad && 'max-w-[292px] justify-self-center',
                compact ? 'h-[180px]' : 'h-[240px]',
                'border-[color:var(--line2)]',
                !isLocked && 'hover:border-[color:var(--bb)] hover:-translate-y-0.5',
                isLocked && 'cursor-default',
                isActive && 'ring-1 ring-[color:var(--bb)]',
              )}
            >
              <div
                className={cn(
                  'relative w-full shrink-0 overflow-hidden',
                  compact ? 'h-[100px]' : 'h-[108px]',
                )}
                style={moduleArtBgStyle(status)}
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-[0.06]"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--t1) 80%, transparent) 1px, transparent 0)',
                    backgroundSize: '14px 14px',
                  }}
                  aria-hidden
                />

                {/* ✅ FIX: show order_index as the card number, not array position */}
                <span
                  className={cn(
                    'absolute left-3 top-2.5 font-mono text-[10px] font-bold tracking-[0.18em]',
                    numberColor,
                  )}
                >
                  {String(mod.order_index).padStart(2, '0')}
                </span>

                <div className="absolute right-2.5 top-2.5">
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/90 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[color:var(--g)] backdrop-blur-sm">
                      <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={2.5} />
                      Done
                    </span>
                  ) : isActive ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--bb)] bg-[color:var(--s1)]/90 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[color:var(--blue)] backdrop-blur-sm">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--blue)] opacity-60" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[color:var(--blue)]" />
                      </span>
                      Current
                    </span>
                  ) : isLocked ? (
                    <span className="inline-flex items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/90 p-1 backdrop-blur-sm">
                      <Lock className="h-2.5 w-2.5 text-[color:var(--t3)]" strokeWidth={2} />
                    </span>
                  ) : null}
                </div>

                <div className="absolute inset-0 flex items-center justify-center pt-3">
                  <div
                    className={cn(
                      'transition-transform duration-300 ease-out group-hover:scale-[1.04]',
                      compact ? 'h-[76px] w-[148px]' : 'h-[88px] w-[176px]',
                    )}
                  >
                    <ModuleArt artId={meta.artId} status={status} />
                  </div>
                </div>
              </div>

              <div
                className={cn(
                  'flex flex-1 flex-col justify-between gap-2 p-3.5',
                  compact && 'min-h-[80px] p-3',
                )}
              >
                <div>
                  <p
                    className={cn(
                      'line-clamp-1 text-[13px] font-semibold tracking-[-0.015em]',
                      compact && 'text-[12px]',
                      isLocked ? 'text-[color:var(--t2)]' : 'text-[color:var(--t1)]',
                    )}
                  >
                    {meta.name}
                  </p>
                  <p
                    className={cn(
                      'mt-1 line-clamp-2 text-[11.5px] leading-snug text-[color:var(--t2)]',
                      compact && 'text-[10.5px]',
                    )}
                  >
                    {meta.role}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[color:var(--t3)]',
                      compact && 'text-[9px]',
                    )}
                  >
                    <Clock className="h-3 w-3" strokeWidth={1.8} />
                    {meta.estimatedMin}m
                  </span>
                  {isCompleted || isActive ? (
                    <div className="flex items-center gap-1.5">
                      <div
                        className={cn(
                          'overflow-hidden rounded-full bg-[color:var(--s3)]',
                          compact ? 'h-[3px] w-10' : 'h-[3px] w-14',
                        )}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${modulePct}%`,
                            backgroundColor: isCompleted ? 'var(--g)' : 'var(--blue)',
                          }}
                        />
                      </div>
                      <span
                        className={cn(
                          'font-mono tabular-nums text-[color:var(--t3)]',
                          compact ? 'text-[8.5px]' : 'text-[9.5px]',
                        )}
                      >
                        {modulePct}%
                      </span>
                    </div>
                  ) : (
                    <span className={cn('text-[10px] text-[color:var(--t3)]', compact && 'text-[9px]')}>
                      {isLocked ? lockHint : 'Up next'}
                    </span>
                  )}
                </div>
              
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}