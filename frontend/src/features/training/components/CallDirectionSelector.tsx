'use client';

import type { ReactNode } from 'react';
import { PhoneIncoming, PhoneOutgoing } from 'lucide-react';
import { cn } from '@/lib/utils';

export type CallDirection = 'inbound' | 'outbound';

type Props = {
  value: CallDirection;
  onChange: (v: CallDirection) => void;
  /** For nested forms / multiple instances */
  idPrefix?: string;
  className?: string;
  /**
   * `stacked` keeps outbound/inbound in one column (use beside TrainingCaseSelector in a 2-col layout).
   * `responsive` uses two columns from `md` up.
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

function DirectionCard({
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
  icon: typeof PhoneOutgoing;
  onSelect: () => void;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'relative flex h-full min-h-0 cursor-pointer flex-col rounded-2xl border-2 p-4 pr-12 transition-all duration-150',
        selected
          ? 'border-[var(--sn-red)] bg-[rgba(45,212,191,0.08)] shadow-sm'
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
      {/* Top-right radio affordance */}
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
              ? 'border-[rgba(45,212,191,0.45)] bg-[rgba(45,212,191,0.12)] text-[var(--sn-red)]'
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

export function CallDirectionSelector({
  value,
  onChange,
  idPrefix = 'call-direction',
  className = '',
  cardLayout = 'responsive',
}: Props) {
  const name = `${idPrefix}-mode`;

  return (
    <fieldset className={cn('space-y-2', className)}>
      <SectionRule>Practice call type</SectionRule>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Outbound: you call the scenario persona (they answer the phone). Inbound: the persona calls you (they open
        with their reason).
      </p>
      <div
        className={cn(
          'mt-3 grid gap-3 md:gap-4',
          cardLayout === 'stacked' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2',
        )}
      >
        <DirectionCard
          id={`${idPrefix}-outbound`}
          name={name}
          selected={value === 'outbound'}
          title="Outbound"
          description="You dial the persona in this scenario — they pick up (brief hello, who is this)."
          icon={PhoneOutgoing}
          onSelect={() => onChange('outbound')}
        />
        <DirectionCard
          id={`${idPrefix}-inbound`}
          name={name}
          selected={value === 'inbound'}
          title="Inbound"
          description="The persona in this scenario calls you — they open with why they reached out."
          icon={PhoneIncoming}
          onSelect={() => onChange('inbound')}
        />
      </div>
    </fieldset>
  );
}
