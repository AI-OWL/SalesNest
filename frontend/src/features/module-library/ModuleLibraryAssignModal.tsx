'use client';

import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ASSIGN_REP_ROWS } from '@/features/module-library/model';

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

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return ASSIGN_REP_ROWS;
    return ASSIGN_REP_ROWS.filter((r) => r.name.toLowerCase().includes(n) || r.subtitle.toLowerCase().includes(n));
  }, [q]);

  if (!open) return null;

  const nSel = selected.size;
  const assignLabel = nSel === 0 ? 'Select reps to assign' : `Assign to ${nSel} rep${nSel === 1 ? '' : 's'}`;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center px-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[380px] overflow-hidden rounded-[12px] border text-left shadow-xl"
        style={{ background: 'var(--ml-s1)', borderColor: 'var(--ml-line2)' }}
        role="dialog"
        aria-modal
        aria-labelledby="ml-assign-title"
      >
        <div
          className="flex items-center justify-between border-b px-[18px] py-4"
          style={{ borderColor: 'var(--ml-line)' }}
        >
          <h2 id="ml-assign-title" className="text-[14px] font-semibold tracking-[-0.02em]" style={{ color: 'var(--ml-t1)' }}>
            Assign &ldquo;{moduleTitle.length > 28 ? `${moduleTitle.slice(0, 28)}…` : moduleTitle}&rdquo;
          </h2>
          <button
            type="button"
            className="flex h-[22px] w-[22px] items-center justify-center rounded-[5px] border transition-colors"
            style={{ borderColor: 'var(--ml-line)', color: 'var(--ml-t2)' }}
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-[11px] w-[11px]" />
          </button>
        </div>
        <div className="px-[18px] py-[14px]">
          <p className="mb-[14px] text-[11px] leading-normal" style={{ color: 'var(--ml-t3)' }}>
            Select reps to assign this module to. They will receive a notification.
          </p>
          <div
            className="mb-3 flex h-[34px] items-center gap-[7px] rounded-[8px] border px-3"
            style={{ background: 'var(--ml-s2)', borderColor: 'var(--ml-line)' }}
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search reps…"
              className="min-w-0 flex-1 border-0 bg-transparent text-[12px] outline-none focus:ring-0"
              style={{ color: 'var(--ml-t1)' }}
            />
          </div>
          <ul className="max-h-[220px] space-y-0.5 overflow-y-auto pr-1">
            {rows.map((r) => {
              const on = selected.has(r.id);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full items-center gap-[10px] rounded-[7px] px-[10px] py-2 text-left transition-colors',
                    )}
                    style={{
                      background: on ? 'var(--ml-bt)' : 'transparent',
                    }}
                    onMouseEnter={(e) => {
                      if (!on) e.currentTarget.style.background = 'var(--ml-s2)';
                    }}
                    onMouseLeave={(e) => {
                      if (!on) e.currentTarget.style.background = 'transparent';
                    }}
                    onClick={() => {
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (next.has(r.id)) next.delete(r.id);
                        else next.add(r.id);
                        return next;
                      });
                    }}
                  >
                    <span
                      className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                      style={{ background: 'var(--ml-s3)', color: 'var(--ml-blue)' }}
                    >
                      {r.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-medium" style={{ color: 'var(--ml-t1)' }}>
                        {r.name}
                      </span>
                      <span className="block text-[10px]" style={{ color: 'var(--ml-t3)' }}>
                        {r.subtitle}
                      </span>
                    </span>
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                      style={{
                        borderWidth: '1.5px',
                        borderColor: on ? 'var(--ml-blue)' : 'var(--ml-line2)',
                        background: on ? 'var(--ml-blue)' : 'transparent',
                      }}
                    >
                      {on ? (
                        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden>
                          <path d="M2 5l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div
          className="flex gap-2 border-t px-[18px] py-3"
          style={{ borderColor: 'var(--ml-line)' }}
        >
          <button
            type="button"
            className="flex-1 rounded-[7px] border py-2 text-[12px] font-medium transition-colors"
            style={{ borderColor: 'var(--ml-line2)', color: 'var(--ml-t2)' }}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={nSel === 0}
            className="flex-1 rounded-[7px] py-2 text-[12px] font-semibold text-white transition-colors disabled:cursor-not-allowed"
            style={{
              background: 'var(--ml-blue)',
              opacity: nSel === 0 ? 0.4 : 1,
            }}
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
    </div>
  );
}
