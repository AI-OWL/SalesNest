'use client';

import type { ReactNode } from 'react';
import { Flame, Scale, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TrainingCallCase = 'worst_case' | 'typical' | 'best_case';

type Props = {
  value: TrainingCallCase;
  onChange: (v: TrainingCallCase) => void;
  idPrefix?: string;
  className?: string;
  /**
   * `stacked` keeps worst / typical / best in one column (use beside CallDirectionSelector in a 2-col layout).
   * `responsive` uses three columns from `md` up.
   */
  cardLayout?: 'responsive' | 'stacked';
};

function SectionRule({ children }: { children: ReactNode }) {
  return (
    <p className="text-[13px] font-semibold text-[color:var(--t1)]">{children}</p>
  );
}

function CaseCard({
  selected,
  id,
  name,
  title,
  description,
  icon: Icon,
  onSelect,
}: {
  selected: boolean;
  id: string;
  name: string;
  title: string;
  description: string;
  icon: typeof Flame;
  onSelect: () => void;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'relative flex h-full min-h-0 cursor-pointer flex-col rounded-xl p-4 pr-12 transition-all duration-150',
        selected
          ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] ring-1 ring-inset ring-[color:var(--blue)]/35'
          : 'bg-[color:var(--s3)]/45 ring-1 ring-inset ring-white/[0.06] hover:bg-[color:var(--s3)]/70',
      )}
    >
      <input
        id={id}
        type="radio"
        name={name}
        checked={selected}
        onChange={onSelect}
        className="sr-only"
      />
      <span
        className={cn(
          'pointer-events-none absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full ring-1 ring-inset transition-colors',
          selected
            ? 'bg-[color:var(--blue)] ring-[color:var(--blue)]'
            : 'bg-[color:var(--s2)] ring-white/[0.12]',
        )}
        aria-hidden
      >
        {selected ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
      </span>

      <div className="flex min-h-0 flex-1 items-start gap-3.5">
        <div
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors',
            selected
              ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] text-[color:var(--blue)]'
              : 'bg-[color:var(--s2)] text-[color:var(--t3)]',
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
        </div>
        <div className="min-w-0 pt-0.5">
          <span className="block text-[13px] font-semibold text-[color:var(--t1)]">{title}</span>
          <span className="mt-1 block text-[12px] leading-relaxed text-[color:var(--t3)]">{description}</span>
        </div>
      </div>
    </label>
  );
}

export function TrainingCaseSelector({
  value,
  onChange,
  idPrefix = 'training-case',
  className = '',
  cardLayout = 'responsive',
}: Props) {
  const name = `${idPrefix}-mode`;

  return (
    <fieldset className={cn('space-y-2', className)}>
      <SectionRule>Call difficulty</SectionRule>
      <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
        Worst case = red-team (faster frustration, less patience). Typical = balanced. Best case = more
        cooperative client while keeping real objections — good for practicing structure and discovery.
      </p>
      <div
        className={cn(
          'mt-3 grid gap-3 md:gap-4',
          cardLayout === 'stacked' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3',
        )}
      >
        <CaseCard
          id={`${idPrefix}-worst`}
          name={name}
          selected={value === 'worst_case'}
          title="Worst case"
          description="Enterprise red team: higher baseline tension, faster emotional escalation on weak answers."
          icon={Flame}
          onSelect={() => onChange('worst_case')}
        />
        <CaseCard
          id={`${idPrefix}-typical`}
          name={name}
          selected={value === 'typical'}
          title="Typical"
          description="Standard realism — matches scenario difficulty and persona profile."
          icon={Scale}
          onSelect={() => onChange('typical')}
        />
        <CaseCard
          id={`${idPrefix}-best`}
          name={name}
          selected={value === 'best_case'}
          title="Best case"
          description="More open counterpart; still raises real concerns — ideal for drilling talk tracks."
          icon={Sparkles}
          onSelect={() => onChange('best_case')}
        />
      </div>
    </fieldset>
  );
}
