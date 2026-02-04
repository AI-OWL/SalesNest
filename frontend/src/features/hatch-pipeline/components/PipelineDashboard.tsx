'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SkillTreeGraph, SKILL_TREE_NODE_POSITIONS, SKILL_TREE_VIEWBOX } from '@/features/hatch-course-rooms';
import type { Course } from '@/features/hatch-course-rooms';
import { useHatchProgress } from '@/features/hatch-course-rooms/useHatchProgress';
import type { SkillId, SkillProgress } from '@/features/hatch-course-rooms/skills';
import { ActiveMissionsList, type Mission } from './ActiveMissionsList';
import { PipelineMap, type PipelineBuilding } from './PipelineMap';
import { BuildingModal } from './BuildingModal';
import { ConnectionPath } from './ConnectionPath';

const SKILL_ORDER: SkillId[] = [
  'discovery',
  'listening',
  'objections',
  'value_framing',
  'closing',
  'next_steps',
];

function getFirstLockedSkillId(skills: SkillProgress[]): SkillId | null {
  const map = new Map(skills.map((s) => [s.id, s]));
  for (const id of SKILL_ORDER) {
    const s = map.get(id);
    if (s && s.level === 0 && s.progress === 0) return id;
  }
  return null;
}

const DEFAULT_BUILDINGS: PipelineBuilding[] = [
  { id: 'b1', name: 'Discovery', left: 30, top: 25 },
  { id: 'b2', name: 'Objections', left: 70, top: 45 },
  { id: 'b3', name: 'Closing', left: 50, top: 75 },
];

const DEFAULT_MISSIONS: Mission[] = [
  { id: 'm1', title: 'Discovery Basics', description: 'Learn discovery call fundamentals', progress: 60, estMinutes: 12, buildingId: 'b1' },
  { id: 'm2', title: 'Handle Objections', description: 'Practice objection handling', progress: 0, estMinutes: 15, buildingId: 'b2' },
  { id: 'm3', title: 'Close the Deal', description: 'Closing techniques', progress: 0, estMinutes: 10, buildingId: 'b3' },
];

export interface PipelineDashboardProps {
  skills: SkillProgress[];
  missions?: Mission[];
  buildings?: PipelineBuilding[];
  className?: string;
}

const PIPELINE_COURSE_ID = 'pipeline-demo';

function buildPipelineCourse(buildings: PipelineBuilding[]): Course {
  return {
    id: PIPELINE_COURSE_ID,
    title: 'Pipeline',
    description: '',
    modules: buildings.map((b) => ({
      id: b.id,
      title: b.name,
      description: '',
      difficulty: 'easy',
      estMinutes: 10,
      blocks: [],
    })),
  };
}

