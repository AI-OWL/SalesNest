'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

const inputClass = cn(
  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
);

interface QuickAnswerBlockEditorProps {
  content: Record<string, unknown>;
  onChange: (content: Record<string, unknown>) => void;
}

function getStr(c: Record<string, unknown>, k: string): string {
  const v = c[k];
  return typeof v === 'string' ? v : '';
}
function getNum(c: Record<string, unknown>, k: string): number | undefined {
  const v = c[k];
  return typeof v === 'number' ? v : undefined;
}

export function QuickAnswerBlockEditor({ content, onChange }: QuickAnswerBlockEditorProps) {
  const scenario = getStr(content, 'scenario');
  const instruction = getStr(content, 'instruction');
  const exampleGood = getStr(content, 'exampleGood');
  const placeholder = getStr(content, 'placeholder');
  const timeLimitSeconds = getNum(content, 'timeLimitSeconds');

  const update = (updates: Record<string, unknown>) =>
    onChange({ ...content, scenario, instruction, exampleGood, placeholder, timeLimitSeconds, ...updates });

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Scenario</Label>
        <EditorExpandableTextarea
          value={scenario}
          onChange={(e) => update({ scenario: e.target.value })}
          placeholder="Prospect quote or situation"
          rows={2}
          className={inputClass}
          modalTitle="Scenario"
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Instruction (optional)</Label>
        <input
          value={instruction}
          onChange={(e) => update({ instruction: e.target.value })}
          placeholder="What should the learner do?"
          className={inputClass}
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Example good answer (optional)</Label>
        <EditorExpandableTextarea
          value={exampleGood}
          onChange={(e) => update({ exampleGood: e.target.value })}
          placeholder="Strong response example"
          rows={2}
          className={inputClass}
          modalTitle="Example good answer"
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Placeholder (optional)</Label>
        <input
          value={placeholder}
          onChange={(e) => update({ placeholder: e.target.value })}
          placeholder="Input placeholder"
          className={inputClass}
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Time limit (seconds, optional)</Label>
        <input
          type="number"
          min={0}
          value={timeLimitSeconds ?? ''}
          onChange={(e) =>
            update({
              timeLimitSeconds: e.target.value ? parseInt(e.target.value, 10) : undefined,
            })
          }
          placeholder="e.g. 30"
          className={inputClass}
        />
      </div>
    </div>
  );
}
