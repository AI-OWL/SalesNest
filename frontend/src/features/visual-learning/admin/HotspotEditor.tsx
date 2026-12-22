'use client';

import { AlertTriangle, CheckCircle2, MapPin, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { VisualHotspot } from '../types';

export const MAX_HOTSPOTS = 10;

const FIELD =
  'w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1.5 text-sn-sm text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:var(--blue)]/20';

function newId() {
  return `h-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Edit hotspot copy before publish. Learners only see hotspots that are grounded in the
 * uploaded documents or explicitly approved here.
 */
export function HotspotEditor({
  hotspots,
  onChange,
  selectedId,
  onSelect,
  canPlace,
}: {
  hotspots: VisualHotspot[];
  onChange: (next: VisualHotspot[]) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  canPlace: boolean;
}) {
  const patch = (id: string, p: Partial<VisualHotspot>) =>
    onChange(hotspots.map((h) => (h.id === id ? { ...h, ...p } : h)));

  return (
    <div className="flex flex-col gap-2">
      {hotspots.length === 0 ? (
        <p className="text-sn-sm text-[color:var(--t2)]">
          No hotspots yet. Run the analysis to get suggestions from your documents, or add one.
        </p>
      ) : null}
      {hotspots.map((h, i) => {
        const publishable = h.grounded || h.approved;
        return (
          <div
            key={h.id}
            className={cn(
              'rounded-lg border px-3 py-2.5 transition-colors',
              selectedId === h.id
                ? 'border-[color:var(--blue)]/60 bg-[color:color-mix(in_oklab,var(--blue)_5%,var(--s1))]'
                : 'border-[color:var(--line2)]',
            )}
            onFocusCapture={() => onSelect(h.id)}
          >
            <div className="flex items-center gap-2">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-semibold tabular-nums text-[color:var(--t1)]">
                {i + 1}
              </span>
              <input
                value={h.label}
                onChange={(e) => patch(h.id, { label: e.target.value })}
                maxLength={80}
                placeholder="Part name"
                aria-label={`Hotspot ${i + 1} label`}
                className={cn(FIELD, 'font-medium')}
              />
              <button
                type="button"
                onClick={() => onChange(hotspots.filter((x) => x.id !== h.id))}
                aria-label={`Remove hotspot ${i + 1}`}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
            <textarea
              value={h.body}
              onChange={(e) => patch(h.id, { body: e.target.value })}
              maxLength={600}
              rows={2}
              placeholder="What a rep should say about this part"
              aria-label={`Hotspot ${i + 1} explanation`}
              className={cn(FIELD, 'mt-2 resize-y leading-relaxed')}
            />
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sn-xs">
              {h.grounded ? (
                <span className="inline-flex items-center gap-1 text-[color:var(--g)]">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Found in your documents
                </span>
              ) : (
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[color:var(--a)]">
                  <input
                    type="checkbox"
                    checked={Boolean(h.approved)}
                    onChange={(e) => patch(h.id, { approved: e.target.checked })}
                    className="size-3.5 accent-[color:var(--blue)]"
                  />
                  <AlertTriangle className="size-3.5" aria-hidden />
                  Not found in your documents. Check to publish anyway.
                </label>
              )}
              {canPlace ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1',
                    h.position ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]',
                  )}
                >
                  <MapPin className="size-3.5" aria-hidden />
                  {h.position ? 'Placed on model' : 'Select it in the preview to place it'}
                </span>
              ) : null}
              {!publishable ? (
                <span className="text-[color:var(--t3)]">Hidden from learners</span>
              ) : null}
            </div>
            {h.source ? (
              <p className="mt-1.5 line-clamp-2 text-sn-xs text-[color:var(--t3)]">Source: “{h.source}”</p>
            ) : null}
          </div>
        );
      })}
      {hotspots.length < MAX_HOTSPOTS ? (
        <button
          type="button"
          onClick={() => {
            const id = newId();
            onChange([...hotspots, { id, label: '', body: '', source: '', approved: false, position: null }]);
            onSelect(id);
          }}
          className="inline-flex items-center gap-1.5 self-start rounded-lg px-2 py-1.5 text-sn-sm font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s3)]/60"
        >
          <Plus className="size-4" aria-hidden />
          Add hotspot
        </button>
      ) : null}
    </div>
  );
}
