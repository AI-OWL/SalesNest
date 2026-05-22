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
        'group flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors duration-150',
        isActive
          ? 'bg-[color:var(--bt)] ring-1 ring-inset ring-[color:var(--bb)]'
          : 'hover:bg-[color:var(--s3)]',
      )}
    >
      {/* Step number badge */}
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums',
          isActive
            ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_4px_rgba(79,142,247,0.4)]'
            : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
        )}
      >
        {stepIndex}
      </span>

      {/* Label + kind + summary */}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[12px] font-semibold text-[color:var(--t1)]">{label}</span>
          <span className="shrink-0 rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[color:var(--t3)]">
            {kind}
          </span>
        </span>
        {summary && summary !== label ? (
          <span className="mt-0.5 block truncate text-[11px] text-[color:var(--t3)]">{summary}</span>
        ) : null}
      </span>

      {/* Delete control */}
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
          'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium opacity-0 transition-opacity group-hover:opacity-100',
          confirmDelete
            ? 'bg-[color:var(--r)]/15 text-[color:var(--r)] opacity-100'
            : 'text-[color:var(--t3)] hover:text-[color:var(--r)]',
        )}
      >
        {confirmDelete ? 'Delete?' : '×'}
      </span>
    </button>
  );
}
