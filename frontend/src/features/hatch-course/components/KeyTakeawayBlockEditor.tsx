'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

const inputClass = cn(
  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
);

interface KeyTakeawayBlockEditorProps {
  content: Record<string, unknown>;
  onChange: (content: { headline: string; body: string; points?: string[] }) => void;
}

function getStr(c: Record<string, unknown>, k: string): string {
  const v = c[k];
  return typeof v === 'string' ? v : '';
}
function getArr(c: Record<string, unknown>, k: string): string[] {
  const v = c[k];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export function KeyTakeawayBlockEditor({ content, onChange }: KeyTakeawayBlockEditorProps) {
  const headline = getStr(content, 'headline');
  const body = getStr(content, 'body');
  const points = getArr(content, 'points');

  const setHeadline = (v: string) => onChange({ headline: v, body, points: points.length ? points : undefined });
  const setBody = (v: string) => onChange({ headline, body: v, points: points.length ? points : undefined });
  const setPoint = (i: number, v: string) => {
    const next = [...points];
    next[i] = v;
    onChange({ headline, body, points: next.filter(Boolean) });
  };
  const addPoint = () => onChange({ headline, body, points: [...points, ''] });
  const removePoint = (i: number) =>
    onChange({ headline, body, points: points.filter((_, j) => j !== i) });

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Headline</Label>
        <input
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder="Short headline"
          className={inputClass}
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Body</Label>
        <EditorExpandableTextarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="1-2 sentences"
          rows={3}
          className={inputClass}
          modalTitle="Body"
        />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Points (optional)</Label>
          <button
            type="button"
            onClick={addPoint}
            className="text-xs text-primary hover:underline"
          >
            + Add point
          </button>
        </div>
        {points.map((p, i) => (
          <div key={i} className="flex gap-2">
            <input
              value={p}
              onChange={(e) => setPoint(i, e.target.value)}
              placeholder={`Point ${i + 1}`}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => removePoint(i)}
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
