'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

const inputClass = cn(
  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
);

interface IcpProfileHighlightBlockEditorProps {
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
function getProfile(c: Record<string, unknown>): Record<string, unknown> {
  const p = c.profile;
  return p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>) : {};
}

export function IcpProfileHighlightBlockEditor({ content, onChange }: IcpProfileHighlightBlockEditorProps) {
  const instruction = getStr(content, 'instruction');
  const keyPointOptions = getArr(content, 'keyPointOptions');
  const suggestedKeys = getArr(content, 'suggestedKeys');
  const profile = getProfile(content);
  const name = getStr(profile, 'name');
  const role = getStr(profile, 'role');
  const company = getStr(profile, 'company');
  const quote = getStr(profile, 'quote');
  const bullets = getArr(profile, 'bullets');

  const updateContent = (updates: Record<string, unknown>) =>
    onChange({ ...content, ...updates });
  const updateProfile = (updates: Record<string, unknown>) =>
    onChange({ ...content, profile: { ...profile, ...updates } });

  const setKeyPoint = (i: number, v: string) => {
    const next = [...keyPointOptions];
    next[i] = v;
    updateContent({ keyPointOptions: next });
  };
  const addKeyPoint = () => updateContent({ keyPointOptions: [...keyPointOptions, ''] });
  const removeKeyPoint = (i: number) =>
    updateContent({ keyPointOptions: keyPointOptions.filter((_, j) => j !== i) });

  const setSuggestedKey = (i: number, v: string) => {
    const next = [...suggestedKeys];
    next[i] = v;
    updateContent({ suggestedKeys: next });
  };
  const addSuggestedKey = () => updateContent({ suggestedKeys: [...suggestedKeys, ''] });
  const removeSuggestedKey = (i: number) =>
    updateContent({ suggestedKeys: suggestedKeys.filter((_, j) => j !== i) });

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Instruction</Label>
        <EditorExpandableTextarea
          value={instruction}
          onChange={(e) => updateContent({ instruction: e.target.value })}
          placeholder="What should the learner do?"
          rows={2}
          className={inputClass}
          modalTitle="Instruction"
        />
      </div>
      <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
        <Label className="text-xs text-muted-foreground">Profile</Label>
        <div className="grid gap-2">
          <input
            value={name}
            onChange={(e) => updateProfile({ name: e.target.value })}
            placeholder="Name"
            className={inputClass}
          />
          <input
            value={role}
            onChange={(e) => updateProfile({ role: e.target.value })}
            placeholder="Role"
            className={inputClass}
          />
          <input
            value={company}
            onChange={(e) => updateProfile({ company: e.target.value })}
            placeholder="Company"
            className={inputClass}
          />
          <input
            value={quote}
            onChange={(e) => updateProfile({ quote: e.target.value })}
            placeholder="Quote (optional)"
            className={inputClass}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between">
          <Label className="text-xs text-muted-foreground">Key point options</Label>
          <button type="button" onClick={addKeyPoint} className="text-xs text-primary hover:underline">
            + Add
          </button>
        </div>
        {keyPointOptions.map((opt, i) => (
          <div key={i} className="flex gap-2">
            <input
              value={opt}
              onChange={(e) => setKeyPoint(i, e.target.value)}
              placeholder={`Option ${i + 1}`}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => removeKeyPoint(i)}
              className="shrink-0 px-2 text-muted-foreground hover:text-destructive"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between">
          <Label className="text-xs text-muted-foreground">Suggested keys (optional)</Label>
          <button type="button" onClick={addSuggestedKey} className="text-xs text-primary hover:underline">
            + Add
          </button>
        </div>
        {suggestedKeys.map((s, i) => (
          <div key={i} className="flex gap-2">
            <input
              value={s}
              onChange={(e) => setSuggestedKey(i, e.target.value)}
              placeholder="Expert key"
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => removeSuggestedKey(i)}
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
