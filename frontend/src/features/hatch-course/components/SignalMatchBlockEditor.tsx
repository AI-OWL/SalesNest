'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

const inputClass = cn(
  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
);

interface Pair {
  signal: string;
  meaning: string;
}

interface SignalMatchBlockEditorProps {
  content: Record<string, unknown>;
  onChange: (content: { instruction: string; pairs: Pair[] }) => void;
}

function normalizePairs(c: Record<string, unknown>): Pair[] {
  const raw = c.pairs;
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => ({
    signal: typeof (x as any).signal === 'string' ? (x as any).signal : '',
    meaning: typeof (x as any).meaning === 'string' ? (x as any).meaning : '',
  }));
}

function getStr(c: Record<string, unknown>, k: string): string {
  const v = c[k];
  return typeof v === 'string' ? v : '';
}

export function SignalMatchBlockEditor({ content, onChange }: SignalMatchBlockEditorProps) {
  const instruction = getStr(content, 'instruction');
  const pairs = normalizePairs(content);

  const updatePair = (i: number, field: 'signal' | 'meaning', value: string) => {
    const next = [...pairs];
    if (!next[i]) return;
    next[i] = { ...next[i]!, [field]: value };
    onChange({ instruction, pairs: next });
  };
  const addPair = () => onChange({ instruction, pairs: [...pairs, { signal: '', meaning: '' }] });
  const removePair = (i: number) =>
    onChange({ instruction, pairs: pairs.filter((_, j) => j !== i) });
  const setInstruction = (v: string) => onChange({ instruction: v, pairs });

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Instruction</Label>
        <EditorExpandableTextarea
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="What should the learner do?"
          rows={2}
          className={inputClass}
          modalTitle="Instruction"
        />
      </div>
      <div className="space-y-2">
        <div className="flex justify-between">
          <Label className="text-xs text-muted-foreground">Signal → Meaning pairs</Label>
          <button type="button" onClick={addPair} className="text-xs text-primary hover:underline">
            + Add pair
          </button>
        </div>
        {pairs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pairs yet. Add pairs or use Regenerate.</p>
        ) : (
          pairs.map((pair, i) => (
            <div key={i} className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-medium text-muted-foreground">Pair {i + 1}</span>
                <button
                  type="button"
                  onClick={() => removePair(i)}
                  className="text-muted-foreground hover:text-destructive text-sm"
                >
                  Remove
                </button>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Signal</Label>
                <input
                  value={pair.signal}
                  onChange={(e) => updatePair(i, 'signal', e.target.value)}
                  placeholder="Prospect quote or symptom"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Meaning</Label>
                <input
                  value={pair.meaning}
                  onChange={(e) => updatePair(i, 'meaning', e.target.value)}
                  placeholder="Interpretation"
                  className={inputClass}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
