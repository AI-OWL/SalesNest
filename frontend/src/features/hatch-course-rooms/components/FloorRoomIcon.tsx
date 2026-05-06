'use client';

import type { RoomVariant } from './floorRoomTokens';
import { getRoomTokens } from './floorRoomTokens';

export type FloorRoomKey = 
  | 'lobby' 
  | 'briefing' 
  | 'warroom' 
  | 'intel' 
  | 'defense' 
  | 'strategy' 
  | 'boardroom';

/* ──────────────────────────────────────────────────────────────
   Main Icon Component
────────────────────────────────────────────────────────────── */
export function FloorRoomIcon({
  roomKey,
  variant,
  size = 92,
  progress,
}: {
  roomKey: FloorRoomKey;
  variant: RoomVariant;
  size?: number;
  progress?: number;
}) {
  const t = getRoomTokens(variant);
  const live = variant !== 'locked';
  const active = variant === 'active';
  const uid = `room-${roomKey}-${variant}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      aria-hidden
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={`${uid}-wallGrad`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={t.wall} />
          <stop offset="100%" stopColor={t.bg} />
        </linearGradient>
        
        {active && (
          <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}
      </defs>

      {/* Main Container */}
      <rect
        x="2" y="2" width="92" height="92" rx="16"
        fill={`url(#${uid}-wallGrad)`}
        stroke={t.border}
        strokeWidth={active ? 2.5 : 1}
      />

      {/* Perspective Floor */}
      <path d="M6 74 L90 74 L94 94 L2 94 Z" fill={t.floor} opacity="0.4" />

      <RoomInterior uid={uid} roomKey={roomKey} t={t} live={live} active={active} />
      
      <RoomLabel roomKey={roomKey} t={t} live={live} />
      
      <StatusBadge variant={variant} t={t} progress={progress} />
    </svg>
  );
}

/* ──────────────────────────────────────────────────────────────
   Room Interior Illustrations
────────────────────────────────────────────────────────────── */
function RoomInterior({ roomKey, t, live, active }: any) {
  const f = t.furniture; 
  const a = t.accent;
  const op = live ? 1 : 0.5;

  switch (roomKey) {
    case 'lobby':
      return (
        <g opacity={op}>
          <rect x="36" y="22" width="24" height="30" rx="1" stroke={f} strokeWidth="1.5" opacity="0.6" />
          <path d="M22 52 L74 52 L78 64 L18 64 Z" fill={f} />
          <rect x="22" y="52" width="52" height="3" fill={a} opacity="0.8" />
          <rect x="42" y="46" width="12" height="6" rx="1" fill={f} />
          <rect x="44" y="48" width="8" height="3" fill={t.bg} />
        </g>
      );

    case 'briefing':
      return (
        <g opacity={op}>
          <rect x="18" y="20" width="60" height="34" rx="2" fill={f} opacity="0.9" />
          <rect x="24" y="28" width="30" height="2" rx="1" fill={t.bg} opacity="0.4" />
          <path d="M12 62 L84 62 L88 70 L8 70 Z" fill={f} />
        </g>
      );

    case 'warroom':
      return (
        <g opacity={op}>
          <g transform="translate(14, 25) skewY(-5)">
            <rect width="28" height="18" rx="1" fill={f} />
            <path d="M4 12 L10 6 L18 10 L24 2" stroke={a} strokeWidth="2" fill="none" />
          </g>
          <g transform="translate(54, 25) skewY(5)">
            <rect width="28" height="18" rx="1" fill={f} />
            <rect x="4" y="4" width="20" height="2" fill={a} />
          </g>
          <path d="M10 54 L86 54 L90 60 L6 60 Z" fill={f} />
        </g>
      );

    case 'intel':
      return (
        <g opacity={op}>
          <rect x="20" y="18" width="56" height="34" rx="2" fill="#000" stroke={f} strokeWidth="1" />
          <circle cx="48" cy="35" r="12" stroke={a} strokeWidth="0.5" strokeDasharray="2 1" opacity="0.6" />
          <path d="M48 20 L48 50 M33 35 L63 35" stroke={a} opacity="0.3" />
          <path d="M12 60 L84 60 L88 70 L8 70 Z" fill={f} />
        </g>
      );

    case 'defense':
      return (
        <g opacity={op}>
          <path d="M15 20 L25 20 L25 65 L15 65 Z" fill={f} opacity="0.8" />
          <path d="M71 20 L81 20 L81 65 L71 65 Z" fill={f} opacity="0.8" />
          <path 
            d="M48 18 C55 18 62 23 62 36 C62 48 48 56 48 56 C48 56 34 48 34 36 C34 23 41 18 48 18Z" 
            fill={f} stroke={a} strokeWidth="1.5" 
          />
        </g>
      );

    case 'strategy':
      return (
        <g opacity={op}>
          <path d="M25 40 L40 40 L42 45 L23 45 Z" fill={f} />
          <path d="M56 40 L71 40 L73 45 L54 45 Z" fill={f} />
          <line x1="48" y1="15" x2="48" y2="75" stroke={f} strokeDasharray="3 3" opacity="0.5" />
          <circle cx="32" cy="30" r="3" fill={a} />
          <circle cx="64" cy="30" r="3" fill={f} opacity="0.5" />
        </g>
      );

    case 'boardroom':
    default:
      return (
        <g opacity={op}>
          <ellipse cx="48" cy="48" rx="28" ry="14" fill={f} opacity="0.5" />
          <ellipse cx="48" cy="45" rx="28" ry="14" fill={f} stroke={t.bg} strokeWidth="0.5" />
          <rect x="44" y="42" width="8" height="4" rx="0.5" fill={a} opacity="0.4" />
        </g>
      );
  }
}

