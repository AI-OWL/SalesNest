'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  listBattlecards,
  removeBattlecard,
  type Battlecard,
} from '../../battlecardStorage';

const fontApp = 'var(--font-app)';

export interface BattlecardDeckProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, only show cards for this rep. */
  repId?: string;
}

export function BattlecardDeck({ open, onOpenChange, repId }: BattlecardDeckProps) {
  const [cards, setCards] = useState<Battlecard[]>([]);

  const refresh = useCallback(() => {
    setCards(listBattlecards(repId));
  }, [repId]);

  useEffect(() => {
    if (open) refresh();
  }, [open, refresh]);

  function handleRemove(id: string) {
    removeBattlecard(id);
    refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto" style={{ fontFamily: fontApp }}>
        <DialogHeader>
          <DialogTitle>Battlecard deck</DialogTitle>
        </DialogHeader>

        {cards.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No cards yet. Complete interactive read blocks to auto-harvest takeaways.
          </p>
        ) : (
          <ul className="space-y-3">
            {cards.map((card) => (
              <li
                key={card.id}
                className="rounded-lg border border-border bg-card px-3 py-3 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {card.sourceFormat.replace(/_/g, ' ')}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-foreground">
                      {card.harvestedContent}
                    </p>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {new Date(card.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="shrink-0 text-xs text-muted-foreground underline"
                    onClick={() => handleRemove(card.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Compact header trigger + modal for the course map pilot entry point. */
export function BattlecardDeckHeaderButton({ repId }: { repId?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground shadow-sm hover:bg-muted/60"
      >
        Battlecards
      </button>
      <BattlecardDeck open={open} onOpenChange={setOpen} repId={repId} />
    </>
  );
}
