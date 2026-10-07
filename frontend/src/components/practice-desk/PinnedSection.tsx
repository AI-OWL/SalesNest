'use client';

import type { ReactNode } from 'react';
import { RailSectionLabel } from './RowMenu';

/** Renders nothing when no chat is pinned; there is no empty state for this section. */
export function PinnedSection({ count, children }: { count: number; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <section aria-label="Pinned" className="mb-5">
      <RailSectionLabel>Pinned</RailSectionLabel>
      {children}
    </section>
  );
}
