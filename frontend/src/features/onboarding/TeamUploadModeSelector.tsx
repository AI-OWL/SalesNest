'use client';

import { FileStack, LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TeamUploadMode = 'single' | 'sections';

type Props = {
  mode: TeamUploadMode;
  onModeChange: (mode: TeamUploadMode) => void;
  className?: string;
};

const OPTIONS: Array<{
  id: TeamUploadMode;
  icon: typeof FileStack;
  title: string;
  description: string;
}> = [
  {
    id: 'single',
    icon: FileStack,
    title: 'One document',
    description: 'Pitch deck, playbook, or onboarding pack covering everything.',
  },
  {
    id: 'sections',
    icon: LayoutGrid,
    title: 'By topic',
    description: 'Separate uploads for Company, Products & Services, Prospects, Objections, and more.',
  },
];

export function TeamUploadModeSelector({ mode, onModeChange, className }: Props) {
  return (
    <div className={cn('grid gap-3 sm:grid-cols-2 sm:gap-4', className)} role="radiogroup" aria-label="Upload mode">
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const selected = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onModeChange(opt.id)}
            className={cn(
              'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors sm:p-4',
              selected
                ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)]/35 shadow-[0_0_0_1px_color-mix(in_srgb,var(--onb-blue)_25%,transparent)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s1)]/40 hover:border-[color:var(--line)] hover:bg-[color:var(--s2)]/30',
            )}
          >
            <span
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
                selected
                  ? 'border-[color:var(--onb-blue)]/35 bg-[color:var(--onb-blue-soft)] text-[color:var(--onb-blue)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
              )}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <div className="min-w-0 space-y-1 pt-0.5">
              <p className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">{opt.title}</p>
              <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{opt.description}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
