'use client';

import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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

const ACTION_BADGE_VARIANT: Record<string, 'success' | 'destructive' | 'default' | 'accent'> = {
  add: 'success',
  remove: 'destructive',
  edit: 'default',
  reorder: 'accent',
};

export function AiEditPanel({ courseId, course, onChangesApplied }: AiEditPanelProps) {
  const { editWithAi, editChanges, editingWithAi, editMessage, editResponseType, editOptions, editAllowMultiple } = useHatchCourseStore();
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
    <div className="space-y-5 p-6 rounded-xl bg-card border border-border">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">AI Course Editor</h2>
      </div>

      {/* Instruction textarea */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground">
          Describe your changes
        </label>
        <textarea
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Tell the AI what to change about the course structure..."
          rows={4}
          disabled={editingWithAi}
          className="flex w-full rounded-lg border-2 border-border bg-background px-4 py-3 text-base transition-all duration-200 placeholder:text-muted-foreground hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      {/* Example instruction chips */}
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Try an example:</p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_INSTRUCTIONS.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => handleChipClick(example)}
              disabled={editingWithAi}
              className="px-3 py-1.5 text-xs rounded-full border border-border bg-surface text-muted-foreground hover:border-primary hover:text-foreground transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      {/* Apply button */}
      <Button
        onClick={handleApply}
        disabled={editingWithAi || !instruction.trim()}
        className="w-full"
      >
        {editingWithAi ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            AI is thinking...
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4" />
            Apply Changes
          </>
        )}
      </Button>

      {/* Clarification message */}
      {editResponseType === 'clarification' && editMessage && (
        <div className="p-4 rounded-lg bg-primary/5 border border-primary/20 space-y-3">
          <p className="text-sm font-medium text-primary">AI needs clarification:</p>
          <p className="text-sm text-foreground">{editMessage}</p>
          {editOptions && editOptions.length > 0 && (
            <div className="flex flex-col gap-2 pt-1">
              {editOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleOptionClick(option)}
                  disabled={editingWithAi}
                  className="w-full text-left px-3 py-2 text-sm rounded-lg border border-border bg-card
                             text-foreground hover:border-primary/50 hover:bg-surface-alt transition-all
                             disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {option}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Changes result display */}
      {editChanges && editChanges.length > 0 && (
        <div className="space-y-3 pt-4 border-t border-border">
          <h3 className="text-sm font-semibold text-foreground">
            Changes Applied ({editChanges.length})
          </h3>
          <div className="space-y-2">
            {editChanges.map((change: AiEditChange, index: number) => (
              <div
                key={index}
                className="flex items-start gap-3 p-3 rounded-lg bg-surface border border-border"
              >
                <Badge
                  variant={ACTION_BADGE_VARIANT[change.action] ?? 'outline'}
                  size="sm"
                >
                  {change.action}
                </Badge>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">{change.target}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{change.details}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
