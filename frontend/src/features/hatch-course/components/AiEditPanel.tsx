'use client';

import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import type { Course, AiEditChange } from '@/store/hatchCourseStore';

interface AiEditPanelProps {
  courseId: string;
  course: Course;
  onChangesApplied: () => void;
}

const EXAMPLE_INSTRUCTIONS = [
  'Add a module about competitive positioning',
  'Make module 3 optional',
  'Move objection handling to position 2',
  'Add milestone calls to all core modules',
];

function changeBadgeProps(action: string): { variant: 'destructive' | 'outline'; className?: string } {
  if (action === 'remove') return { variant: 'destructive' };
  if (action === 'add') {
    return {
      variant: 'outline',
      className:
        'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)] hover:bg-[color:var(--bt)]',
    };
  }
  return {
    variant: 'outline',
    className: 'border-[color:var(--line)] bg-[color:var(--s2)]/45 text-[color:var(--t1)] hover:bg-[color:var(--s2)]',
  };
}

export function AiEditPanel({ courseId, course, onChangesApplied }: AiEditPanelProps) {
  const { editWithAi, editChanges, editingWithAi, editMessage, editResponseType, editOptions } = useHatchCourseStore();
  const [instruction, setInstruction] = useState('');

  const handleApply = async () => {
    if (!instruction.trim()) return;
    const success = await editWithAi(courseId, instruction.trim());
    if (success) {
      const { editResponseType: responseType } = useHatchCourseStore.getState();
      onChangesApplied();
      if (responseType !== 'clarification') {
        setInstruction('');
      }
    }
  };

  const handleChipClick = (text: string) => {
    setInstruction(text);
  };

  const handleOptionClick = async (option: string) => {
    setInstruction(option);
    const success = await editWithAi(courseId, option);
    if (success) {
      const { editResponseType: responseType } = useHatchCourseStore.getState();
      onChangesApplied();
      if (responseType !== 'clarification') {
        setInstruction('');
      }
    }
  };

  return (
    <div className="space-y-5 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s3)] p-6 shadow-sm text-[color:var(--t1)]">
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--bt)] ring-1 ring-[color:var(--bb)]">
          <Sparkles className="h-4 w-4 text-[color:var(--blue)]" />
        </div>
        <h2 className="text-lg font-semibold text-[color:var(--t1)]">AI Course Editor</h2>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium text-[color:var(--t1)]">Describe your changes</label>
        <textarea
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Tell the AI what to change about the course structure..."
          rows={4}
          disabled={editingWithAi}
          className="sn-scrollbar-none flex min-h-[120px] w-full resize-y rounded-2xl border border-[color:var(--line)] bg-[color:var(--bg)] px-4 py-3 text-base text-[color:var(--t1)] transition-colors placeholder:text-[color:var(--t3)] hover:border-[color:var(--bb)] focus:border-[color:var(--bb)] focus:outline-none focus:ring-2 focus:ring-[color:var(--blue)]/20 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">Try an example</p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_INSTRUCTIONS.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => handleChipClick(example)}
              disabled={editingWithAi}
              className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 px-3 py-2 text-left text-xs text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      <Button
        type="button"
        onClick={handleApply}
        disabled={editingWithAi || !instruction.trim()}
        className={cn(
          'h-11 w-full rounded-2xl border-0 bg-[color:var(--blue)] text-[15px] font-semibold text-white shadow-sm',
          'hover:bg-[color:var(--blue-h)] hover:shadow-md',
          'disabled:opacity-45 disabled:shadow-none'
        )}
      >
        {editingWithAi ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
            AI is thinking...
          </>
        ) : (
          <>
            <Sparkles className="mr-2 h-4 w-4 shrink-0" />
            Apply Changes
          </>
        )}
      </Button>

      {editResponseType === 'clarification' && editMessage && (
        <div className="space-y-3 rounded-2xl border border-[color:var(--line)] bg-[color:var(--bt)]/40 p-4">
          <p className="text-sm font-semibold text-[color:var(--blue)]">AI needs clarification:</p>
          <p className="text-sm leading-relaxed text-[color:var(--t1)]">{editMessage}</p>
          {editOptions && editOptions.length > 0 && (
            <div className="flex flex-col gap-2 pt-1">
              {editOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleOptionClick(option)}
                  disabled={editingWithAi}
                  className="w-full rounded-2xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2.5 text-left text-sm text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)]/80 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {option}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {editChanges && editChanges.length > 0 && (
        <div className="space-y-3 border-t border-[color:var(--line)] pt-4">
          <h3 className="text-sm font-semibold text-[color:var(--t1)]">
            Changes Applied ({editChanges.length})
          </h3>
          <div className="space-y-2">
            {editChanges.map((change: AiEditChange, index: number) => {
              const bp = changeBadgeProps(change.action);
              return (
                <div
                  key={index}
                  className="flex items-start gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/35 p-3"
                >
                  <Badge variant={bp.variant} size="sm" className={bp.className}>
                    {change.action}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[color:var(--t1)]">{change.target}</p>
                    <p className="mt-0.5 text-xs text-[color:var(--t2)]">{change.details}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
