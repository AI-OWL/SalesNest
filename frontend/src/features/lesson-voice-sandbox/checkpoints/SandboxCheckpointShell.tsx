'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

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
  return (
    <div
      className={cn(
        'rounded-xl border border-[color:var(--bb)] border-l-[3px] border-l-[color:var(--blue)]',
        'bg-[color:var(--bt)] p-4',
        className,
      )}
      style={{ fontFamily: fontApp }}
      data-checkpoint="sandbox"
    >
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
        {title}
      </p>
      {children}
    </div>
  );
}
