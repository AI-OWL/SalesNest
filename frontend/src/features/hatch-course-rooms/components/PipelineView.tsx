'use client';

import { Lock, Zap, Check } from 'lucide-react';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import { getCallStatus, getCompletedBlocks } from '../progressStorage';
import { getBlockId } from '../types';
import type { Course, Module } from '../types';
import { motion } from 'framer-motion';

/* ─────────────────────────────────────────────
   BUILDING SHAPES — 4 architecturally distinct
   All use the same CSS variable tokens for color.
   Exported IsometricBuilding is reused by admin pipeline view.
   ───────────────────────────────────────────── */

/** Shared color tokens derived from variant */
function useTokens(variant: 'completed' | 'active' | 'locked') {
  const pre = '--pipeline-building-' + variant;
  return {
    front  : `hsl(var(${pre}-front))`,
    side   : `hsl(var(${pre}-side))`,
    roof   : `hsl(var(${pre}-roof))`,
    win    : `hsl(var(--pipeline-building-win) / var(--pipeline-building-win-opacity))`,
    winLit : `hsl(var(--pipeline-building-win) / var(--pipeline-building-win-lit-opacity))`,
    glow   : `hsl(var(${pre}-glow) / 0.22)`,
    door   : `hsl(var(--pipeline-building-door-overlay) / var(--pipeline-building-door-overlay-opacity))`,
    platform: `hsl(var(${pre}-platform) / 0.22)`,
    shadow : `hsl(var(--pipeline-road-shadow) / 0.14)`,
  };
}

