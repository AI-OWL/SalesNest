'use client';

import { useState } from 'react';
import { Loader2, CheckCircle2, Plus, RefreshCw, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import type { Course, AiEditChange } from '@/store/hatchCourseStore';

interface AiEditPanelProps {
  courseId: string;
  course: Course;
  onChangesApplied: () => void;
  className?: string;
}

const EXAMPLE_INSTRUCTIONS = [
  'Add a module about competitive positioning',
  'Make module 3 optional',
  'Move objection handling to position 2',
  'Add milestone calls to all core modules',
];

function changeStyle(action: string): { icon: React.ReactNode; pill: string } {
  if (action === 'remove') {
    return {
      icon: <Minus className="size-3" aria-hidden="true" />,
      pill: 'bg-[color:var(--rt)] text-[color:var(--r)]',
    };
  }
  if (action === 'add') {
    return {
      icon: <Plus className="size-3" aria-hidden="true" />,
      pill: 'bg-[color:var(--gt)] text-[color:var(--g)]',
    };
  }
  return {
    icon: <RefreshCw className="size-3" aria-hidden="true" />,
    pill: 'bg-[color:var(--bt)] text-[color:var(--blue)]',
  };
}

export function AiEditPanel({ courseId, onChangesApplied, className }: AiEditPanelProps) {
  const { editWithAi, editChanges, editingWithAi, editMessage, editResponseType, editOptions } =
    useHatchCourseStore();
  const [instruction, setInstruction] = useState('');

  const handleApply = async () => {
    if (!instruction.trim()) return;
    const success = await editWithAi(courseId, instruction.trim());
    if (success) {
      const { editResponseType: responseType } = useHatchCourseStore.getState();
      onChangesApplied();
      if (responseType !== 'clarification') setInstruction('');
    }
  };

  const handleOptionClick = async (option: string) => {
    setInstruction(option);
    const success = await editWithAi(courseId, option);
    if (success) {
      const { editResponseType: responseType } = useHatchCourseStore.getState();
      onChangesApplied();
      if (responseType !== 'clarification') setInstruction('');
    }
  };

  return (
    <div
      className={cn(
        'flex h-full min-h-0 flex-col gap-4 overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-6 shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
        className,
      )}
    >

      {/* Panel header */}
      <div className="flex shrink-0 items-center gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Hatch Assist</p>
          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Course Editor</h2>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
      {/* Instruction textarea */}
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <label htmlFor="ai-instruction" className="shrink-0 text-[13px] font-medium text-[color:var(--t1)]">
          Describe your changes
        </label>
        <textarea
          id="ai-instruction"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void handleApply();
          }}
          placeholder="Tell Hatch what to change about the course structure…"
          disabled={editingWithAi}
          className="sn-scrollbar-none min-h-[120px] flex-1 resize-none rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3 text-[14px] text-[color:var(--t1)] transition-colors duration-150 placeholder:text-[color:var(--t3)] hover:border-[color:rgba(255,255,255,0.12)] focus:border-[color:var(--blue)] focus:outline-none focus:ring-2 focus:ring-[color:var(--bt)] disabled:cursor-not-allowed disabled:opacity-50"
        />
        <p className="shrink-0 text-right text-[11px] text-[color:var(--t3)]">⌘ + Enter to apply</p>
      </div>

      {/* Example chips */}
      <div className="shrink-0 space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Try an example</p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_INSTRUCTIONS.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setInstruction(example)}
              disabled={editingWithAi}
              className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-left text-[12px] text-[color:var(--t2)] transition-colors duration-150 hover:border-[color:var(--bb)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      {/* Clarification request */}
      {editResponseType === 'clarification' && editMessage && (
        <div className="shrink-0 rounded-[10px] border border-[color:var(--bb)] bg-[color:var(--bt)] p-4">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--blue)]">
            Needs clarification
          </p>
          <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">{editMessage}</p>
          {editOptions && editOptions.length > 0 && (
            <div className="mt-3 flex flex-col gap-2">
              {editOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => void handleOptionClick(option)}
                  disabled={editingWithAi}
                  className="w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-2.5 text-left text-[13px] text-[color:var(--t1)] transition-colors duration-150 hover:border-[color:var(--bb)] hover:bg-[color:var(--s4)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {option}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Applied changes log */}
      {editChanges && editChanges.length > 0 && (
        <div className="min-h-0 shrink-0 space-y-3 overflow-y-auto border-t border-[color:var(--line)] pt-4 sn-v3-scrollbar">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-3.5 text-[color:var(--g)]" aria-hidden="true" />
            <h3 className="text-[12px] font-semibold text-[color:var(--t1)]">
              {editChanges.length} {editChanges.length === 1 ? 'change' : 'changes'} applied
            </h3>
          </div>
          <div className="space-y-2">
            {editChanges.map((change: AiEditChange, index: number) => {
              const { icon, pill } = changeStyle(change.action);
              return (
                <div
                  key={index}
                  className="flex items-start gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-3"
                >
                  <span className={cn('mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide', pill)}>
                    {icon}
                    {change.action}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium tracking-[-0.01em] text-[color:var(--t1)]">{change.target}</p>
                    {change.details && (
                      <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">{change.details}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>

      {/* CTA */}
      <button
        type="button"
        onClick={() => void handleApply()}
        disabled={editingWithAi || !instruction.trim()}
        className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-[10px] bg-[color:var(--blue)] text-[14px] font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.18)_inset,0_8px_20px_-8px_rgba(79,142,247,0.45)] transition-all duration-150 hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
      >
        {editingWithAi ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Hatch is thinking…
          </>
        ) : (
          <>Apply Changes</>
        )}
      </button>
    </div>
  );
}
