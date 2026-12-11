'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Loader2, Trash2, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  analyzeVisualAsset,
  approveVisualAsset,
  attachVisualAsset,
  deleteVisualAsset,
  detachVisualAsset,
  removeVisualMedia,
  updateVisualAsset,
  uploadVisualMedia,
  useVisualAssetFile,
  visualAssetKeys,
} from '../api';
import type { LessonVisual, VisualAnalysis, VisualAsset, VisualHotspot } from '../types';
import { Interactive3DViewer } from '../viewer/Interactive3DViewer';
import { HotspotEditor } from './HotspotEditor';

const BTN =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sn-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 disabled:cursor-not-allowed disabled:opacity-50';
const BTN_PRIMARY = `${BTN} bg-[color:var(--blue)] text-[color:var(--color-primary-text)] hover:opacity-90`;
const BTN_SECONDARY = `${BTN} border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] hover:bg-[color:var(--s3)]/60`;

const KIND_LABEL: Record<VisualAsset['kind'], string> = {
  product: 'Product',
  scene: 'Scene',
};

const STATUS_LABEL: Record<VisualAsset['status'], string> = {
  draft: 'Needs analysis',
  analyzing: 'Analyzing…',
  analyzed: 'Review analysis',
  queued: 'Queued for 3D',
  generating: 'Generating 3D…',
  ready: 'Ready',
  failed: 'Generation failed',
};

const ACCEPT: Record<VisualAsset['kind'], string> = {
  product: 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.glb,.splat',
  scene: 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.glb,.splat',
};

