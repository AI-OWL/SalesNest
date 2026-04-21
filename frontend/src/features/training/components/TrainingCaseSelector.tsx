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
    <div className="mb-1 flex items-center gap-2.5">
      <span className="h-3 w-0.5 shrink-0 rounded-full bg-[var(--sn-red)]" aria-hidden />
      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-foreground">{children}</span>
    </div>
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
        'relative flex h-full min-h-0 cursor-pointer flex-col rounded-2xl border-2 p-4 pr-12 transition-all duration-150',
        selected
          ? 'border-[var(--sn-red)] bg-[rgba(99,102,241,0.08)] shadow-sm'
          : 'border-border bg-card hover:border-border/90 hover:bg-muted/20'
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
          'pointer-events-none absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors',
          selected ? 'border-[var(--sn-red)]' : 'border-muted-foreground/35 bg-background'
        )}
        aria-hidden
      >
        {selected ? <span className="h-2.5 w-2.5 rounded-full bg-[var(--sn-red)]" /> : null}
      </span>

      <div className="flex min-h-0 flex-1 items-start gap-3.5">
        <div
          className={cn(
            'flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
            selected
              ? 'border-[rgba(99,102,241,0.45)] bg-[rgba(99,102,241,0.12)] text-[var(--sn-red)]'
              : 'border-border bg-muted/30 text-muted-foreground'
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
        </div>
        <div className="min-w-0 pt-0.5">
          <span className="block text-sm font-bold text-foreground">{title}</span>
          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{description}</span>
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
      <p className="text-xs leading-relaxed text-muted-foreground">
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
          description="Enterprise red-team: higher baseline tension, faster emotional escalation on weak answers."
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
