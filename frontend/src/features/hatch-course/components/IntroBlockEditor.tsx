'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

const inputClass = cn(
  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
);

interface IntroBlockEditorProps {
  content: Record<string, unknown>;
  onChange: (content: { body: string; whatYoullDo?: string[] }) => void;
}

function getStr(c: Record<string, unknown>, k: string): string {
  const v = c[k];
  return typeof v === 'string' ? v : '';
}
function getArr(c: Record<string, unknown>, k: string): string[] {
  const v = c[k];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export function IntroBlockEditor({ content, onChange }: IntroBlockEditorProps) {
  const body = getStr(content, 'body');
  const whatYoullDo = getArr(content, 'whatYoullDo');

  const setBody = (v: string) =>
    onChange({ body: v, whatYoullDo: whatYoullDo.length ? whatYoullDo : undefined });
  const setItem = (i: number, v: string) => {
    const next = [...whatYoullDo];
    next[i] = v;
    onChange({ body, whatYoullDo: next });
  };
  const addItem = () => onChange({ body, whatYoullDo: [...whatYoullDo, ''] });
  const removeItem = (i: number) =>
    onChange({ body, whatYoullDo: whatYoullDo.filter((_, j) => j !== i) });

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Body</Label>
        <EditorExpandableTextarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Welcome copy (1-3 paragraphs)"
          rows={4}
          className={inputClass}
          modalTitle="Body"
        />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">What you&apos;ll do (bullets)</Label>
          <button type="button" onClick={addItem} className="text-xs text-primary hover:underline">
            + Add
          </button>
        </div>
        {whatYoullDo.map((item, i) => (
          <div key={i} className="flex gap-2">
            <input
              value={item}
              onChange={(e) => setItem(i, e.target.value)}
              placeholder={`Bullet ${i + 1}`}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => removeItem(i)}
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
