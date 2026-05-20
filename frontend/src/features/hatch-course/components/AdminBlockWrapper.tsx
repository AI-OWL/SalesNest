'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { blockKind, blockLabel, stepSummary } from './moduleStepLabels';

interface AdminBlockWrapperProps {
  stepIndex: number;
  blockType: string;
  content: unknown;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

export function AdminBlockWrapper({
  stepIndex,
  blockType,
  content,
  isActive,
  onSelect,
  onDelete,
}: AdminBlockWrapperProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const summary = stepSummary(content, blockType);
  const label = blockLabel(blockType);
  const kind = blockKind(blockType);

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDelete) {
      onDelete();
      setConfirmDelete(false);
    } else {
      setConfirmDelete(true);
    }
  };

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
        isActive
          ? 'bg-[color:var(--bt)] ring-1 ring-[color:var(--bb)]'
          : 'hover:bg-[color:var(--s2)]',
      )}
    >
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-md text-[11px] font-bold tabular-nums',
          isActive
            ? 'bg-[color:var(--blue)] text-white'
            : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
        )}
      >
        {stepIndex}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[13px] font-semibold text-[color:var(--t1)]">{label}</span>
          <span className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[color:var(--t3)] bg-[color:var(--s3)]">
            {kind}
          </span>
        </span>
        {summary && summary !== label ? (
          <span className="mt-0.5 block truncate text-[12px] text-[color:var(--t3)]">{summary}</span>
        ) : null}
      </span>
      <span
        role="button"
        tabIndex={0}
        onClick={handleDelete}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleDelete(e as unknown as React.MouseEvent);
          }
        }}
        className={cn(
          'shrink-0 rounded px-2 py-1 text-[11px] font-medium',
          confirmDelete
            ? 'bg-[color:var(--r)]/15 text-[color:var(--r)]'
            : 'text-[color:var(--t3)] hover:text-[color:var(--r)]',
        )}
      >
        {confirmDelete ? 'Delete?' : '×'}
      </span>
    </button>
  );
}
