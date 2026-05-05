'use client';

import { useMemo, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ASSIGN_REP_ROWS } from '@/features/module-library/model';

const OVERLAY_BLUR = 'blur(48px) saturate(0.45)';

export function ModuleLibraryAssignModal({
  open,
  moduleTitle,
  onClose,
  onAssign,
}: {
  open: boolean;
  moduleTitle: string;
  onClose: () => void;
  onAssign: (repIds: string[]) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return ASSIGN_REP_ROWS;
    return ASSIGN_REP_ROWS.filter((r) => r.name.toLowerCase().includes(n) || r.subtitle.toLowerCase().includes(n));
  }, [q]);

  if (!open || !mounted) return null;

  const nSel = selected.size;
  const assignLabel = nSel === 0 ? 'Select reps to assign' : `Assign to ${nSel} rep${nSel === 1 ? '' : 's'}`;

  return createPortal(
    <div
      className="fixed inset-0 isolate z-[500] flex items-center justify-center bg-black/72 px-4"
      style={{
        WebkitBackdropFilter: OVERLAY_BLUR,
        backdropFilter: OVERLAY_BLUR,
      }}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border text-left text-foreground shadow-2xl"
        style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
        role="dialog"
        aria-modal
        aria-labelledby="ml-assign-title"
      >
        <div className="flex items-center justify-between border-b border-[color:var(--sn-border)] px-[18px] py-4">
          <h2 id="ml-assign-title" className="text-sm font-semibold tracking-tight">
            Assign &ldquo;{moduleTitle.length > 28 ? `${moduleTitle.slice(0, 28)}…` : moduleTitle}&rdquo;
          </h2>
          <button
            type="button"
            className="flex h-[22px] w-[22px] items-center justify-center rounded-md border border-[color:var(--sn-border-md)] text-muted-foreground transition-colors hover:bg-[color:var(--sn-bg-hover)] hover:text-foreground"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-[11px] w-[11px]" />
          </button>
        </div>
        <div className="px-[18px] py-[14px]">
          <p className="mb-[14px] text-[11px] leading-normal text-muted-foreground">
            Select reps to assign this module to. They will receive a notification.
          </p>
          <div className="mb-3 flex h-[34px] items-center gap-[7px] rounded-lg border border-[color:var(--sn-border-md)] bg-[color:var(--sn-bg-elevated)] px-3">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search reps…"
              className="min-w-0 flex-1 border-0 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground focus:ring-0"
            />
          </div>
          <ul className="max-h-[min(50vh,360px)] space-y-0.5 overflow-y-auto pr-1">
            {rows.map((r) => {
              const on = selected.has(r.id);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-[10px] rounded-lg px-[10px] py-2 text-left transition-colors',
                      on
                        ? 'bg-[color:var(--pri-08)] ring-1 ring-[color:var(--pri-bdr)]'
                        : 'hover:bg-[color:var(--sn-bg-hover)]',
                    )}
                    onClick={() => {
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (next.has(r.id)) next.delete(r.id);
                        else next.add(r.id);
                        return next;
                      });
                    }}
                  >
                    <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-[color:var(--sn-bg-elevated)] text-[10px] font-bold text-[color:var(--pri)]">
                      {r.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium">{r.name}</span>
                      <span className="block text-[10px] text-muted-foreground">{r.subtitle}</span>
                    </span>
                    <span
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded border-[1.5px]',
                        on
                          ? 'border-[color:var(--pri)] bg-[color:var(--pri)] text-white'
                          : 'border-[color:var(--sn-border-md)] bg-transparent',
                      )}
                    >
                      {on ? (
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden>
                          <path
                            d="M2 5l2 2 4-4"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="flex gap-2 border-t border-[color:var(--sn-border)] px-[18px] py-3">
          <button
            type="button"
            className="flex-1 rounded-lg border border-[color:var(--sn-border-md)] py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-[color:var(--sn-bg-hover)] hover:text-foreground"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={nSel === 0}
            className="flex-1 rounded-lg bg-[color:var(--pri)] py-2 text-xs font-semibold text-white transition-colors hover:bg-[color:var(--pri-dark)] disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => {
              onAssign([...selected]);
              onClose();
              setSelected(new Set());
            }}
          >
            {assignLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
