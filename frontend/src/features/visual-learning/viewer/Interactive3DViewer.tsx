'use client';

import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Boxes, Expand, Hand, ImageIcon, Minimize2, Quote } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useVisualAssetFile } from '../api';
import type { LessonVisual, Vec3, VisualHotspot } from '../types';
import { hasWebGL } from '../webgl';

const ModelCanvas = dynamic(() => import('./ModelCanvas'), {
  ssr: false,
  loading: () => <StageMessage>Loading 3D viewer…</StageMessage>,
});

export interface Interactive3DViewerProps {
  visual: LessonVisual;
  /** Overrides visual.model (admin preview of an unattached asset). */
  modelName?: string | null;
  onHotspotView?: (hotspotId: string) => void;
  onExplore?: () => void;
  /** Admin: place the selected hotspot by clicking the model. */
  onPlaceHotspot?: (hotspotId: string, position: Vec3) => void;
  /** Controlled selection (admin editor keeps list and preview in sync). */
  activeId?: string | null;
  onActiveChange?: (id: string | null) => void;
  className?: string;
}

class StageBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function StageMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full min-h-[inherit] w-full items-center justify-center px-6 text-center text-sm text-[color:var(--t2)]">
      {children}
    </div>
  );
}

/**
 * interactive_3d block: rotatable model (or labeled photos) beside grounded explanations.
 * Hotspot text always comes from the lesson payload, which only carries document-grounded
 * or admin-approved copy.
 */
export function Interactive3DViewer({
  visual,
  modelName,
  onHotspotView,
  onExplore,
  onPlaceHotspot,
  activeId: controlledActive,
  onActiveChange,
  className,
}: Interactive3DViewerProps) {
  const hotspots = useMemo(() => visual.hotspots ?? [], [visual.hotspots]);
  const [innerActive, setInnerActive] = useState<string | null>(null);
  const activeId = controlledActive !== undefined ? controlledActive : innerActive;
  const [placing, setPlacing] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [partCount, setPartCount] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [imageIdx, setImageIdx] = useState(0);
  const [modelFailed, setModelFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewed = useRef(new Set<string>());

  const is3d = visual.format === 'glb' || visual.format === 'splat';
  const webgl = useMemo(() => hasWebGL(), []);
  const modelFile = modelName ?? visual.model ?? null;
  const showModel = is3d && webgl && !modelFailed && Boolean(modelFile);
  const model = useVisualAssetFile(showModel ? visual.assetId : null, modelFile);
  const active = hotspots.find((h) => h.id === activeId) ?? null;

  const select = useCallback(
    (id: string) => {
      const next = activeId === id ? null : id;
      setInnerActive(next);
      onActiveChange?.(next);
      const h = hotspots.find((x) => x.id === id);
      if (h?.imageIndex != null) setImageIdx(h.imageIndex);
      if (!viewed.current.has(id)) {
        viewed.current.add(id);
        onHotspotView?.(id);
      }
    },
    [activeId, hotspots, onActiveChange, onHotspotView],
  );

  useEffect(() => {
    if (!exploded) {
      setExplodeAmount(0);
      return undefined;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 450);
      setExplodeAmount(1 - (1 - k) ** 3);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [exploded]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrapRef.current?.requestFullscreen?.();
  };

  const images = <LabeledImages visual={visual} index={imageIdx} onIndex={setImageIdx} />;
  const fallbackNote = is3d && !showModel && visual.images.length > 0;

  return (
    <div
      ref={wrapRef}
      className={cn(
        'overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
        fullscreen && 'flex h-full flex-col rounded-none',
        className,
      )}
    >
      <div className={cn('grid gap-0 sm:grid-cols-[minmax(0,1fr)_220px]', fullscreen && 'flex-1')}>
        <div
          className={cn(
            'relative min-h-[300px] bg-[radial-gradient(ellipse_at_50%_40%,color-mix(in_oklab,var(--blue)_8%,var(--s2)),var(--s2))]',
            fullscreen ? 'h-full' : 'aspect-[4/3] sm:aspect-auto',
          )}
        >
          {showModel ? (
            model.status === 'ready' ? (
              <StageBoundary
                fallback={
                  <FallbackTrigger onFail={() => setModelFailed(true)}>{images}</FallbackTrigger>
                }
              >
                <ModelCanvas
                  url={model.url}
                  format={visual.format as 'glb' | 'splat'}
                  hotspots={hotspots}
                  activeId={activeId}
                  onSelect={select}
                  placing={placing}
                  onPlace={(pos) => {
                    if (activeId && onPlaceHotspot) onPlaceHotspot(activeId, pos);
                    setPlacing(false);
                  }}
                  exploded={explodeAmount}
                  onPartCount={setPartCount}
                  onInteract={onExplore}
                />
              </StageBoundary>
            ) : model.status === 'error' ? (
              <FallbackTrigger onFail={() => setModelFailed(true)}>{images}</FallbackTrigger>
            ) : (
              <StageMessage>Loading model…</StageMessage>
            )
          ) : visual.images.length ? (
            images
          ) : (
            <StageMessage>
              {is3d && !webgl
                ? "3D isn't supported on this device."
                : 'The model is still being prepared.'}
            </StageMessage>
          )}

          <div className="absolute right-2 top-2 flex gap-1.5">
            {showModel && visual.format === 'glb' && partCount > 1 ? (
              <StageButton
                label={exploded ? 'Assemble' : 'Exploded view'}
                pressed={exploded}
                onClick={() => setExploded((v) => !v)}
              >
                <Boxes className="size-4" aria-hidden />
              </StageButton>
            ) : null}
            <StageButton label={fullscreen ? 'Exit full view' : 'Full view'} onClick={toggleFullscreen}>
              {fullscreen ? <Minimize2 className="size-4" aria-hidden /> : <Expand className="size-4" aria-hidden />}
            </StageButton>
          </div>
          {showModel && model.status === 'ready' ? (
            <p className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-1.5 text-[11px] text-[color:var(--t3)]">
              <Hand className="size-3.5" aria-hidden />
              Drag to rotate · scroll or pinch to zoom
            </p>
          ) : null}
          {fallbackNote ? (
            <p className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-1.5 text-[11px] text-[color:var(--t3)]">
              <ImageIcon className="size-3.5" aria-hidden />
              Showing photos
            </p>
          ) : null}
        </div>

        <aside className="flex min-h-0 flex-col border-t border-[color:var(--line2)] sm:border-l sm:border-t-0">
          <p className="px-4 pb-2 pt-3 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
            {hotspots.length ? 'Explore' : visual.title}
          </p>
          {hotspots.length ? (
            <ol className="flex-1 overflow-y-auto px-2 pb-2">
              {hotspots.map((h, i) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => select(h.id)}
                    aria-expanded={h.id === activeId}
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                      h.id === activeId
                        ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] text-[color:var(--t1)]'
                        : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]/50',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums',
                        h.id === activeId
                          ? 'bg-[color:var(--blue)] text-white'
                          : viewed.current.has(h.id)
                            ? 'bg-[color:var(--s3)] text-[color:var(--t2)]'
                            : 'bg-[color:var(--s3)] text-[color:var(--t1)]',
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="font-medium leading-snug">{h.label}</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-4 pb-4 text-sm text-[color:var(--t2)]">Rotate the model to look around.</p>
          )}
        </aside>
      </div>

      {active ? (
        <HotspotDetail
          hotspot={active}
          placing={placing}
          canPlace={Boolean(onPlaceHotspot && showModel && visual.format === 'glb')}
          onTogglePlace={() => setPlacing((v) => !v)}
        />
      ) : hotspots.length ? (
        <p className="border-t border-[color:var(--line2)] px-4 py-3 text-sm text-[color:var(--t2)]">
          Select a numbered point to see what to tell the customer about it.
        </p>
      ) : null}
    </div>
  );
}

function HotspotDetail({
  hotspot,
  placing,
  canPlace,
  onTogglePlace,
}: {
  hotspot: VisualHotspot;
  placing: boolean;
  canPlace: boolean;
  onTogglePlace: () => void;
}) {
  return (
    <div className="border-t border-[color:var(--line2)] px-4 py-3" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-[color:var(--t1)]">{hotspot.label}</p>
        {canPlace ? (
          <button
            type="button"
            onClick={onTogglePlace}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-[color:var(--blue)] hover:bg-[color:var(--s3)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          >
            {placing ? 'Click the model…' : hotspot.position ? 'Move point' : 'Place on model'}
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-sm leading-relaxed text-[color:var(--t2)]">{hotspot.body}</p>
      {hotspot.source ? (
        <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-[color:var(--t3)]">
          <Quote className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span>From your documents: “{hotspot.source}”</span>
        </p>
      ) : null}
    </div>
  );
}

function StageButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn(
        'flex size-8 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]/90 text-[color:var(--t1)] shadow-sm backdrop-blur transition-colors hover:bg-[color:var(--s3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
        pressed && 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))] text-[color:var(--blue)]',
      )}
    >
      {children}
    </button>
  );
}