export function PipelineDashboard({
  skills,
  missions = DEFAULT_MISSIONS,
  buildings = DEFAULT_BUILDINGS,
  className = '',
}: PipelineDashboardProps) {
  const [activeBuildingId, setActiveBuildingId] = useState<string | null>(buildings[0]?.id ?? null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pathCoords, setPathCoords] = useState<{ from: { x: number; y: number }; to: { x: number; y: number }; width: number; height: number } | null>(null);
  const [animatingUnlockToId, setAnimatingUnlockToId] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const buildingRefsMap = useRef<Map<string, HTMLElement>>(new Map());
  const skillTreeSvgRef = useRef<SVGSVGElement | null>(null);

  const course = useMemo(() => buildPipelineCourse(buildings), [buildings]);
  const {
    isModuleUnlocked,
    setCallStatus,
    lastCallSuccessModuleId,
    consumeCallSuccess,
  } = useHatchProgress(course);

  const unlockedBuildingIds = useMemo(() => {
    const nextIdWhileAnimating =
      lastCallSuccessModuleId != null
        ? nextBuildingIdAfter(lastCallSuccessModuleId)
        : null;
    return buildings
      .filter(
        (b) =>
          isModuleUnlocked(b.id) &&
          !(nextIdWhileAnimating != null && b.id === nextIdWhileAnimating)
      )
      .map((b) => b.id);
  }, [buildings, isModuleUnlocked, lastCallSuccessModuleId, nextBuildingIdAfter]);

  const nextBuildingIdAfter = useCallback(
    (buildingId: string) => {
      const idx = buildings.findIndex((b) => b.id === buildingId);
      return buildings[idx + 1]?.id ?? null;
    },
    [buildings]
  );

  const firstLockedId = getFirstLockedSkillId(skills);
  const activeBuilding = activeBuildingId ? buildings.find((b) => b.id === activeBuildingId) : null;

  const isUnlockAnimating = lastCallSuccessModuleId != null;
  const unlockFromId = lastCallSuccessModuleId;
  const unlockToId = nextBuildingIdAfter(lastCallSuccessModuleId ?? '') ?? animatingUnlockToId;

  const onBuildingRef = useCallback((id: string, el: HTMLElement | null) => {
    if (el) buildingRefsMap.current.set(id, el);
    else buildingRefsMap.current.delete(id);
  }, []);

  const updatePath = useCallback(() => {
    const container = mapContainerRef.current;
    if (!container) {
      setPathCoords(null);
      return;
    }
    const containerRect = container.getBoundingClientRect();

    if (isUnlockAnimating && unlockFromId && unlockToId) {
      const fromEl = buildingRefsMap.current.get(unlockFromId);
      const toEl = buildingRefsMap.current.get(unlockToId);
      if (!fromEl || !toEl) {
        setPathCoords(null);
        return;
      }
      const fromR = fromEl.getBoundingClientRect();
      const toR = toEl.getBoundingClientRect();
      setPathCoords({
        from: {
          x: fromR.left - containerRect.left + fromR.width / 2,
          y: fromR.top - containerRect.top + fromR.height / 2,
        },
        to: {
          x: toR.left - containerRect.left + toR.width / 2,
          y: toR.top - containerRect.top + toR.height / 2,
        },
        width: containerRect.width,
        height: containerRect.height,
      });
      return;
    }

    const svg = skillTreeSvgRef.current;
    if (!svg || !activeBuildingId || !firstLockedId) {
      setPathCoords(null);
      return;
    }
    const buildingEl = buildingRefsMap.current.get(activeBuildingId);
    if (!buildingEl) {
      setPathCoords(null);
      return;
    }
    const buildingRect = buildingEl.getBoundingClientRect();
    const fromX = buildingRect.left - containerRect.left + buildingRect.width / 2;
    const fromY = buildingRect.top - containerRect.top + buildingRect.height / 2;

    const svgRect = svg.getBoundingClientRect();
    const nodePos = SKILL_TREE_NODE_POSITIONS[firstLockedId];
    const vw = SKILL_TREE_VIEWBOX.width;
    const vh = SKILL_TREE_VIEWBOX.height;
    const nodePxX = (nodePos.x / vw) * svgRect.width;
    const nodePxY = (nodePos.y / vh) * svgRect.height;
    const toX = svgRect.left - containerRect.left + nodePxX;
    const toY = svgRect.top - containerRect.top + nodePxY;

    setPathCoords({
      from: { x: fromX, y: fromY },
      to: { x: toX, y: toY },
      width: containerRect.width,
      height: containerRect.height,
    });
  }, [activeBuildingId, firstLockedId, isUnlockAnimating, unlockFromId, unlockToId]);

  useEffect(() => {
    if (lastCallSuccessModuleId) {
      const nextId = nextBuildingIdAfter(lastCallSuccessModuleId);
      if (nextId) setAnimatingUnlockToId(nextId);
    } else {
      setAnimatingUnlockToId(null);
    }
  }, [lastCallSuccessModuleId, nextBuildingIdAfter]);

  useEffect(() => {
    updatePath();
    const container = mapContainerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(updatePath);
    ro.observe(container);
    const t = setTimeout(updatePath, 300);
    return () => {
      ro.disconnect();
      clearTimeout(t);
    };
  }, [updatePath]);

  const handlePathAnimationComplete = useCallback(() => {
    consumeCallSuccess();
    setAnimatingUnlockToId(null);
  }, [consumeCallSuccess]);

  const handleBuildingClick = useCallback((building: PipelineBuilding) => {
    setActiveBuildingId(building.id);
    setModalOpen(true);
  }, []);

  return (
    <div className={`grid grid-cols-1 lg:grid-cols-3 gap-6 font-jakarta ${className}`} style={{ color: '#2E1065' }}>
      {/* Left: Active Missions */}
      <aside className="lg:col-span-1 space-y-4">
        <ActiveMissionsList
          missions={missions}
          onSelectMission={(m) => m.buildingId && setActiveBuildingId(m.buildingId)}
        />
      </aside>

      {/* Center + Right: Pipeline map, connection path overlay, and Skill Tree (one ref container so path can span both) */}
      <div
        ref={mapContainerRef}
        className="lg:col-span-2 relative min-h-[420px] grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        {/* Center: Sales Pipeline map */}
        <div className="relative w-full min-h-[400px] rounded-2xl border border-white/60 bg-white/20 backdrop-blur-sm overflow-visible">
          <PipelineMap
            buildings={buildings}
            activeBuildingId={activeBuildingId}
            onBuildingClick={handleBuildingClick}
            onBuildingRef={onBuildingRef}
            unlockedBuildingIds={unlockedBuildingIds}
            animateUnlockBuildingId={animatingUnlockToId}
          />
        </div>

        {/* Right: RPG Skill Tree sidebar */}
        <div className="relative min-h-[400px] flex justify-center lg:justify-start">
          <div className="relative w-full max-w-[260px] h-[450px]" style={{ pointerEvents: 'none' }}>
            <SkillTreeGraph skills={skills} svgRef={skillTreeSvgRef} useRelativeLayout />
          </div>
        </div>

        {/* Connection path overlay — spans center+right so path goes from building to node */}
        {pathCoords && (
          <ConnectionPath
            from={pathCoords.from}
            to={pathCoords.to}
            width={pathCoords.width}
            height={pathCoords.height}
            strokeWidth={3}
            animate={isUnlockAnimating}
            onAnimationComplete={handlePathAnimationComplete}
          />
        )}
      </div>

      <BuildingModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        buildingName={activeBuilding?.name ?? 'Building'}
        moduleId={activeBuildingId}
        onCallSuccess={
          activeBuildingId
            ? () => setCallStatus(activeBuildingId, 'success')
            : undefined
        }
      />
    </div>
  );
}
