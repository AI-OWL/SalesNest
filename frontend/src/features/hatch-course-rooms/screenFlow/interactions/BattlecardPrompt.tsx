'use client';

/**
 * Auto-harvest confirmation — not a typed input step.
 * Shows briefly what was captured into the personal battlecard deck.
 */

import { cn } from '@/lib/utils';
import type { Battlecard } from '../../battlecardStorage';

const fontApp = 'var(--font-app)';

export interface BattlecardPromptProps {
  card: Battlecard | null;
  visible: boolean;
  onDismiss?: () => void;
}

export function BattlecardPrompt({ card, visible, onDismiss }: BattlecardPromptProps) {
  if (!visible || !card) return null;

  return (
    <div
      className={cn(
        'mt-6 rounded-xl border border-[color:var(--bb)]',
        'bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] p-4',
      )}
      style={{ fontFamily: fontApp }}
      role="status"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[color:var(--blue)]">
            Saved to your battlecard deck
          </p>
          <p className="mt-1 text-xs uppercase tracking-wide text-[color:var(--t2)]">
            {card.sourceFormat.replace(/_/g, ' ')}
          </p>
          <p className="mt-2 line-clamp-3 text-sm text-[color:var(--t1)]">
            {card.harvestedContent}
          </p>
        </div>
        {onDismiss ? (
          <button
            type="button"
            className="shrink-0 text-xs text-[color:var(--t2)] underline"
            onClick={onDismiss}
          >
            Dismiss
          </button>
        ) : null}
      </div>
    </div>
  );
}
