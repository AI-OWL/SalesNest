'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

const inputClass = cn(
  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
);

interface ReadBlockEditorProps {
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

export function ReadBlockEditor({ content, onChange }: ReadBlockEditorProps) {
  const body = getStr(content, 'body');
  const concepts = getArr(content, 'concepts');
  const keyTakeaway = getStr(content, 'keyTakeaway');
  const examples = getArr(content, 'examples');

  const update = (updates: Record<string, unknown>) =>
    onChange({ ...content, body, concepts, keyTakeaway, examples, ...updates });

  const setConcept = (i: number, v: string) => {
    const next = [...concepts];
    next[i] = v;
    update({ concepts: next });
  };
  const addConcept = () => update({ concepts: [...concepts, ''] });
  const removeConcept = (i: number) => update({ concepts: concepts.filter((_, j) => j !== i) });

  const setExample = (i: number, v: string) => {
    const next = [...examples];
    next[i] = v;
    update({ examples: next });
  };
  const addExample = () => update({ examples: [...examples, ''] });
  const removeExample = (i: number) => update({ examples: examples.filter((_, j) => j !== i) });

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Body</Label>
        <EditorExpandableTextarea
          value={body}
          onChange={(e) => update({ body: e.target.value })}
          placeholder="Main reading content"
          rows={5}
          className={inputClass}
          modalTitle="Body"
        />
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between">
          <Label className="text-xs text-muted-foreground">Concepts (bullets)</Label>
          <button type="button" onClick={addConcept} className="text-xs text-primary hover:underline">
            + Add
          </button>
        </div>
        {concepts.map((c, i) => (
          <div key={i} className="flex gap-2">
            <input
              value={c}
              onChange={(e) => setConcept(i, e.target.value)}
              placeholder={`Concept ${i + 1}`}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => removeConcept(i)}
              className="shrink-0 px-2 text-muted-foreground hover:text-destructive"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Key takeaway (optional)</Label>
        <input
          value={keyTakeaway}
          onChange={(e) => update({ keyTakeaway: e.target.value })}
          placeholder="One sentence takeaway"
          className={inputClass}
        />
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between">
          <Label className="text-xs text-muted-foreground">Examples (optional)</Label>
          <button type="button" onClick={addExample} className="text-xs text-primary hover:underline">
            + Add
          </button>
        </div>
        {examples.map((ex, i) => (
          <div key={i} className="flex gap-2">
            <input
              value={ex}
              onChange={(e) => setExample(i, e.target.value)}
              placeholder={`Example ${i + 1}`}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => removeExample(i)}
              className="shrink-0 px-2 text-muted-foreground hover:text-destructive"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
