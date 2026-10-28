'use client';

import { CheckCircle2, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ModuleSummary } from '@/features/hatch-learning/api';
import {
  ModuleArt,
  moduleArtBgStyle,
  resolveModuleArtMeta,
  resolveModuleTagline,
  looksLikeNewHireTemplate,
} from '@/features/home/SalesRepHomeDashboard';
import { RoadPathEndMarker } from '@/features/hatch-learning/components/roadPathMarkers';
import { REP_HOME_MUTED_TEXT } from '@/features/home/repHomePageChrome';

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
  isNewHireCourse,
  onOpenModule,
}: {
  modules: ModuleSummary[];       // filtered list to display
  allModules?: ModuleSummary[];   // full unfiltered list for status resolution (optional, falls back to modules)
  maxCards?: number;
  lockIncomplete?: boolean;
  compact?: boolean;
  showRoad?: boolean;
  isNewHireCourse?: boolean;
  onOpenModule: (moduleId: string) => void;
}) {
  // Use allModules for status resolution if provided, otherwise fall back to modules
  const sourceModules = allModules ?? modules;
  const isNewHire = isNewHireCourse ?? looksLikeNewHireTemplate(sourceModules);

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

  // Always render every module the API returned — never truncate to art-asset count.
  const count = maxCards != null ? Math.min(maxCards, modules.length) : modules.length;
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
  
  const cardHeight = compact ? 208 : 272;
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
  /** Negative Y places START above the first row; larger magnitude = more headroom. */
  const startY = compact && showRoad ? -168 : -128;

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
    <div
      className={cn(
        'relative isolate',
        showRoad && 'mx-auto mb-[100px] w-full max-w-[1080px]',
        showRoad && (compact ? 'mt-[200px]' : 'mt-[160px]'),
      )}
    >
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
          <path d={roadPathStr} fill="none" stroke="var(--map-road-stroke, color-mix(in oklab, var(--blue) 55%, var(--s3)))" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${activePathPct} 100`} pathLength={100} opacity="var(--map-road-opacity, 0.55)" />
          <path d={roadPathStr} fill="none" stroke="color-mix(in oklab, var(--t1) 20%, transparent)" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" opacity="0.15" />
          <path d={roadPathStr} fill="none" stroke="color-mix(in oklab, var(--t1) 55%, transparent)" strokeWidth="2.5" strokeDasharray="16 10" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" />

          <circle cx={startX} cy={startY} r="28" fill="none" stroke="color-mix(in oklab, var(--blue) 60%, transparent)" strokeWidth="8" opacity="0.3" />
          <circle cx={startX} cy={startY} r="20" fill="var(--map-start-fill, color-mix(in oklab, var(--blue) 22%, var(--s2)))" stroke="var(--map-start-stroke, color-mix(in oklab, var(--blue) 75%, transparent))" strokeWidth="2" />
          <text x={startX} y={startY + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="color-mix(in oklab, var(--blue) 95%, white)" fontFamily="monospace">S</text>
          <text x={startX} y={startY - 40} textAnchor="middle" fontSize="11" fontWeight="800" fill="color-mix(in oklab, var(--blue) 85%, var(--t1))" fontFamily="monospace" letterSpacing="0.1em">START</text>

          <RoadPathEndMarker cx={finishX} cy={finishY} />
          <text
            x={finishX}
            y={finishY + 32}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill="color-mix(in oklab, var(--blue-h) 75%, var(--t2))"
            fontFamily="monospace"
            letterSpacing="0.1em"
          >
            END
          </text>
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

          const meta = resolveModuleArtMeta(mod.order_index, index);
          const moduleTitle = mod.title?.trim() || meta.name;

          return (
            <button
              key={mod.id}
              type="button"
              disabled={isLocked}
              onClick={() => onOpenModule(mod.id)}
              className={cn(
                'group relative flex w-full flex-col overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] text-left',
                'shadow-[0_2px_10px_rgba(0,0,0,0.18)] transition-[border-color,box-shadow] duration-200',
                showRoad && 'max-w-[300px] justify-self-center',
                compact ? 'h-[208px]' : 'h-[272px]',
                !isLocked &&
                  'hover:border-[color:color-mix(in_oklab,var(--bb)_50%,var(--line2))] hover:shadow-[0_4px_16px_rgba(0,0,0,0.24)]',
                isLocked && 'cursor-default opacity-[0.88]',
                isActive && 'ring-1 ring-[color:var(--bb)]',
              )}
            >
              {/* Header — art on top, text in dedicated strip (no overlap) */}
              <div
                className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
                style={moduleArtBgStyle(status)}
              >
                <div
                  className={cn(
                    'absolute inset-x-0 top-0 z-[2] flex items-start justify-between gap-2',
                    compact ? 'px-2.5 pt-2' : 'px-3.5 pt-3.5',
                  )}
                >
                  <span
                    className={cn(
                      'font-mono font-semibold tabular-nums tracking-widest',
                      compact ? 'text-[9px]' : 'text-sn-xs',
                      REP_HOME_MUTED_TEXT,
                    )}
                  >
                    {String(mod.order_index).padStart(2, '0')}
                  </span>
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[hsl(var(--success)/0.14)] px-2 py-0.5 text-sn-xs font-semibold text-[hsl(var(--success))] backdrop-blur-sm ring-1 ring-[hsl(var(--success)/0.35)]">
                      <CheckCircle2 className="h-3 w-3" strokeWidth={2.5} aria-hidden />
                      Done
                    </span>
                  ) : isActive ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s1)]/80 px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--blue)] backdrop-blur-sm">
                      <span className="size-1.5 rounded-full bg-[color:var(--blue)]" aria-hidden />
                      Active
                    </span>
                  ) : isLocked ? (
                    <span className="inline-flex items-center justify-center rounded-md bg-[color:var(--s1)]/80 p-1 backdrop-blur-sm">
                      <Lock className={cn('h-3 w-3', REP_HOME_MUTED_TEXT)} strokeWidth={2} aria-hidden />
                    </span>
                  ) : null}
                </div>

                <div
                  className={cn(
                    'flex flex-1 items-center justify-center px-3 pb-0.5',
                    compact ? 'min-h-[5.5rem] pt-4' : 'min-h-[7rem] pt-8',
                    !isLocked && 'transition-transform duration-300 group-hover:scale-[1.03]',
                    isLocked && 'opacity-45',
                  )}
                >
                  <div className={cn(compact ? 'h-[5.25rem] w-[10.5rem]' : 'h-[5.75rem] w-[11.5rem]')}>
                    <ModuleArt artId={meta.artId} status={status} />
                  </div>
                </div>

                <div
                  className={cn(
                    'relative z-[2] shrink-0 border-t border-[color:var(--line2)] bg-[color:var(--s1)]',
                    compact ? 'px-3 py-2' : 'px-3.5 py-3',
                  )}
                >
                  <p
                    className={cn(
                      'line-clamp-2 font-semibold leading-snug tracking-[-0.02em]',
                      compact ? 'text-sn-xs' : 'text-sn-base',
                      isLocked ? 'text-[color:var(--t2)]' : 'text-[color:var(--t1)]',
                    )}
                    title={moduleTitle}
                  >
                    {moduleTitle}
                  </p>
                  <p
                    className={cn(
                      'line-clamp-2 leading-snug',
                      REP_HOME_MUTED_TEXT,
                      compact ? 'mt-0.5 text-sn-xs' : 'mt-1 text-sn-base',
                    )}
                  >
                    {resolveModuleTagline(mod, meta, isNewHire)}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}