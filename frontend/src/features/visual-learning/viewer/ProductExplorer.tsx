'use client';

import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useVisualAssetFile } from '../api';
import type { LessonProductCard, LessonVisual } from '../types';

function CardPhoto({
  assetId,
  card,
}: {
  assetId: string;
  card: LessonProductCard;
}) {
  const file = useVisualAssetFile(assetId, card.image);
  const alt = [card.name, card.trim].filter(Boolean).join(' ');
  if (file.status === 'ready') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={file.url} alt={alt} className="h-full w-full object-cover" />
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-[color:var(--s3)] text-sm text-[color:var(--t3)]">
      {file.status === 'error' ? 'Photo unavailable' : 'Loading photo…'}
    </div>
  );
}

export function ProductExplorer({
  visual,
  onExplore,
  className,
  connectNote,
}: {
  visual: LessonVisual;
  onExplore?: () => void;
  className?: string;
  connectNote?: string;
}) {
  const cards = useMemo(() => visual.cards ?? [], [visual.cards]);
  const [activeId, setActiveId] = useState(cards[0]?.id ?? '');
  const active = useMemo(
    () => cards.find((card) => card.id === activeId) ?? cards[0],
    [activeId, cards],
  );
  if (!active) return null;

  return (
    <section className={cn('w-full', className)} aria-label={visual.title || 'Explore the available solutions'}>
      <h2 className="mb-4 text-[1.35rem] font-semibold tracking-tight text-[color:var(--t1)]">
        Explore the available solutions
      </h2>
      <div className={cn('grid gap-4', cards.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
        {cards.map((card) => {
          const selected = card.id === active.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setActiveId(card.id);
                onExplore?.();
              }}
              aria-pressed={selected}
              className={cn(
                'overflow-hidden rounded-2xl border bg-[color:var(--s1)] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                selected
                  ? 'border-[color:var(--blue)]'
                  : 'border-[color:var(--line2)] hover:bg-[color:var(--s2)]',
              )}
            >
              <div className="aspect-[16/10] bg-[color:var(--s2)]">
                <CardPhoto assetId={visual.assetId} card={card} />
              </div>
              <div className="px-4 py-3">
                <p className="text-sm font-semibold text-[color:var(--t1)]">{card.trim || card.name}</p>
                {card.caption ? (
                  <p className="mt-1 text-sm leading-relaxed text-[color:var(--t2)]">{card.caption}</p>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4">
        <p className="text-sm font-semibold text-[color:var(--t1)]">Connect the information</p>
        <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">
          {connectNote ||
            active.caption ||
            'A feature comparison becomes useful when you know what matters to this customer.'}
        </p>
        {active.facts.length > 0 ? (
          <ul className="mt-3 space-y-1.5">
            {active.facts.slice(0, 3).map((fact) => (
              <li key={fact} className="flex items-start gap-2 text-sm leading-relaxed text-[color:var(--t1)]">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                {fact}
              </li>
            ))}
          </ul>
        ) : null}
        {active.sourceUrl ? (
          <a
            href={active.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--blue)] hover:underline"
          >
            Source: {active.sourceName || 'published product page'}
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        ) : null}
      </div>
    </section>
  );
}