/* ──────────────────────────────────────────────────────────────
   Helper UI Components
────────────────────────────────────────────────────────────── */
function RoomLabel({ roomKey, t, live }: any) {
  return (
    <text
      x="48" y="86" textAnchor="middle" fontSize="7" fontWeight="bold"
      fontFamily="monospace" fill={t.textColor} opacity={live ? 0.9 : 0.5}
    >
      {roomKey.toUpperCase()}
    </text>
  );
}

function StatusBadge({ variant, t, progress }: any) {
  if (variant === 'locked') {
    return (
      <g transform="translate(80, 14)">
        <circle r="8" fill={t.bg} stroke={t.border} strokeWidth="1" />
        <text y="3" textAnchor="middle" fontSize="9">🔒</text>
      </g>
    );
  }

  const isDone = variant === 'completed';
  const color = isDone ? t.accent : t.accent;

  return (
    <g transform="translate(80, 14)">
      <circle r="10" fill={t.bg} stroke={color} strokeWidth="1.5" />
      <text
        y="3" textAnchor="middle" fontSize="7" fontWeight="900"
        fill={color} fontFamily="sans-serif"
      >
        {isDone ? '✓' : `${progress ?? 0}%`}
      </text>
    </g>
  );
}

/* ──────────────────────────────────────────────────────────────
   Exports for Module Pipeline
────────────────────────────────────────────────────────────── */
const PIPELINE_FLOOR_ROOM_CYCLE: FloorRoomKey[] = [
  'lobby', 
  'briefing', 
  'warroom', 
  'intel', 
  'defense', 
  'strategy', 
  'boardroom',
];

export function floorRoomKeyFromModuleIndex(index: number): FloorRoomKey {
  return PIPELINE_FLOOR_ROOM_CYCLE[index % PIPELINE_FLOOR_ROOM_CYCLE.length]!;
}

/** * This is the component usually called by ModulePipelineNodeGraphic 
 */
export function PipelineModuleFloorIcon({
  variant,
  size = 92,
  index = 0,
  progress,
}: {
  variant: RoomVariant;
  size?: number;
  index?: number;
  progress?: number;
}) {
  return (
    <FloorRoomIcon 
      roomKey={floorRoomKeyFromModuleIndex(index)} 
      variant={variant} 
      size={size} 
      progress={progress}
    />
  );
}