/* ── BUILDING A: Slim glass curtain-wall tower with stepped cap ── */
function BuildingA({ variant, size }: { variant: 'completed'|'active'|'locked'; size: number }) {
  const { front, side, roof, win, winLit, glow, door, platform, shadow } = useTokens(variant);
  const live = variant !== 'locked';
  const lit  = variant === 'completed';
  const id   = `A-${variant}`;
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`${id}-fg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.07"/>
          <stop offset="100%" stopColor="black" stopOpacity="0.13"/>
        </linearGradient>
        <linearGradient id={`${id}-sg`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="black" stopOpacity="0.22"/>
          <stop offset="100%" stopColor="black" stopOpacity="0.04"/>
        </linearGradient>
      </defs>

      {/* Ground glow + platform */}
      {live && <ellipse cx="48" cy="110" rx="44" ry="12" fill={glow}/>}
      <ellipse cx="48" cy="113" rx="32" ry="4" fill={shadow}/>
      <ellipse cx="48" cy="110" rx="36" ry="7" fill={platform}/>

      {/* 3D side face */}
      <path d="M64 18 L82 8 L82 100 L64 108 Z" fill={side}/>
      <path d="M64 18 L82 8 L82 100 L64 108 Z" fill={`url(#${id}-sg)`}/>
      {/* Side floor lines */}
      {[28,40,52,64,76,88].map(y=>(
        <line key={y} x1="64" y1={y} x2="82" y2={y-7} stroke="black" strokeOpacity="0.07" strokeWidth="0.5"/>
      ))}
      {/* Side windows */}
      {[32,50,68,86].map(y=>(
        <rect key={y} x="67" y={y} width="8" height="6" rx="1" fill={lit ? winLit : win} opacity={lit?0.8:0.4}/>
      ))}

      {/* Main slim tower — front face */}
      <rect x="14" y="18" width="50" height="90" rx="1.5" fill={front}/>
      <rect x="14" y="18" width="50" height="90" rx="1.5" fill={`url(#${id}-fg)`}/>

      {/* Vertical curtain-wall mullions */}
      {[14,28,42,56,64].map(x=>(
        <line key={x} x1={x} y1="18" x2={x} y2="108" stroke="black" strokeOpacity="0.09" strokeWidth="0.7"/>
      ))}
      {/* Horizontal spandrel panels */}
      {[30,42,54,66,78,90].map(y=>(
        <rect key={y} x="14" y={y} width="50" height="2" fill="black" fillOpacity="0.1"/>
      ))}

      {/* Window grid — tall narrow panels */}
      {[20,32,44,56,68,80].map(y=>(
        <g key={y}>
          <rect x="16" y={y+1} width="11" height="9" rx="1" fill={lit?winLit:win}/>
          <rect x="30" y={y+1} width="11" height="9" rx="1" fill={lit?winLit:win}/>
          <rect x="44" y={y+1} width="11" height="9" rx="1" fill={live&&!lit?winLit:win}/>
        </g>
      ))}
      {/* Scattered lit windows for active */}
      {variant==='active' && <>
        <rect x="16" y="33" width="11" height="9" rx="1" fill={winLit}/>
        <rect x="44" y="57" width="11" height="9" rx="1" fill={winLit}/>
        <rect x="30" y="69" width="11" height="9" rx="1" fill={winLit}/>
        <rect x="16" y="81" width="11" height="9" rx="1" fill={winLit}/>
      </>}

      {/* Stepped cap — 3 setbacks */}
      <rect x="14" y="18" width="50" height="2" fill={roof} opacity="0.6"/>
      <path d="M14 18 L34 6 L80 6 L64 18 Z" fill={roof}/>
      <rect x="26" y="3" width="32" height="5" rx="1" fill={roof} opacity="0.85"/>
      <rect x="34" y="0" width="18" height="4" rx="1" fill={roof} opacity="0.7"/>

      {/* Spire + beacon */}
      <rect x="42" y="-6" width="2" height="7" rx="1" fill={roof} opacity="0.8"/>
      {live && <circle cx="43" cy="-6.5" r="2" fill={winLit} opacity="0.7"/>}

      {/* Lobby entrance */}
      <rect x="14" y="96" width="50" height="12" fill="black" fillOpacity="0.12"/>
      <rect x="29" y="94" width="20" height="14" rx="1.5" fill={side}/>
      <rect x="29" y="94" width="20" height="14" rx="1.5" fill={door}/>
      <rect x="30.5" y="95.5" width="7.5" height="11" rx="1" fill={win} opacity="0.3"/>
      <rect x="40" y="95.5" width="7.5" height="11" rx="1" fill={win} opacity="0.3"/>
      <rect x="16" y="97" width="9" height="7" rx="1" fill={win} opacity="0.25"/>
      <rect x="53" y="97" width="9" height="7" rx="1" fill={win} opacity="0.25"/>

      {/* Completed glow line on top */}
      {lit && (
        <rect x="14" y="18" width="50" height="1.5" fill={winLit} opacity="0.7"/>
      )}
    </svg>
  );
}

