'use client';

import { useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { teammates } from '@/features/deal-feed/api';
import { insertMention, mentionCandidates, mentionQueryAt } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

/**
 * "@" suggestions for a textarea. Suggestions are a convenience only: the server re-checks every
 * mention on publish and silently drops anyone the author cannot reach.
 */
export function useMentionAutocomplete({
  text,
  setText,
  textareaRef,
  disabled,
}: {
  text: string;
  setText: (next: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  disabled?: boolean;
}): {
  syncCaret: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  panel: ReactNode;
} {
  const [caret, setCaret] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const open = disabled ? null : mentionQueryAt(text, caret);
  const showing = open != null && open.start !== dismissedAt;
  const people = useQuery({
    queryKey: ['flock', 'teammates'],
    queryFn: teammates,
    enabled: showing,
    staleTime: 60_000,
  });
  const options = showing ? mentionCandidates(people.data?.teammates ?? [], open.query) : [];
  const highlighted = Math.min(active, Math.max(0, options.length - 1));

  function syncCaret() {
    const node = textareaRef.current;
    if (!node) return;
    setCaret(node.selectionStart ?? node.value.length);
  }

  function choose(handle: string) {
    const next = insertMention(text, caret, handle);
    setText(next.text);
    setCaret(next.caret);
    setActive(0);
    window.requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(next.caret, next.caret);
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!showing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setDismissedAt(open.start);
      return;
    }
    if (!options.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((highlighted + step + options.length) % options.length);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      choose(options[highlighted].handle);
    }
  }

  const panel = showing ? (
    <div
      className="absolute left-0 top-full z-30 mt-1 w-[min(100%,20rem)] overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] shadow-lg"
      aria-busy={people.isLoading}
    >
      {people.isLoading ? <p className="px-4 py-3 text-sm text-[color:var(--t2)]">{flockCopy.mentionLoading}</p> : null}
      {people.isError ? (
        <p className="px-4 py-3 text-sm text-[color:var(--t1)]">
          {flockCopy.loadError}{' '}
          <button type="button" className="text-[color:var(--blue)]" onClick={() => void people.refetch()}>
            {flockCopy.retry}
          </button>
        </p>
      ) : null}
      {people.isSuccess && options.length === 0 ? (
        <p className="px-4 py-3 text-sm text-[color:var(--t2)]">{flockCopy.mentionNone}</p>
      ) : null}
      {options.length ? (
        <ul role="listbox" aria-label={flockCopy.mentionSuggestions}>
          {options.map((person, index) => (
            <li key={person.id} role="option" aria-selected={index === highlighted}>
              <button
                type="button"
                className={cn(
                  'flex w-full flex-col items-start px-4 py-2 text-left hover:bg-[color:var(--s3)]',
                  index === highlighted && 'bg-[color:var(--s3)]',
                )}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(person.handle)}
              >
                <span className="text-sm font-semibold text-[color:var(--t1)]">{person.name}</span>
                <span className="text-xs text-[color:var(--t2)]">@{person.handle}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  ) : null;

  return { syncCaret, onKeyDown, panel };
}