function FallbackTrigger({ onFail, children }: { onFail: () => void; children: ReactNode }) {
  useEffect(() => onFail(), [onFail]);
  return <>{children}</>;
}

function LabeledImages({
  visual,
  index,
  onIndex,
}: {
  visual: LessonVisual;
  index: number;
  onIndex: (i: number) => void;
}) {
  const names = visual.images ?? [];
  const safe = Math.min(Math.max(index, 0), Math.max(names.length - 1, 0));
  const current = useVisualAssetFile(names.length ? visual.assetId : null, names[safe]);
  if (!names.length) return <StageMessage>No photos uploaded.</StageMessage>;
  return (
    <div className="flex h-full min-h-[inherit] flex-col">
      <div className="relative flex flex-1 items-center justify-center p-3">
        {current.status === 'ready' ? (
          // eslint-disable-next-line @next/next/no-img-element -- authenticated blob URL
          <img
            src={current.url}
            alt={`${visual.title} photo ${safe + 1} of ${names.length}`}
            className="max-h-[360px] w-full rounded-lg object-contain"
          />
        ) : (
          <div className="sn-skeleton-shimmer h-[260px] w-full rounded-lg" aria-hidden />
        )}
      </div>
      {names.length > 1 ? (
        <div className="flex gap-1.5 overflow-x-auto px-3 pb-3" role="tablist" aria-label="Photos">
          {names.map((n, i) => (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={i === safe}
              onClick={() => onIndex(i)}
              className={cn(
                'h-1.5 min-w-6 flex-1 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                i === safe ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--s3)] hover:bg-[color:var(--s4)]',
              )}
            >
              <span className="sr-only">Photo {i + 1}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