/* ── BUILDING B: Wide Art-Deco Corporate HQ with columns + flag ── */
function BuildingB({ variant, size }: { variant: 'completed'|'active'|'locked'; size: number }) {
  const { front, side, roof, win, winLit, glow, door, platform, shadow } = useTokens(variant);
  const live = variant !== 'locked';
  const lit  = variant === 'completed';
  const id   = `B-${variant}`;
  return (
    <svg width={size * 1.1} height={size * 1.2} viewBox="0 0 110 120" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`${id}-fg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.06"/>
          <stop offset="100%" stopColor="black" stopOpacity="0.14"/>
        </linearGradient>
        <linearGradient id={`${id}-sg`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="black" stopOpacity="0.25"/>
          <stop offset="100%" stopColor="black" stopOpacity="0.06"/>
        </linearGradient>
      </defs>

      {live && <ellipse cx="52" cy="110" rx="48" ry="13" fill={glow}/>}
      <ellipse cx="52" cy="113" rx="38" ry="5" fill={shadow}/>
      <ellipse cx="52" cy="110" rx="42" ry="8" fill={platform}/>

      {/* 3D side face */}
      <polygon points="82,26 98,36 98,108 82,108" fill={side}/>
      <polygon points="82,26 98,36 98,108 82,108" fill={`url(#${id}-sg)`}/>

      {/* Main wide body */}
      <rect x="8" y="26" width="74" height="82" rx="1" fill={front}/>
      <rect x="8" y="26" width="74" height="82" rx="1" fill={`url(#${id}-fg)`}/>

      {/* Classical column details */}
      {[0,1,2,3,4].map(i => (
        <rect key={i} x={11 + i * 14.5} y="26" width="3" height="82"
          fill={roof} fillOpacity="0.06" rx="0.5" />
      ))}

      {/* Window grid — 8 rows x 4 cols */}
      {Array.from({length: 7}, (_,row) =>
        [0,1,2,3].map(col => (
          <rect key={`${row}-${col}`}
            x={12 + col * 17} y={33 + row * 9.5}
            width={12} height={6.5} rx={1}
            fill={lit ? winLit : win}
            opacity={lit ? (col % 2 === 0 ? 0.85 : 0.6) : 0.5}
          />
        ))
      )}
      {/* Active scattered lit windows */}
      {variant==='active' && <>
        <rect x="12" y="33" width="12" height="6.5" rx="1" fill={winLit}/>
        <rect x="46" y="42.5" width="12" height="6.5" rx="1" fill={winLit}/>
        <rect x="29" y="61.5" width="12" height="6.5" rx="1" fill={winLit}/>
        <rect x="63" y="52" width="12" height="6.5" rx="1" fill={winLit}/>
      </>}

      {/* Cornice / roofline */}
      <rect x="8" y="23" width="74" height="4.5" fill={roof} rx="0.5" opacity="0.7"/>
      <rect x="5" y="20" width="80" height="4.5" fill={roof} rx="1" opacity="0.55"/>

      {/* Top smaller tower section */}
      <rect x="24" y="6" width="38" height="18" fill={roof} rx="1" opacity="0.8"/>
      <rect x="24" y="6" width="38" height="18" fill={`url(#${id}-fg)`} rx="1"/>
      {[0,1,2].map(i => (
        <rect key={i} x={28 + i * 11} y={9} width={7} height={11} rx={0.5}
          fill={lit ? winLit : win} opacity={lit ? 0.7 : 0.3} />
      ))}

      {/* Flag / antenna */}
      <rect x="42" y="-3" width="1.8" height="10" fill={roof} fillOpacity="0.5" rx="1" />
      <polygon points="43.8,-2 51,0.5 43.8,3" fill={roof} fillOpacity={live ? 0.8 : 0.25} />

      {/* Grand entrance with arch */}
      <rect x="20" y="102" width="40" height="6" fill={side} rx="0.5" />
      <rect x="24" y="98" width="32" height="5" fill={front} rx="0.5" />
      <rect x="30" y="86" width="22" height="16" rx="1" fill={side}/>
      <rect x="30" y="86" width="22" height="16" rx="1" fill={door}/>
      {/* Arch over door */}
      <path d="M30,90 Q41,82 52,90" stroke={winLit} strokeWidth="1.2" fill="none" strokeOpacity={live ? 0.4 : 0.15}/>
      <rect x="31.5" y="88" width="8" height="14" rx="1" fill={win} opacity="0.25"/>
      <rect x="42.5" y="88" width="8" height="14" rx="1" fill={win} opacity="0.25"/>

      {/* Completed glow on cornice */}
      {lit && (
        <rect x="5" y="20" width="80" height="1.5" fill={winLit} opacity="0.6"/>
      )}
    </svg>
  );
}

/* ── BUILDING C: Brutalist Fortress with battlements + side tower ── */
function BuildingC({ variant, size }: { variant: 'completed'|'active'|'locked'; size: number }) {
  const { front, side, roof, win, winLit, glow, door, platform, shadow } = useTokens(variant);
  const live = variant !== 'locked';
  const lit  = variant === 'completed';
  const id   = `C-${variant}`;
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`${id}-fg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.05"/>
          <stop offset="100%" stopColor="black" stopOpacity="0.15"/>
        </linearGradient>
        <linearGradient id={`${id}-sg`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="black" stopOpacity="0.28"/>
          <stop offset="100%" stopColor="black" stopOpacity="0.06"/>
        </linearGradient>
      </defs>

      {live && <ellipse cx="48" cy="110" rx="44" ry="12" fill={glow}/>}
      <ellipse cx="48" cy="113" rx="34" ry="5" fill={shadow}/>
      <ellipse cx="48" cy="111" rx="38" ry="7" fill={platform}/>

      {/* 3D side face */}
      <polygon points="72,18 88,28 88,108 72,108" fill={side}/>
      <polygon points="72,18 88,28 88,108 72,108" fill={`url(#${id}-sg)`}/>

      {/* Main fortress body */}
      <rect x="12" y="18" width="60" height="90" rx="1" fill={front}/>
      <rect x="12" y="18" width="60" height="90" rx="1" fill={`url(#${id}-fg)`}/>

      {/* Battlements on top */}
      {[0,1,2,3,4,5].map(i => (
        <rect key={i} x={12 + i * 10} y={9} width={6.5} height={11} fill={roof} rx="0.5" opacity="0.8" />
      ))}
      <rect x="12" y="15" width="60" height="5" fill={roof} opacity="0.6"/>

      {/* Horizontal concrete bands */}
      {[38, 58, 78].map(y => (
        <rect key={y} x="12" y={y} width="60" height="3" fill="black" fillOpacity="0.15" />
      ))}

      {/* Arched fortress windows — 3 rows x 3 cols */}
      {Array.from({length: 3}, (_,row) =>
        [0,1,2].map(col => (
          <g key={`${row}-${col}`}>
            {/* Window surround */}
            <rect x={16 + col * 19} y={23 + row * 20} width={13.5} height={12} rx={0.5}
              fill={side} />
            {/* Arch top */}
            <path d={`M${16+col*19},${23+row*20+6} Q${22.75+col*19},${18.5+row*20} ${29.5+col*19},${23+row*20+6}`}
              fill={roof} fillOpacity={lit ? 0.5 : 0.35} />
            {/* Window glow */}
            <rect x={17 + col * 19} y={26 + row * 20} width={11.5} height={7.5} rx={0.5}
              fill={lit ? winLit : win} opacity={lit ? 0.7 : 0.35} />
          </g>
        ))
      )}
      {/* Active scattered lit windows */}
      {variant==='active' && <>
        <rect x="17" y="26" width="11.5" height="7.5" rx="0.5" fill={winLit}/>
        <rect x="55" y="46" width="11.5" height="7.5" rx="0.5" fill={winLit}/>
        <rect x="36" y="66" width="11.5" height="7.5" rx="0.5" fill={winLit}/>
      </>}

      {/* Side tower (left) */}
      <rect x="5" y="30" width="16" height="78" fill={roof} rx="1" opacity="0.85" />
      <rect x="3" y="24" width="20" height="8" fill={roof} rx="0.5" opacity="0.7" />
      {/* Tower battlements */}
      {[0,1,2].map(i => (
        <rect key={i} x={4 + i * 6.5} y={18} width={4.5} height={8} fill={side} rx="0.5" />
      ))}
      <rect x="5" y="23" width="16" height="3" fill={side} />
      {/* Tower window */}
      <rect x="8" y="46" width="8" height="10" rx={0.5} fill={lit ? winLit : win} opacity={lit ? 0.7 : 0.3} />
      <rect x="8" y="65" width="8" height="10" rx={0.5} fill={lit ? winLit : win} opacity={lit ? 0.6 : 0.25} />

      {/* Gate entrance with portcullis */}
      <rect x="33" y="90" width="23" height="18" rx={1} fill={side} />
      <rect x="33" y="90" width="23" height="18" rx={1} fill={door} />
      <path d="M33,96 Q44.5,87 56,96" stroke={winLit} strokeWidth="1.2" fill="none" strokeOpacity={live ? 0.45 : 0.15}/>
      {/* Portcullis lines */}
      {[0,1,2].map(i => (
        <line key={i} x1={37 + i * 6.5} y1={90} x2={37 + i * 6.5} y2={108}
          stroke={winLit} strokeWidth="0.7" strokeOpacity={live ? 0.25 : 0.1}/>
      ))}

      {/* Completed glow on top */}
      {lit && (
        <rect x="12" y="18" width="60" height="1.5" fill={winLit} opacity="0.65"/>
      )}
    </svg>
  );
}

/* ── BUILDING D: Imposing Skyscraper with setbacks, spire + podium ── */
function BuildingD({ variant, size }: { variant: 'completed'|'active'|'locked'; size: number }) {
  const { front, side, roof, win, winLit, glow, door, platform, shadow } = useTokens(variant);
  const live = variant !== 'locked';
  const lit  = variant === 'completed';
  const id   = `D-${variant}`;
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" fill="none" aria-hidden>
      <defs>
        <linearGradient id={`${id}-fg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.08"/>
          <stop offset="100%" stopColor="black" stopOpacity="0.12"/>
        </linearGradient>
        <linearGradient id={`${id}-sg`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="black" stopOpacity="0.2"/>
          <stop offset="100%" stopColor="black" stopOpacity="0.03"/>
        </linearGradient>
      </defs>

      {live && <ellipse cx="48" cy="110" rx="42" ry="12" fill={glow}/>}
      <ellipse cx="48" cy="113" rx="32" ry="4" fill={shadow}/>
      <ellipse cx="48" cy="111" rx="36" ry="7" fill={platform}/>

      {/* === BASE PODIUM === */}
      <rect x="8" y="92" width="64" height="16" rx="1" fill={front}/>
      <rect x="8" y="92" width="64" height="16" rx="1" fill={`url(#${id}-fg)`}/>
      <polygon points="72,92 86,86 86,108 72,108" fill={side}/>
      <polygon points="72,92 86,86 86,108 72,108" fill={`url(#${id}-sg)`}/>
      {/* Podium windows */}
      {[0,1,2,3].map(i => (
        <rect key={i} x={12 + i * 14.5} y={95} width={10} height={6} rx={1}
          fill={lit ? winLit : win} opacity={lit ? 0.7 : 0.4} />
      ))}
      {/* Podium cornice */}
      <rect x="6" y="90" width="68" height="3" fill={roof} rx="0.5" opacity="0.6"/>

      {/* === MAIN TOWER === */}
      <rect x="16" y="32" width="50" height="60" rx="1" fill={front}/>
      <rect x="16" y="32" width="50" height="60" rx="1" fill={`url(#${id}-fg)`}/>
      {/* 3D side face */}
      <polygon points="66,32 80,25 80,92 66,92" fill={side}/>
      <polygon points="66,32 80,25 80,92 66,92" fill={`url(#${id}-sg)`}/>

      {/* Vertical mullions */}
      {[0,1,2].map(i => (
        <rect key={i} x={26 + i * 12.5} y="32" width="1.2" height="60"
          fill="black" fillOpacity="0.08" />
      ))}

      {/* Floor lines */}
      {Array.from({length: 7}, (_, i) => (
        <line key={i} x1="16" y1={39 + i * 7.5} x2="66" y2={39 + i * 7.5}
          stroke="black" strokeWidth="0.5" strokeOpacity="0.1" />
      ))}

      {/* Window grid — main tower */}
      {Array.from({length: 7}, (_, row) =>
        [0,1,2].map(col => (
          <rect key={`${row}-${col}`}
            x={20 + col * 14} y={34 + row * 7.5}
            width={9} height={4.8} rx={0.5}
            fill={lit ? winLit : win}
            opacity={lit ? 0.8 : 0.45}
          />
        ))
      )}
      {/* Active scattered lit windows */}
      {variant==='active' && <>
        <rect x="20" y="34" width="9" height="4.8" rx="0.5" fill={winLit}/>
        <rect x="48" y="41.5" width="9" height="4.8" rx="0.5" fill={winLit}/>
        <rect x="34" y="56.5" width="9" height="4.8" rx="0.5" fill={winLit}/>
        <rect x="20" y="64" width="9" height="4.8" rx="0.5" fill={winLit}/>
        <rect x="48" y="71.5" width="9" height="4.8" rx="0.5" fill={winLit}/>
      </>}

      {/* === SETBACK UPPER SECTION === */}
      <rect x="22" y="14" width="38" height="20" fill={front} rx="1"/>
      <rect x="22" y="14" width="38" height="20" fill={`url(#${id}-fg)`} rx="1"/>
      <polygon points="60,14 72,8 72,35 60,34" fill={side}/>
      <polygon points="60,14 72,8 72,35 60,34" fill={`url(#${id}-sg)`}/>
      {/* Setback windows */}
      {[0,1,2].map(i => (
        <rect key={i} x={26 + i * 11} y={17} width={7} height={11} rx={0.5}
          fill={lit ? winLit : win} opacity={lit ? 0.7 : 0.3} />
      ))}
      {/* Ledge */}
      <rect x="20" y="30" width="42" height="3" fill={roof} rx="0.5" opacity="0.6"/>

      {/* === CROWN / SPIRE === */}
      <polygon points="30,14 52,14 49,6 33,6" fill={roof} opacity="0.8"/>
      <polygon points="33,6 49,6 47,1 35,1" fill={roof} opacity="0.65"/>
      {/* Spire */}
      <rect x="39" y="-6" width="3.5" height="9" fill={roof} rx="1" opacity="0.75"/>
      {/* Beacon light */}
      <circle cx="40.7" cy="-6.5" r="2.5" fill={winLit}
        opacity={live ? 0.85 : 0.25} />
      {/* Beacon pulse for active */}
      {variant === 'active' && (
        <circle cx="40.7" cy="-6.5" r="5" fill="none" stroke={winLit} strokeWidth="0.7" strokeOpacity="0.3">
          <animate attributeName="r" values="3;8;3" dur="2s" repeatCount="indefinite" />
          <animate attributeName="strokeOpacity" values="0.4;0;0.4" dur="2s" repeatCount="indefinite" />
        </circle>
      )}

      {/* Crown accent windows */}
      <rect x="36" y="2" width="4" height="4.5" rx="0.5" fill={lit ? winLit : win} opacity={live ? 0.5 : 0.2}/>
      <rect x="42" y="2" width="4" height="4.5" rx="0.5" fill={lit ? winLit : win} opacity={live ? 0.4 : 0.15}/>

      {/* === ENTRANCE === */}
      <rect x="30" y="96" width="18" height="12" rx="1.5" fill={side}/>
      <rect x="30" y="96" width="18" height="12" rx="1.5" fill={door}/>
      <rect x="31.5" y="97.5" width="6" height="9" rx="1" fill={win} opacity="0.3"/>
      <rect x="40.5" y="97.5" width="6" height="9" rx="1" fill={win} opacity="0.3"/>
      <rect x="10" y="98" width="8" height="6" rx="1" fill={win} opacity="0.2"/>
      <rect x="60" y="98" width="8" height="6" rx="1" fill={win} opacity="0.2"/>

      {/* Completed glow lines */}
      {lit && <>
        <rect x="16" y="32" width="50" height="1.5" fill={winLit} opacity="0.6"/>
        <rect x="16" y="32" width="1.5" height="60" fill={winLit} opacity="0.15"/>
      </>}
      {/* Active glow lines */}
      {variant === 'active' && <>
        <rect x="16" y="32" width="50" height="1.5" fill={winLit} opacity="0.5"/>
        <rect x="16" y="32" width="1.5" height="60" fill={winLit} opacity="0.12"/>
        <rect x="64.5" y="32" width="1.5" height="60" fill={winLit} opacity="0.08"/>
      </>}
    </svg>
  );
}

/* Dispatcher — picks building shape by index, applies variant colors */
export function IsometricBuilding({
  variant,
  size = 100,
  index = 0,
}: {
  variant: 'completed' | 'active' | 'locked';
  size?: number;
  index?: number;
}) {
  const shape = index % 4;
  if (shape === 0) return <BuildingA variant={variant} size={size}/>;
  if (shape === 1) return <BuildingB variant={variant} size={size}/>;
  if (shape === 2) return <BuildingC variant={variant} size={size}/>;
  return               <BuildingD variant={variant} size={size}/>;
}

/* ─────────────────────────────────────────────
   CONSTANTS
   ───────────────────────────────────────────── */
const VERTICAL_GAP_DESKTOP = 240;
const VERTICAL_GAP_MOBILE  = 160;
const BUILDING_SIZE_DESKTOP = 100;
const BUILDING_SIZE_MOBILE  = 68;
const BUILDING_RENDER_H_MULTIPLIER = 1.2;

/* ─────────────────────────────────────────────
   MAIN EXPORT: PipelineView
   Same zigzag road layout for light and dark; only colors/theming differ.
   ───────────────────────────────────────────── */
export interface PipelineViewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  onModuleSelect?: (module: Module) => void;
  darkMode?: boolean;
  /** When true (e.g. course-rooms demo), every module is clickable and the path is fully lit. */
  unlockAllModules?: boolean;
}

export function PipelineView({
  course,
  onEnterModule,
  darkMode = false,
  unlockAllModules = false,
}: PipelineViewProps) {
  const isMobile = useIsMobile();
  const { id: courseId, modules } = course;

  const currentIndex = modules.findIndex((m) => getCallStatus(courseId, m.id) !== 'success');
  const currentModuleIndex = currentIndex >= 0 ? currentIndex : modules.length - 1;

  const isCompleted = (i: number) => getCallStatus(courseId, modules[i].id) === 'success';
  const isLocked = (i: number) =>
    unlockAllModules ? false : i > 0 && !isCompleted(i - 1);
  const isActive = (i: number) =>
    unlockAllModules ? false : i === currentModuleIndex && !isCompleted(i);

  /* ── Same zigzag road for both modes; darkMode only affects colors ── */
  const VERTICAL_GAP  = isMobile ? VERTICAL_GAP_MOBILE  : VERTICAL_GAP_DESKTOP;
  const BUILDING_SIZE = isMobile ? BUILDING_SIZE_MOBILE  : BUILDING_SIZE_DESKTOP;
  const BUILDING_RENDER_H = BUILDING_SIZE * BUILDING_RENDER_H_MULTIPLIER;

  const MODULE_TOP_OFFSET = isMobile ? 24 : 40;
  const getModuleTop      = (index: number) => MODULE_TOP_OFFSET + index * VERTICAL_GAP;
  const getBuildingCenterY = (index: number) => getModuleTop(index) + BUILDING_RENDER_H / 2;
  const getNodeX           = (index: number) => isMobile ? 50 : index % 2 === 0 ? 22 : 78;

  const totalHeight = MODULE_TOP_OFFSET + modules.length * VERTICAL_GAP + 80;
  const nodeWidth   = isMobile ? 200 : 240;

  const roadVar = (status: 'completed' | 'active' | 'locked') => `hsl(var(--pipeline-road-${status}))`;
  const textPrimary = 'text-foreground';
  const textLocked  = 'text-muted-foreground';
  const textMuted   = 'text-muted-foreground';

  return (
    <div className={cn(darkMode && 'dark')}>
      <div className="relative w-full mx-auto overflow-visible py-2 sm:py-4 px-1 sm:px-0 rounded-2xl bg-background">
      <svg
        className="absolute inset-0 pointer-events-none w-full"
        style={{ height: totalHeight }}
        viewBox={`0 0 1000 ${totalHeight}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          {darkMode && (
            <filter id="roadGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          )}
        </defs>
        {modules.slice(0, -1).map((module, index) => {
          const sx = (getNodeX(index)     / 100) * 1000;
          const sy = getBuildingCenterY(index);
          const ex = (getNodeX(index + 1) / 100) * 1000;
          const ey = getBuildingCenterY(index + 1);
          const midY = (sy + ey) / 2;
          const pathD = `M ${sx} ${sy} C ${sx} ${midY}, ${ex} ${midY}, ${ex} ${ey}`;

          const completed    = isCompleted(index);
          const nextCompleted = isCompleted(index + 1);
          const active       = isActive(index);
          const nextActive   = isActive(index + 1);
          const segCompleted = completed && (nextCompleted || nextActive);
          const segActive    = active || nextActive;
          const segLive      = unlockAllModules || segCompleted || segActive;
          const segStatus: 'completed' | 'active' | 'locked' = segCompleted ? 'completed' : segActive ? 'active' : 'locked';
          const color = roadVar(segStatus);

          return (
            <g key={module.id}>
              <path d={pathD} fill="none" stroke="hsl(var(--pipeline-road-shadow))" strokeWidth="28" strokeLinecap="round" transform="translate(3,5)" style={{ strokeOpacity: 'var(--pipeline-road-shadow-opacity)' }} />
              <path d={pathD} fill="none" stroke={color} strokeWidth="22" strokeLinecap="round" opacity={segLive ? 0.2 : 0.06} filter={segLive && darkMode ? 'url(#roadGlow)' : undefined} />
              <path d={pathD} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" opacity={segLive ? 0.9 : 0.2} strokeDasharray={!segLive ? '14 10' : 'none'} />
              {segLive && <path d={pathD} fill="none" stroke="hsl(var(--pipeline-road-lane))" strokeWidth="2" strokeLinecap="round" strokeDasharray="10 16" style={{ strokeOpacity: 'var(--pipeline-road-lane-opacity)' }} />}
            </g>
          );
        })}
      </svg>

      {/* Module Nodes */}
      <div className="relative" style={{ minHeight: totalHeight }}>
        {modules.map((module, index) => {
          const completed = isCompleted(index);
          const locked    = isLocked(index);
          const active    = isActive(index);
          const unlocked  = !locked;
          const variant = completed
            ? 'completed'
            : unlockAllModules || active
              ? 'active'
              : 'locked';
          const nodeX     = getNodeX(index);

          return (
            <div
              key={module.id}
              id={`pipeline-node-${index}`}
              className="absolute flex flex-col items-center"
              style={{
                left: `${nodeX}%`,
                top: `${getModuleTop(index)}px`,
                transform: 'translateX(-50%)',
                zIndex: 10,
                width: nodeWidth,
                maxWidth: '100%',
              }}
            >
              <div className="relative mb-2">
                <button
                  type="button"
                  onClick={() => (unlocked || unlockAllModules) && onEnterModule(module.id)}
                  disabled={!unlocked && !unlockAllModules}
                  className={`relative transition-all duration-300 ${
                    unlocked || unlockAllModules
                      ? 'hover:scale-105 hover:-translate-y-1 cursor-pointer'
                      : 'cursor-not-allowed opacity-40'
                  }`}
                >
                  <IsometricBuilding variant={variant} size={BUILDING_SIZE} index={index} />
                  <div className={`absolute -top-1 right-1 w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 sm:border-[3px] flex items-center justify-center shadow-lg ${
                    darkMode ? 'border-border' : 'border-white'
                  } ${
                    locked ? 'bg-muted'
                    : completed ? 'bg-success' : 'bg-hatchFlow-accent'
                  } ${active ? 'animate-pulse' : ''}`}>
                    {locked && !unlockAllModules && (
                      <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
                    )}
                    {completed && <Check className="w-4 h-4 sm:w-5 sm:h-5 text-white stroke-[3]" />}
                    {active && <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-white fill-white" />}
                    {!locked && !completed && !active && unlockAllModules && (
                      <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-white fill-white opacity-90" />
                    )}
                  </div>
                </button>
              </div>

              <div className="text-center mt-1">
                {active && !unlockAllModules && (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold mb-2.5 bg-hatchFlow-accent/15 text-hatchFlow-accent border border-hatchFlow-accent/30">
                    <span className="text-sm">👉</span> You are here
                  </span>
                )}
                <span className={`block text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] mb-1 ${textMuted}`}>
                  Module {index + 1}
                </span>
                <h3 className={`text-sm sm:text-base font-bold leading-snug line-clamp-2 ${locked ? textLocked : textPrimary}`}>
                  {module.title}
                </h3>
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}