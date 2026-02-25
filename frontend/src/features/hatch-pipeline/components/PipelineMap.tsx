'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Building2 } from 'lucide-react';

export interface PipelineBuilding {
  id: string;
  name: string;
  /** Position as percentage of container: 0-100 */
  left: number;
  top: number;
}

export interface PipelineMapProps {
  buildings: PipelineBuilding[];
  activeBuildingId: string | null;
  onBuildingClick: (building: PipelineBuilding) => void;
  /** Callback when a building ref is mounted so we can measure position */
  onBuildingRef?: (id: string, el: HTMLElement | null) => void;
  /** Building IDs that are unlocked (full color, clickable). Others are grayscale and not clickable. */
  unlockedBuildingIds?: string[];
  /** When set, this building animates from grayscale to full color (unlock animation). */
  animateUnlockBuildingId?: string | null;
  className?: string;
}

const NODE_UNLOCK_DURATION = 0.6;

export function PipelineMap({
  buildings,
  activeBuildingId,
  onBuildingClick,
  onBuildingRef,
  unlockedBuildingIds = [],
  animateUnlockBuildingId = null,
  className = '',
}: PipelineMapProps) {
  const isUnlocked = (id: string) => unlockedBuildingIds.includes(id);
  const isAnimatingUnlock = (id: string) => animateUnlockBuildingId === id;

  return (
    <div className={`relative w-full h-full min-h-[400px] ${className}`}>
      {buildings.map((b) => {
        const unlocked = isUnlocked(b.id);
        const animating = isAnimatingUnlock(b.id);
        const clickable = unlocked;

        return (
          <motion.button
            key={b.id}
            type="button"
            ref={(el) => onBuildingRef?.(b.id, el as HTMLElement | null)}
            onClick={() => clickable && onBuildingClick(b)}
            disabled={!clickable}
            className="absolute rounded-2xl border border-white/60 bg-white/40 backdrop-blur-md p-4 shadow-[0_25px_50px_-12px_rgba(124,58,237,0.25)] transition-all hover:shadow-[0_25px_50px_-12px_rgba(124,58,237,0.4)] hover:border-white/80 flex flex-col items-center gap-2 w-24 min-w-0 disabled:cursor-not-allowed disabled:opacity-90 disabled:hover:shadow-[0_25px_50px_-12px_rgba(124,58,237,0.25)] disabled:hover:border-white/60"
            style={{
              left: `${b.left}%`,
              top: `${b.top}%`,
              transform: 'translate(-50%, -50%)',
              outline: activeBuildingId === b.id ? '2px solid #A78BFA' : undefined,
            }}
            initial={false}
            animate={{
              filter: unlocked || animating ? 'grayscale(0)' : 'grayscale(1)',
            }}
            transition={{
              duration: animating ? NODE_UNLOCK_DURATION : 0.3,
              ease: [0.25, 0.46, 0.45, 0.94],
            }}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#A78BFA]/20">
              <Building2 className="h-6 w-6 text-[#7C3AED]" />
            </div>
            <span
              className="text-xs font-medium text-center leading-tight line-clamp-2"
              style={{ color: '#2E1065' }}
            >
              {b.name}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