function errMsg(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong';
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-t border-[color:var(--line2)] px-4 py-4">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h4 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">{title}</h4>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Thumb({ assetId, name, onRemove, disabled }: { assetId: string; name: string; onRemove: () => void; disabled: boolean }) {
  const file = useVisualAssetFile(assetId, name);
  return (
    <div className="group relative size-16 overflow-hidden rounded-lg bg-[color:var(--s3)]">
      {file.status === 'ready' ? (
        // eslint-disable-next-line @next/next/no-img-element -- authenticated blob URL
        <img src={file.url} alt="" className="size-full object-cover" />
      ) : null}
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        aria-label="Remove photo"
        className="absolute right-0.5 top-0.5 flex size-5 items-center justify-center rounded-full bg-[color:var(--s1)]/90 text-[color:var(--t1)] opacity-0 shadow-sm transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
      >
        <X className="size-3" aria-hidden />
      </button>
    </div>
  );
}

function GapReport({ asset, analysis }: { asset: VisualAsset; analysis: VisualAnalysis }) {
  if (analysis.error) return <p className="text-sn-sm text-[color:var(--a)]">{analysis.error}</p>;
  if (analysis.is_product_related === false && analysis.viability === 'not_applicable') {
    return (
      <p className="text-sn-sm text-[color:var(--t2)]">
        This doesn&apos;t look like a physical product or place, so lessons keep the structured text flow
        (situation, key knowledge, why it matters, practice, check). {analysis.reasoning}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2.5 text-sn-sm">
      {analysis.subject ? (
        <p className="text-[color:var(--t1)]">
          <span className="font-medium">{analysis.subject}</span>
          <span className="text-[color:var(--t3)]">
            {' '}· {analysis.usable_count ?? 0} usable of {analysis.image_count ?? 0} photos
            {analysis.video_count ? ` · ${analysis.video_count} video` : ''}
          </span>
        </p>
      ) : null}
      {analysis.covered_angles?.length ? (
        <p className="text-[color:var(--t2)]">
          <span className="text-[color:var(--t3)]">Covered: </span>
          {analysis.covered_angles.join(', ')}
        </p>
      ) : null}
      {analysis.missing_angles?.length ? (
        <p className="text-[color:var(--t2)]">
          <span className="text-[color:var(--t3)]">Missing: </span>
          {analysis.missing_angles.join(', ')}
        </p>
      ) : null}
      {analysis.recommendation ? (
        <p
          className={cn(
            'rounded-lg px-3 py-2',
            analysis.use_3d
              ? 'bg-[color:var(--s2)] text-[color:var(--t1)]'
              : 'bg-[color:var(--at)] text-[color:var(--a)]',
          )}
        >
          {analysis.recommendation}
        </p>
      ) : null}
      {analysis.vision_error ? <p className="text-sn-xs text-[color:var(--t3)]">{analysis.vision_error}</p> : null}
    </div>
  );
}

/** One visual asset: upload → analysis/gap report → approve → preview + hotspot edit → attach. */
export function VisualAssetCard({
  asset,
  courseId,
  modules,
  defaultOpen = false,
  onRemoved,
}: {
  asset: VisualAsset;
  courseId?: string | null;
  /** Lets admins scope attach to one module. */
  modules?: Array<{ id: string; title: string }>;
  defaultOpen?: boolean;
  onRemoved?: (id: string) => void;
}) {
  const [moduleId, setModuleId] = useState('');
  const qc = useQueryClient();
  const [open, setOpen] = useState(defaultOpen);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [draft, setDraft] = useState<VisualHotspot[]>(asset.hotspots);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sourceText, setSourceText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!dirty) setDraft(asset.hotspots);
  }, [asset.hotspots, dirty]);

  const setAsset = (next: VisualAsset) => {
    qc.setQueryData(visualAssetKeys.one(next.id), next);
    void qc.invalidateQueries({ queryKey: ['visual-assets', 'list'] });
  };
  const upload = useMutation({
    mutationFn: (files: File[]) => uploadVisualMedia(asset.id, files),
    onSuccess: (r) => {
      setAsset(r);
      setMessage({ tone: 'ok', text: 'Uploaded. Run the analysis to check coverage.' });
    },
    onError: (e) => setMessage({ tone: 'warn', text: errMsg(e) }),
  });
  const remove = useMutation({
    mutationFn: (name: string) => removeVisualMedia(asset.id, name),
    onSuccess: setAsset,
    onError: (e) => setMessage({ tone: 'warn', text: errMsg(e) }),
  });
  const analyze = useMutation({
    mutationFn: () => analyzeVisualAsset(asset.id),
    onSuccess: (r) => {
      setAsset(r);
      setMessage(null);
    },
    onError: (e) => {
      setMessage({ tone: 'warn', text: errMsg(e) });
      void qc.invalidateQueries({ queryKey: ['visual-assets', 'list'] });
    },
  });
  const approve = useMutation({
    mutationFn: (body: { mode: '3d' | 'images'; allow_rough_preview?: boolean }) => approveVisualAsset(asset.id, body),
    onSuccess: (r) => {
      setAsset(r);
      setMessage({
        tone: 'ok',
        text: r.status === 'ready' ? 'Ready to preview.' : '3D generation started. This page updates on its own.',
      });
    },
    onError: (e) => setMessage({ tone: 'warn', text: errMsg(e) }),
  });
  const saveHotspots = useMutation({
    mutationFn: (hotspots: VisualHotspot[]) => updateVisualAsset(asset.id, { hotspots }),
    onSuccess: (r) => {
      setDirty(false);
      setDraft(r.hotspots);
      setAsset(r);
      setMessage({ tone: 'ok', text: r.attach_state === 'done' ? 'Saved and updated in lessons.' : 'Hotspots saved.' });
    },
    onError: (e) => setMessage({ tone: 'warn', text: errMsg(e) }),
  });
  const saveSource = useMutation({
    mutationFn: () => updateVisualAsset(asset.id, { source_text: sourceText }),
    onSuccess: (r) => {
      setAsset(r);
      setSourceOpen(false);
      setSourceText('');
      setMessage({ tone: 'ok', text: 'Document text saved. Re-run the analysis for grounded hotspots.' });
    },
    onError: (e) => setMessage({ tone: 'warn', text: errMsg(e) }),
  });
  const attach = useMutation({
    mutationFn: () => attachVisualAsset(asset.id, courseId as string, moduleId || null),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: visualAssetKeys.all });
      window.dispatchEvent(new CustomEvent('library-modules-changed'));
      setMessage({
        tone: r.lessons_updated ? 'ok' : 'warn',
        text: r.lessons_updated
          ? `Added to ${r.lessons_updated} lesson${r.lessons_updated === 1 ? '' : 's'}${r.lessons_skipped ? ` (${r.lessons_skipped} unrelated lessons left as text)` : ''}.`
          : 'No lessons mention this product yet, so nothing was added.',
      });
    },
    onError: (e) => setMessage({ tone: 'warn', text: errMsg(e) }),
  });
  const detach = useMutation({
    mutationFn: () => detachVisualAsset(asset.id, courseId as string),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: visualAssetKeys.all });
      window.dispatchEvent(new CustomEvent('library-modules-changed'));
      setMessage({ tone: 'ok', text: 'Removed from lessons.' });
    },
    onError: (e) => setMessage({ tone: 'warn', text: errMsg(e) }),
  });
  const del = useMutation({
    mutationFn: () => deleteVisualAsset(asset.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: visualAssetKeys.all });
      if (asset.attach_state === 'done') window.dispatchEvent(new CustomEvent('library-modules-changed'));
      onRemoved?.(asset.id);
    },
    onError: (e) => setMessage({ tone: 'warn', text: errMsg(e) }),
  });

  const busy =
    upload.isPending || remove.isPending || analyze.isPending || approve.isPending || attach.isPending || detach.isPending || del.isPending;
  const generating = asset.status === 'queued' || asset.status === 'generating';
  const a = asset.analysis;
  const images = asset.media.filter((m) => m.kind === 'image');
  const others = asset.media.filter((m) => m.kind !== 'image');
  const canPlace = asset.model_format === 'glb';

  const previewVisual: LessonVisual | null = useMemo(() => {
    if (asset.status !== 'ready' || !asset.model_format) return null;
    return {
      type: 'interactive_3d',
      assetId: asset.id,
      title: asset.title,
      format: asset.model_format,
      model: asset.model_name,
      images: images.map((m) => m.name),
      hotspots: draft.filter((h) => h.label.trim().length >= 2),
    };
  }, [asset, images, draft]);

  const editHotspots = (next: VisualHotspot[]) => {
    setDraft(next);
    setDirty(true);
  };
  const hotspotsValid = draft.every((h) => h.label.trim().length >= 2 && h.body.trim().length > 0);

  return (
    <div className="overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[color:var(--s2)]/60"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{asset.title}</p>
          <p className="text-sn-xs text-[color:var(--t3)]">
            {KIND_LABEL[asset.kind]} ·{' '}
            {asset.media.length} file{asset.media.length === 1 ? '' : 's'}
            {asset.attach_state === 'done' ? ' · In lessons' : asset.attach_state === 'pending' ? ' · Adds to lessons when ready' : ''}
          </p>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-sn-xs font-medium',
            asset.status === 'ready' ? 'text-[color:var(--g)]' : asset.status === 'failed' ? 'text-[color:var(--a)]' : 'text-[color:var(--t2)]',
          )}
        >
          {generating || asset.status === 'analyzing' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {STATUS_LABEL[asset.status]}
        </span>
        <ChevronDown className={cn('size-4 text-[color:var(--t3)] transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open ? (
        <div>
          {message ? (
            <div
              role="status"
              className={cn(
                'mx-4 mb-3 flex items-start justify-between gap-3 rounded-lg px-3 py-2 text-sn-xs',
                message.tone === 'ok' ? 'bg-[color:var(--s2)] text-[color:var(--t1)]' : 'bg-[color:var(--at)] text-[color:var(--a)]',
              )}
            >
              <span>{message.text}</span>
              <button type="button" onClick={() => setMessage(null)} className="font-semibold hover:underline">
                Dismiss
              </button>
            </div>
          ) : null}

          <Section
            title="Photos, video, or model"
            aside={
              <button
                type="button"
                className={BTN_SECONDARY}
                disabled={busy || generating}
                onClick={() => fileRef.current?.click()}
              >
                {upload.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
                Upload
              </button>
            }
          >
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ACCEPT[asset.kind]}
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                if (files.length) upload.mutate(files);
              }}
            />
            {asset.media.length === 0 ? (
              <p className="text-sn-sm text-[color:var(--t2)]">
                Upload 8+ photos around the product (front, back, sides, top, details), a short walk-around video, or a GLB/.splat
                you already have.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {images.slice(0, 24).map((m) => (
                  <Thumb key={m.name} assetId={asset.id} name={m.name} disabled={busy || generating} onRemove={() => remove.mutate(m.name)} />
                ))}
                {images.length > 24 ? (
                  <span className="flex size-16 items-center justify-center rounded-lg bg-[color:var(--s2)] text-sn-xs text-[color:var(--t2)]">
                    +{images.length - 24}
                  </span>
                ) : null}
                {others.map((m) => (
                  <span
                    key={m.name}
                    className="inline-flex h-8 items-center gap-1.5 self-center rounded-lg bg-[color:var(--s2)] pl-2.5 pr-1 text-sn-xs text-[color:var(--t1)]"
                  >
                    {m.label || m.name} · {m.kind}
                    <button
                      type="button"
                      onClick={() => remove.mutate(m.name)}
                      disabled={busy || generating}
                      aria-label={`Remove ${m.kind}`}
                      className="flex size-6 items-center justify-center rounded-md hover:bg-[color:var(--s3)]"
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="mt-3">
              {sourceOpen ? (
                <div className="flex flex-col gap-2">
                  <textarea
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    rows={5}
                    placeholder="Paste the product sheet, manual, or spec text. Hotspot explanations are checked against it."
                    className="w-full resize-y rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)]"
                  />
                  <div className="flex gap-2">
                    <button type="button" className={BTN_PRIMARY} disabled={saveSource.isPending || sourceText.trim().length < 20} onClick={() => saveSource.mutate()}>
                      Save text
                    </button>
                    <button type="button" className={BTN_SECONDARY} onClick={() => setSourceOpen(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sn-xs text-[color:var(--t3)]">
                  {asset.has_source_text
                    ? 'Document text is attached for grounding. '
                    : courseId
                      ? 'No document text yet; the analysis will ground on this course’s lessons. '
                      : 'No document text yet. '}
                  <button type="button" onClick={() => setSourceOpen(true)} className="font-medium text-[color:var(--blue)] hover:underline">
                    {asset.has_source_text ? 'Replace' : 'Paste document text'}
                  </button>
                </p>
              )}
            </div>
          </Section>

          <Section
            title="Analysis"
            aside={
              <button
                type="button"
                className={a && !a.stale ? BTN_SECONDARY : BTN_PRIMARY}
                disabled={busy || generating || asset.media.length === 0}
                onClick={() => analyze.mutate()}
              >
                {analyze.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {analyze.isPending ? 'Analyzing…' : a && !a.error ? 'Re-run' : 'Analyze'}
              </button>
            }
          >
            {a && !a.stale ? (
              <GapReport asset={asset} analysis={a} />
            ) : (
              <p className="text-sn-sm text-[color:var(--t2)]">
                {a?.stale ? 'Files changed since the last analysis. Run it again.' : 'Checks what the files show, which angles are missing, and whether 3D will work.'}
              </p>
            )}

            {a && !a.stale && !a.error && asset.status !== 'ready' && !generating ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {a.viability === 'uploaded_model' ? (
                  <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={() => approve.mutate({ mode: '3d' })}>
                    Use uploaded model
                  </button>
                ) : null}
                {a.generation_possible && a.viability !== 'uploaded_model' && a.use_3d ? (
                  <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={() => approve.mutate({ mode: '3d' })}>
                    Generate 3D model
                  </button>
                ) : null}
                {a.viability === 'single_image_preview' && a.provider ? (
                  <button
                    type="button"
                    className={BTN_SECONDARY}
                    disabled={busy}
                    onClick={() => approve.mutate({ mode: '3d', allow_rough_preview: true })}
                  >
                    Generate rough preview
                  </button>
                ) : null}
                {a.labeled_images_possible ? (
                  <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => approve.mutate({ mode: 'images' })}>
                    Use labeled photos
                  </button>
                ) : null}
                {!a.provider && a.use_3d && a.viability !== 'uploaded_model' ? (
                  <p className="basis-full text-sn-xs text-[color:var(--t3)]">
                    No 3D generator is configured on the server. Use labeled photos, or upload a GLB/.splat made with Polycam, Luma, or Nerfstudio.
                  </p>
                ) : null}
              </div>
            ) : null}

            {generating ? (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700"
                    style={{ width: `${Math.max(4, Math.min(100, asset.generation.progress ?? 0))}%` }}
                  />
                </div>
                <p className="mt-1.5 text-sn-xs text-[color:var(--t3)]">
                  {asset.generation.provider ? `Using ${asset.generation.provider}` : 'Waiting for a generator'}
                  {asset.generation.pipeline ? ` · ${asset.generation.pipeline}` : ''}. You can leave this page.
                </p>
              </div>
            ) : null}
            {asset.status === 'failed' ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <p className="basis-full text-sn-sm text-[color:var(--a)]">{asset.generation.error || '3D generation failed.'}</p>
                <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => approve.mutate({ mode: '3d' })}>
                  Try again
                </button>
                {images.length ? (
                  <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => approve.mutate({ mode: 'images' })}>
                    Use labeled photos
                  </button>
                ) : null}
              </div>
            ) : null}
          </Section>

          {previewVisual ? (
            <Section title="Preview">
              <Interactive3DViewer
                visual={previewVisual}
                activeId={selected}
                onActiveChange={setSelected}
                onPlaceHotspot={
                  canPlace
                    ? (id, position) => editHotspots(draft.map((h) => (h.id === id ? { ...h, position } : h)))
                    : undefined
                }
              />
            </Section>
          ) : null}

          {a || draft.length ? (
            <Section
              title="Hotspots"
              aside={
                dirty ? (
                  <button
                    type="button"
                    className={BTN_PRIMARY}
                    disabled={saveHotspots.isPending || !hotspotsValid}
                    onClick={() => saveHotspots.mutate(draft)}
                  >
                    {saveHotspots.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    Save hotspots
                  </button>
                ) : null
              }
            >
              <HotspotEditor
                hotspots={draft}
                onChange={editHotspots}
                selectedId={selected}
                onSelect={setSelected}
                canPlace={canPlace && asset.status === 'ready'}
              />
            </Section>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--line2)] px-4 py-3">
            {courseId && asset.status === 'ready' && modules && modules.length > 1 ? (
              <select
                value={moduleId}
                onChange={(e) => setModuleId(e.target.value)}
                aria-label="Which modules"
                className="h-9 max-w-[220px] rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-2 text-sn-sm text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)]"
              >
                <option value="">All modules</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            ) : null}
            {courseId && asset.status === 'ready' ? (
              asset.attach_state === 'done' && asset.course_id === courseId ? (
                <>
                  <button type="button" className={BTN_SECONDARY} disabled={busy || dirty} onClick={() => attach.mutate()}>
                    Refresh in lessons
                  </button>
                  <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={() => detach.mutate()}>
                    Remove from lessons
                  </button>
                </>
              ) : (
                <button type="button" className={BTN_PRIMARY} disabled={busy || dirty} onClick={() => attach.mutate()}>
                  {attach.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                  Add to lessons
                </button>
              )
            ) : !courseId ? (
              <p className="text-sn-xs text-[color:var(--t3)]">
                Added to matching lessons after the course is generated.
              </p>
            ) : null}
            <button
              type="button"
              className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sn-sm text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)]/60 hover:text-[color:var(--t1)] disabled:opacity-50"
              disabled={busy || generating}
              onClick={() => {
                if (window.confirm(`Delete “${asset.title}” and its files? Lessons using it go back to text.`)) {
                  del.mutate();
                }
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Delete
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
