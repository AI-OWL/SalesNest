'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Box, Loader2, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createVisualAsset, listVisualAssets, visualAssetKeys } from '../api';
import type { VisualAsset, VisualAssetKind } from '../types';
import { VisualAssetCard } from './VisualAssetCard';

const KIND_OPTIONS: Array<{ id: VisualAssetKind; label: string; hint: string }> = [
  { id: 'product', label: 'Product or part', hint: '3D model with labeled hotspots' },
  { id: 'scene', label: 'Place or scene', hint: 'Walk-around Gaussian splat' },
];

const busy = (a: VisualAsset) => a.status === 'queued' || a.status === 'generating' || a.status === 'analyzing';

/**
 * Admin hub for visual learning assets. Course mode (courseId) lists the course's assets
 * and can attach them; wizard mode (no courseId) tracks new assets by id until the course
 * exists, then the wizard links them.
 */
export function VisualAssetsPanel({
  courseId,
  assetIds,
  onAssetIdsChange,
  sourceText,
  modules,
  className,
}: {
  courseId?: string | null;
  assetIds?: string[];
  onAssetIdsChange?: (ids: string[]) => void;
  /** Prefills grounding text for new assets (wizard notes / pasted material). */
  sourceText?: string;
  modules?: Array<{ id: string; title: string }>;
  className?: string;
}) {
  const qc = useQueryClient();
  const wizardMode = !courseId;
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<VisualAssetKind>('product');
  const [newId, setNewId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: visualAssetKeys.list(courseId ?? null),
    queryFn: () => listVisualAssets({ courseId: courseId ?? null }),
    enabled: !wizardMode || Boolean(assetIds?.length),
    refetchInterval: (q) => (q.state.data?.some(busy) ? 4000 : false),
  });
  const assets = (query.data ?? []).filter((a) => !wizardMode || assetIds?.includes(a.id));

  const create = useMutation({
    mutationFn: () =>
      createVisualAsset({
        title: title.trim(),
        kind,
        course_id: courseId ?? null,
        source_text: (sourceText ?? '').slice(0, 400_000),
      }),
    onSuccess: (a) => {
      setNewId(a.id);
      setAdding(false);
      setTitle('');
      setError(null);
      if (wizardMode) onAssetIdsChange?.([...(assetIds ?? []), a.id]);
      void qc.invalidateQueries({ queryKey: ['visual-assets', 'list'] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Could not create the asset'),
  });

  return (
    <section className={cn('flex flex-col gap-3', className)} aria-labelledby="visual-assets-heading">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="visual-assets-heading" className="flex items-center gap-2 text-sn-base font-semibold text-[color:var(--t1)]">
            <Box className="size-4 text-[color:var(--t3)]" aria-hidden />
            Product visuals
            {wizardMode ? <span className="text-sn-xs font-normal text-[color:var(--t3)]">Optional</span> : null}
          </h3>
          <p className="mt-0.5 max-w-[60ch] text-sn-sm text-[color:var(--t2)]">
            Add product photos or a model for rotatable 3D lessons with hotspots from your documents.
            Lessons that aren&apos;t about a physical product stay text.
          </p>
        </div>
        {!adding ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--blue)] hover:text-[color:var(--color-primary-text)]"
          >
            <Plus className="size-4" aria-hidden />
            Add
          </button>
        ) : null}
      </div>

      {adding ? (
        <form
          className="flex flex-col gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim().length >= 2) create.mutate();
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Asset type">
            {KIND_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={kind === o.id}
                onClick={() => setKind(o.id)}
                className={cn(
                  'rounded-lg border px-3 py-2 text-left transition-colors',
                  kind === o.id
                    ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s1)] hover:bg-[color:var(--s3)]/40',
                )}
              >
                <span className="block text-sn-sm font-medium text-[color:var(--t1)]">{o.label}</span>
                <span className="block text-sn-xs text-[color:var(--t3)]">{o.hint}</span>
              </button>
            ))}
          </div>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder={kind === 'scene' ? 'Place name, e.g. “Model home kitchen”' : 'Product name, e.g. “Aurora X5 heat pump”'}
            aria-label="Name"
            className="h-9 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)]"
          />
          {error ? <p className="text-sn-xs text-[color:var(--a)]">{error}</p> : null}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={create.isPending || title.trim().length < 2}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 text-sn-sm font-semibold text-[color:var(--color-primary-text)] disabled:opacity-50"
            >
              {create.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Create
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="inline-flex h-9 items-center rounded-lg px-3 text-sn-sm font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)]/60"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {query.isLoading && query.fetchStatus !== 'idle' ? (
        <div className="sn-skeleton-shimmer h-14 rounded-xl" aria-hidden />
      ) : query.isError ? (
        <p className="text-sn-sm text-[color:var(--a)]">Couldn&apos;t load visual assets.</p>
      ) : null}

      {assets.map((a) => (
        <VisualAssetCard
          key={a.id}
          asset={a}
          courseId={courseId}
          modules={modules}
          defaultOpen={a.id === newId}
          onRemoved={(id) => wizardMode && onAssetIdsChange?.((assetIds ?? []).filter((x) => x !== id))}
        />
      ))}
    </section>
  );
}
