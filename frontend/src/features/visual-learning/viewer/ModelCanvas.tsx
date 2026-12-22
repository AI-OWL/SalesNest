'use client';

/**
 * React Three Fiber stage for interactive_3d: GLB meshes or Gaussian splats, orbit
 * controls, numbered hotspot markers, focus-on-hotspot, exploded view, and click-to-place
 * (admin). Loaded only through next/dynamic — never import this from server code.
 */

import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Bounds, Center, Html, OrbitControls, Splat, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Vec3, VisualHotspot } from '../types';

export interface ModelCanvasProps {
  url: string;
  format: 'glb' | 'splat';
  hotspots: VisualHotspot[];
  activeId: string | null;
  onSelect: (id: string) => void;
  /** Admin: next click on the mesh reports a model-space point. */
  placing?: boolean;
  onPlace?: (position: Vec3) => void;
  /** 0 = assembled, 1 = fully exploded (GLB with several meshes). */
  exploded?: number;
  onPartCount?: (n: number) => void;
  onInteract?: () => void;
}

type Part = { obj: THREE.Object3D; origin: THREE.Vector3; delta: THREE.Vector3 };

function useExplodeParts(root: THREE.Object3D): Part[] {
  return useMemo(() => {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    const spread = box.getSize(new THREE.Vector3()).length() * 0.35;
    const parts: Part[] = [];
    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh || !obj.parent) return;
      const meshCenter = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
      const dir = meshCenter.clone().sub(center);
      if (dir.lengthSq() < 1e-8) return;
      const worldPos = obj.getWorldPosition(new THREE.Vector3());
      const target = obj.parent.worldToLocal(worldPos.add(dir.normalize().multiplyScalar(spread)));
      parts.push({ obj, origin: obj.position.clone(), delta: target.sub(obj.position) });
    });
    return parts;
  }, [root]);
}

function GlbModel({
  url,
  exploded,
  onPartCount,
  onPointerDown,
}: {
  url: string;
  exploded: number;
  onPartCount?: (n: number) => void;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => scene.clone(true), [scene]);
  const parts = useExplodeParts(model);

  useEffect(() => onPartCount?.(parts.length), [parts.length, onPartCount]);
  useEffect(() => {
    for (const p of parts) p.obj.position.copy(p.origin).addScaledVector(p.delta, exploded);
  }, [exploded, parts]);

  return <primitive object={model} onPointerDown={onPointerDown} />;
}

function FocusController({
  controls,
  group,
  target,
}: {
  controls: React.RefObject<OrbitControlsImpl>;
  group: React.RefObject<THREE.Group>;
  target: Vec3 | null;
}) {
  const goal = useRef<THREE.Vector3 | null>(null);
  useEffect(() => {
    if (!target || !group.current) {
      goal.current = null;
      return;
    }
    goal.current = group.current.localToWorld(new THREE.Vector3(...target));
  }, [target, group]);
  useFrame(() => {
    const c = controls.current;
    if (!c || !goal.current) return;
    c.target.lerp(goal.current, 0.12);
    c.update();
    if (c.target.distanceToSquared(goal.current) < 1e-6) goal.current = null;
  });
  return null;
}

function Marker({
  index,
  hotspot,
  active,
  onSelect,
}: {
  index: number;
  hotspot: VisualHotspot;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  if (!hotspot.position) return null;
  return (
    <Html position={hotspot.position} center zIndexRange={[20, 0]}>
      <button
        type="button"
        onClick={() => onSelect(hotspot.id)}
        aria-label={`Hotspot ${index + 1}: ${hotspot.label}`}
        aria-pressed={active}
        className={
          'flex size-7 items-center justify-center rounded-full border text-xs font-semibold tabular-nums shadow-md transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50 ' +
          (active
            ? 'scale-110 border-transparent bg-[color:var(--blue)] text-white'
            : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] hover:scale-105')
        }
      >
        {index + 1}
      </button>
    </Html>
  );
}

export default function ModelCanvas({
  url,
  format,
  hotspots,
  activeId,
  onSelect,
  placing = false,
  onPlace,
  exploded = 0,
  onPartCount,
  onInteract,
}: ModelCanvasProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  const group = useRef<THREE.Group>(null);
  const interacted = useRef(false);
  const active = hotspots.find((h) => h.id === activeId) ?? null;

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!placing || !onPlace || !group.current) return;
    e.stopPropagation();
    const p = group.current.worldToLocal(e.point.clone());
    onPlace([p.x, p.y, p.z].map((v) => Math.round(v * 10000) / 10000) as Vec3);
  };

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [3, 2, 4], fov: 40, near: 0.01, far: 1000 }}
      gl={{ antialias: true, preserveDrawingBuffer: false }}
      style={{ cursor: placing ? 'crosshair' : 'grab', touchAction: 'none' }}
    >
      <hemisphereLight args={['#ffffff', '#8a8f98', 0.9]} />
      <directionalLight position={[5, 8, 5]} intensity={1.4} />
      <directionalLight position={[-6, 3, -4]} intensity={0.5} />
      <Suspense
        fallback={
          <Html center>
            <span className="whitespace-nowrap text-xs text-[color:var(--t2)]">Loading model…</span>
          </Html>
        }
      >
        <Bounds fit clip observe margin={1.15}>
          <Center>
            <group ref={group}>
              {format === 'glb' ? (
                <GlbModel
                  url={url}
                  exploded={exploded}
                  onPartCount={onPartCount}
                  onPointerDown={handlePointerDown}
                />
              ) : (
                <Splat src={url} />
              )}
              {hotspots.map((h, i) => (
                <Marker key={h.id} index={i} hotspot={h} active={h.id === activeId} onSelect={onSelect} />
              ))}
            </group>
          </Center>
        </Bounds>
      </Suspense>
      <OrbitControls
        ref={controls}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={0.2}
        onStart={() => {
          if (interacted.current) return;
          interacted.current = true;
          onInteract?.();
        }}
      />
      <FocusController controls={controls} group={group} target={active?.position ?? null} />
    </Canvas>
  );
}
