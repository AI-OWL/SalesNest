'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { renderInlineMarkup, renderStyledBlock } from '../renderInlineMarkup';
import type { InteractionBaseProps } from './types';

const fontApp = 'var(--font-app)';

export interface ColumnToggleProps extends InteractionBaseProps {
  columns: Record<string, unknown>[];
}

function columnTitle(col: Record<string, unknown>, index: number): string {
  const role = typeof col.role === 'string' ? col.role.trim() : '';
  const heading = typeof col.heading === 'string' ? col.heading.trim() : '';
  const title = typeof col.title === 'string' ? col.title.trim() : '';
  return role || heading || title || `Column ${index + 1}`;
}

function columnBody(col: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const key of [
    'responsibilities',
    'customer_experience',
    'body',
    'content',
    'text',
  ] as const) {
    const v = col[key];
    if (typeof v === 'string' && v.trim()) parts.push(v.trim());
  }
  for (const listKey of ['introduceItems', 'explainItems', 'focusItems'] as const) {
    const list = col[listKey];
    if (Array.isArray(list)) {
      const lines = list
        .map((x) => (typeof x === 'string' ? x.trim() : ''))
        .filter(Boolean);
      if (lines.length) parts.push(lines.map((l) => `• ${l}`).join('\n'));
    }
  }
  return parts.join('\n\n') || '—';
}

/** Lightest-touch format: tab/toggle between columns — no game mechanic. */
export function ColumnToggle({
  columns,
  onComplete,
  onArtifact,
  variant = 'learner',
}: ColumnToggleProps) {
  const cols = useMemo(
    () => (columns.length ? columns : [{ heading: 'Empty', body: 'No columns.' }]),
    [columns],
  );
  const [active, setActive] = useState(0);
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]));
  const doneRef = useRef(false);

  const titles = useMemo(
    () => cols.map((c, i) => columnTitle(c, i)),
    [cols],
  );

  useEffect(() => {
    if (variant === 'admin' && !doneRef.current) {
      doneRef.current = true;
      onComplete();
    }
  }, [variant, onComplete]);

  useEffect(() => {
    if (variant === 'admin' || doneRef.current) return;
    if (visited.size < cols.length) return;
    doneRef.current = true;
    onArtifact?.({
      sourceFormat: 'column_toggle',
      content: titles.join(' · '),
      label: 'Columns reviewed',
    });
    onComplete();
  }, [visited, cols.length, titles, onArtifact, onComplete, variant]);

  function select(i: number) {
    setActive(i);
    setVisited((prev) => {
      if (prev.has(i)) return prev;
      const next = new Set(prev);
      next.add(i);
      return next;
    });
  }

  const body = columnBody(cols[active] ?? {});

  return (
    <div className="space-y-4" style={{ fontFamily: fontApp }}>
      <div className="flex flex-wrap gap-2">
        {titles.map((title, i) => (
          <button
            key={`${title}-${i}`}
            type="button"
            onClick={() => select(i)}
            className={cn(
              'rounded-md border px-3 py-1.5 text-sm',
              i === active
                ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] text-[color:var(--t1)]'
                : 'border-[color:var(--line2)] text-[color:var(--t2)]',
            )}
          >
            {title}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
        <h3 className="mb-2 text-lg font-bold text-[color:var(--t1)]">
          {renderInlineMarkup(titles[active] ?? '')}
        </h3>
        {renderStyledBlock(body, {
          className: 'text-sn-base leading-relaxed',
          style: { fontFamily: fontApp },
        })}
      </div>

      <p className="text-xs text-[color:var(--t2)]">
        {visited.size}/{cols.length} columns viewed
      </p>
    </div>
  );
}
