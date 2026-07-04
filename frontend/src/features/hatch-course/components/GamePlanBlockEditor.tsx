'use client';

import { useMemo } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

interface GamePlanItem {
  weakReply: string;
  strongReply: string;
  why?: string;
}

interface GamePlanBlockEditorProps {
  /** Backend may send comparisons (badReply/goodReply) or frontend items (weakReply/strongReply) */
  content: Record<string, unknown>;
  onChange: (content: { items: GamePlanItem[] }) => void;
}

function normalizeToItems(content: Record<string, unknown>): GamePlanItem[] {
  if (content.items && Array.isArray(content.items)) {
    return (content.items as GamePlanItem[]).map((i) => ({
      weakReply: i.weakReply ?? '',
      strongReply: i.strongReply ?? '',
      why: i.why,
    }));
  }
  const comparisons = (content.comparisons as Array<Record<string, unknown>>) ?? [];
  return comparisons.map((c) => ({
    weakReply: (c.badReply as string) ?? '',
    strongReply: (c.goodReply as string) ?? '',
    why: c.why as string | undefined,
  }));
}

export function GamePlanBlockEditor({ content, onChange }: GamePlanBlockEditorProps) {
  const items = useMemo(() => normalizeToItems(content), [content]);

  const updateItem = (index: number, field: keyof GamePlanItem, value: string) => {
    const next = [...items];
    if (!next[index]) return;
    next[index] = { ...next[index]!, [field]: value };
    onChange({ items: next });
  };

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comparisons yet. Use Regenerate or Hatch to add content.</p>
      ) : (
        items.map((item, i) => (
          <div key={i} className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Weak reply</Label>
              <EditorExpandableTextarea
                value={item.weakReply}
                onChange={(e) => updateItem(i, 'weakReply', e.target.value)}
                placeholder="What a typical rep would say..."
                rows={2}
                className={cn(
                  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
                  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
                )}
                modalTitle="Weak reply"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Strong reply</Label>
              <EditorExpandableTextarea
                value={item.strongReply}
                onChange={(e) => updateItem(i, 'strongReply', e.target.value)}
                placeholder="Better approach..."
                rows={2}
                className={cn(
                  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
                  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
                )}
                modalTitle="Strong reply"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Why (optional)</Label>
              <EditorExpandableTextarea
                value={item.why ?? ''}
                onChange={(e) => updateItem(i, 'why', e.target.value)}
                placeholder="Principle behind the improvement..."
                rows={1}
                className={cn(
                  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
                  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
                )}
                modalTitle="Why"
              />
            </div>
          </div>
        ))
      )}
    </div>
  );
}
