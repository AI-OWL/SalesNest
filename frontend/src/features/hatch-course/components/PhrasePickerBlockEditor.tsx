'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

const inputClass = cn(
  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
);

interface PhrasePickerBlockEditorProps {
  content: Record<string, unknown>;
  onChange: (content: Record<string, unknown>) => void;
}

function getStr(c: Record<string, unknown>, k: string): string {
  const v = c[k];
  return typeof v === 'string' ? v : '';
}
function getArr(c: Record<string, unknown>, k: string): string[] {
  const v = c[k];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}
function getNumArr(c: Record<string, unknown>, k: string): number[] {
  const v = c[k];
  return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : [];
}

export function PhrasePickerBlockEditor({ content, onChange }: PhrasePickerBlockEditorProps) {
  const scenario = getStr(content, 'scenario');
  const instruction = getStr(content, 'instruction');
  const phrases = getArr(content, 'phrases');
  const correctIndices = getNumArr(content, 'correctIndices');
  const feedbackRight = getStr(content, 'feedbackRight');
  const feedbackWrong = getStr(content, 'feedbackWrong');

  const update = (updates: Record<string, unknown>) =>
    onChange({
      ...content,
      scenario,
      instruction,
      phrases,
      correctIndices,
      feedbackRight,
      feedbackWrong,
      ...updates,
    });

  const setPhrase = (i: number, v: string) => {
    const next = [...phrases];
    next[i] = v;
    update({ phrases: next });
  };
  const addPhrase = () => update({ phrases: [...phrases, ''] });
  const removePhrase = (i: number) => update({ phrases: phrases.filter((_, j) => j !== i) });

  const toggleCorrect = (i: number) => {
    const set = new Set(correctIndices);
    if (set.has(i)) set.delete(i);
    else set.add(i);
    update({ correctIndices: Array.from(set).sort((a, b) => a - b) });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Scenario</Label>
        <EditorExpandableTextarea
          value={scenario}
          onChange={(e) => update({ scenario: e.target.value })}
          placeholder="Prospect says: ..."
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
          placeholder="Which would you say? Select all that apply."
          className={inputClass}
        />
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between">
          <Label className="text-xs text-muted-foreground">Phrase options</Label>
          <button type="button" onClick={addPhrase} className="text-xs text-primary hover:underline">
            + Add phrase
          </button>
        </div>
        {phrases.map((p, i) => (
          <div key={i} className="flex gap-2 items-start">
            <label className="flex items-center gap-2 shrink-0 pt-2">
              <input
                type="checkbox"
                checked={correctIndices.includes(i)}
                onChange={() => toggleCorrect(i)}
                className="rounded border-border"
              />
              <span className="text-xs text-muted-foreground">Correct</span>
            </label>
            <input
              value={p}
              onChange={(e) => setPhrase(i, e.target.value)}
              placeholder={`Phrase ${i + 1}`}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => removePhrase(i)}
              className="shrink-0 px-2 py-2 text-muted-foreground hover:text-destructive"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Feedback when correct (optional)</Label>
        <input
          value={feedbackRight}
          onChange={(e) => update({ feedbackRight: e.target.value })}
          placeholder="Optional"
          className={inputClass}
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Feedback when wrong (optional)</Label>
        <input
          value={feedbackWrong}
          onChange={(e) => update({ feedbackWrong: e.target.value })}
          placeholder="Optional"
          className={inputClass}
        />
      </div>
    </div>
  );
}
