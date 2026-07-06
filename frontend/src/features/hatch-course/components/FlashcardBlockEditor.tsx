'use client';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { EditorExpandableTextarea } from './EditorExpandableTextarea';

const inputClass = cn(
  'w-full rounded-lg border-2 border-border bg-background px-3 py-2 text-sm text-foreground',
  'placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y'
);

interface CardItem {
  front: string;
  back: string;
}

interface FlashcardBlockEditorProps {
  content: Record<string, unknown>;
  onChange: (content: { cards: CardItem[]; tip?: string }) => void;
}

function normalizeCards(c: Record<string, unknown>): CardItem[] {
  const raw = c.cards;
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => ({
    front: typeof (x as any).front === 'string' ? (x as any).front : '',
    back: typeof (x as any).back === 'string' ? (x as any).back : '',
  }));
}

export function FlashcardBlockEditor({ content, onChange }: FlashcardBlockEditorProps) {
  const cards = normalizeCards(content);
  const tip = typeof content.tip === 'string' ? content.tip : '';

  const updateCard = (i: number, field: 'front' | 'back', value: string) => {
    const next = [...cards];
    if (!next[i]) return;
    next[i] = { ...next[i]!, [field]: value };
    onChange({ cards: next, tip: tip || undefined });
  };
  const addCard = () => onChange({ cards: [...cards, { front: '', back: '' }], tip: tip || undefined });
  const removeCard = (i: number) =>
    onChange({ cards: cards.filter((_, j) => j !== i), tip: tip || undefined });
  const setTip = (v: string) => onChange({ cards, tip: v || undefined });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label className="text-xs text-muted-foreground">Cards</Label>
        <button type="button" onClick={addCard} className="text-xs text-primary hover:underline">
          + Add card
        </button>
      </div>
      {cards.length === 0 ? (
        <p className="text-sm text-muted-foreground">No cards yet. Add cards or use Regenerate.</p>
      ) : (
        cards.map((card, i) => (
          <div key={i} className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-medium text-muted-foreground">Card {i + 1}</span>
              <button
                type="button"
                onClick={() => removeCard(i)}
                className="text-muted-foreground hover:text-destructive text-sm"
              >
                Remove
              </button>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Front</Label>
              <EditorExpandableTextarea
                value={card.front}
                onChange={(e) => updateCard(i, 'front', e.target.value)}
                placeholder="Cue / question"
                rows={2}
                className={inputClass}
                modalTitle="Front"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Back</Label>
              <EditorExpandableTextarea
                value={card.back}
                onChange={(e) => updateCard(i, 'back', e.target.value)}
                placeholder="Answer / response"
                rows={2}
                className={inputClass}
                modalTitle="Back"
              />
            </div>
          </div>
        ))
      )}
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Tip (optional)</Label>
        <input
          value={tip}
          onChange={(e) => setTip(e.target.value)}
          placeholder="e.g. Practice saying the response out loud"
          className={inputClass}
        />
      </div>
    </div>
  );
}
