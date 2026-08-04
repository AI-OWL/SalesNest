'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { splitCheckpointTitle } from '@/features/hatch-course-rooms/screenFlow/checkpoints/checkpointUi';

const fontApp = 'var(--font-app)';

export function SandboxCheckpointShell({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const { eyebrow, heading } = splitCheckpointTitle(title);

  return (
    <div
      className={cn('w-full', className)}
      style={{ fontFamily: fontApp }}
      data-checkpoint="sandbox"
    >
      <header className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--t2)]">
          {eyebrow}
        </p>
        <h2 className="mt-2 text-[1.25rem] font-semibold tracking-tight text-[color:var(--t1)]">
          {heading}
        </h2>
        <div
          className="mt-4 h-px w-12 bg-[color:color-mix(in_oklab,var(--t2)_35%,transparent)]"
          aria-hidden
        />
      </header>
      {children}
    </div>
  );
}
