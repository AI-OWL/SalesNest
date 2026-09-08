'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * People & Readiness visual system.
 * Maps the redesign brief onto existing theme tokens so light/dark stay coherent.
 */
export const PR = {
  panel: 'bg-[color:var(--s3)]',
  panel2: 'bg-[color:var(--s4)]',
  panelHover: 'hover:bg-[color:color-mix(in_oklab,var(--t1)_4%,var(--s3))]',
  border: 'border-[color:var(--line2)]',
  hairline: 'border-[color:color-mix(in_oklab,var(--t1)_6%,transparent)]',
  text: 'text-[color:var(--t1)]',
  dim: 'text-[color:var(--t2)]',
  faint: 'text-[color:var(--t3)]',
  radius: 'rounded-[11px]',
  radiusSm: 'rounded-[6px]',
  radiusLg: 'rounded-[14px]',
  pad: 'px-6 py-[22px]',
  gapCards: 'space-y-4',
  ease: 'transition-[transform,border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(.2,.7,.2,1)]',
} as const;

export type PrTone = 'neutral' | 'blue' | 'green' | 'amber' | 'red';

const TONE_ICON: Record<PrTone, { shell: string; icon: string }> = {
  neutral: {
    shell: 'bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)]',
    icon: 'text-[color:var(--t2)]',
  },
  blue: {
    shell: 'bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)]',
    icon: 'text-[color:var(--blue)]',
  },
  green: {
    shell: 'bg-[color:color-mix(in_oklab,var(--g)_10%,transparent)]',
    icon: 'text-[color:var(--g)]',
  },
  amber: {
    shell: 'bg-[color:color-mix(in_oklab,var(--a)_10%,transparent)]',
    icon: 'text-[color:var(--a)]',
  },
  red: {
    shell: 'bg-[color:color-mix(in_oklab,var(--r)_10%,transparent)]',
    icon: 'text-[color:var(--r)]',
  },
};

const TONE_VALUE: Record<PrTone, string> = {
  neutral: 'text-[color:var(--t1)]',
  blue: 'text-[color:var(--blue)]',
  green: 'text-[color:var(--g)]',
  amber: 'text-[color:var(--a)]',
  red: 'text-[color:var(--r)]',
};

export type PeopleKpiTile = {
  label: string;
  value: string;
  sub: string;
  icon: LucideIcon;
  tone?: PrTone;
  onClick?: () => void;
  selected?: boolean;
};

export function PeopleKpiTiles({ tiles }: { tiles: PeopleKpiTile[] }) {
  const cols =
    tiles.length <= 3
      ? 'sm:grid-cols-3'
      : 'sm:grid-cols-2 xl:grid-cols-4';

  return (
    <section
      aria-label="Key metrics"
      className={cn('grid grid-cols-1 gap-3.5', cols)}
    >
      {tiles.map((t) => {
        const tone = t.tone ?? 'neutral';
        const Icon = t.icon;
        const shell = TONE_ICON[tone];
        const Comp = t.onClick ? 'button' : 'div';
        return (
          <Comp
            key={t.label}
            type={t.onClick ? 'button' : undefined}
            onClick={t.onClick}
            aria-pressed={t.onClick ? t.selected : undefined}
            className={cn(
              'group text-left',
              PR.panel2,
              'border',
              PR.hairline,
              PR.radius,
              'p-[18px]',
              PR.ease,
              t.onClick && 'cursor-pointer hover:-translate-y-px hover:border-[color:color-mix(in_oklab,var(--t1)_12%,transparent)]',
              t.selected && 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s4))]',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={cn(
                    'text-[25px] font-bold leading-none tracking-[-0.02em] tabular-nums',
                    TONE_VALUE[tone],
                  )}
                >
                  {t.value}
                </p>
                <p className={cn('mt-2 text-[13px] font-semibold', PR.text)}>{t.label}</p>
                <p className={cn('mt-0.5 text-[11.5px]', PR.faint)}>{t.sub}</p>
              </div>
              <span
                className={cn(
                  'flex size-[38px] shrink-0 items-center justify-center rounded-[10px]',
                  shell.shell,
                )}
              >
                <Icon className={cn('size-[17px] stroke-[1.6]', shell.icon)} aria-hidden />
              </span>
            </div>
          </Comp>
        );
      })}
    </section>
  );
}

export function PeopleAvatarStack({
  names,
  max = 4,
}: {
  names: string[];
  max?: number;
}) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  if (names.length === 0) {
    return <span className={cn('text-[12px]', PR.faint)}>No named reps</span>;
  }
  return (
    <div className="flex items-center">
      {shown.map((name, i) => {
        const initials = name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? '')
          .join('');
        return (
          <span
            key={`${name}-${i}`}
            title={name}
            className={cn(
              'inline-flex size-[26px] items-center justify-center rounded-full border-2 border-[color:var(--s3)] text-[9.5px] font-bold',
              PR.dim,
              'bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s4))]',
              i > 0 && '-ml-2',
            )}
          >
            {initials || '?'}
          </span>
        );
      })}
      {extra > 0 ? (
        <span
          className={cn(
            'inline-flex size-[26px] items-center justify-center rounded-full border-2 border-[color:var(--s3)] text-[9.5px] font-bold -ml-2',
            PR.faint,
            'bg-[color:var(--s4)]',
          )}
        >
          +{extra}
        </span>
      ) : null}
    </div>
  );
}

export function PeopleSegmentedBar({
  segments,
  className,
}: {
  segments: { key: string; pct: number; color: string }[];
  className?: string;
}) {
  const visible = segments.filter((s) => s.pct > 0);
  return (
    <div
      className={cn(
        'flex h-[10px] w-full gap-px overflow-hidden rounded-full bg-[color:var(--s4)]',
        className,
      )}
      role="img"
    >
      {visible.length === 0 ? (
        <div className="h-full w-full rounded-full bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)]" />
      ) : (
        visible.map((s) => (
          <div
            key={s.key}
            className="h-full min-w-[2px] rounded-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${Math.max(s.pct, 1)}%`, background: s.color }}
          />
        ))
      )}
    </div>
  );
}

export function PeopleRankedList({
  caption,
  children,
  className,
}: {
  caption: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className={cn('mb-3 text-[12px]', PR.faint)}>{caption}</p>
      <ul className="space-y-1">{children}</ul>
    </div>
  );
}

export function PeopleRankedRow({
  rank,
  title,
  subtitle,
  bar,
  flag,
  flagTone = 'neutral',
  onClick,
  selected,
}: {
  rank: number;
  title: string;
  subtitle?: string;
  bar?: ReactNode;
  flag: ReactNode;
  flagTone?: PrTone;
  onClick?: () => void;
  selected?: boolean;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <li>
      <Comp
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className={cn(
          'grid w-full grid-cols-[24px_minmax(0,180px)_1fr_110px] items-center gap-3 rounded-[10px] px-3 py-2.5 text-left',
          PR.ease,
          onClick && PR.panelHover,
          selected && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s4))]',
        )}
      >
        <span className={cn('text-center text-[12px] tabular-nums', PR.faint)}>{rank}</span>
        <div className="min-w-0">
          <p className={cn('truncate text-[13px] font-semibold', PR.text)}>{title}</p>
          {subtitle ? (
            <p className={cn('mt-0.5 truncate text-[11.5px]', PR.faint)}>{subtitle}</p>
          ) : null}
        </div>
        <div className="min-w-0">{bar}</div>
        <div
          className={cn(
            'text-right text-[13px] font-bold tabular-nums',
            TONE_VALUE[flagTone],
          )}
        >
          {flag}
        </div>
      </Comp>
    </li>
  );
}

export function PeopleComparisonStrip({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'mt-4 flex items-start gap-2.5 border px-3.5 py-[11px]',
        PR.panel2,
        PR.hairline,
        PR.radiusSm,
      )}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0 stroke-[1.6]', PR.dim)} aria-hidden />
      <p className={cn('text-[13px] leading-snug', PR.dim)}>{children}</p>
    </div>
  );
}

export function PeopleEmptyState({
  icon: Icon,
  title,
  detail,
  action,
}: {
  icon: LucideIcon;
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <Icon
        className="size-9 stroke-[1.4] text-[color:var(--t3)] opacity-45"
        aria-hidden
      />
      <p className={cn('mt-4 text-[14px] font-semibold', PR.text)}>{title}</p>
      {detail ? (
        <p className={cn('mt-1.5 max-w-sm text-[12.5px] leading-relaxed', PR.faint)}>
          {detail}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PeopleFilterChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold',
        PR.ease,
        active
          ? 'border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]'
          : cn(PR.panel2, PR.hairline, PR.dim, 'hover:text-[color:var(--t1)]'),
      )}
    >
      {children}
      {count != null ? (
        <span className={cn('tabular-nums', active ? 'text-[color:var(--blue)]' : PR.faint)}>
          {count}
        </span>
      ) : null}
    </button>
  );
}

export function PeopleToggleGroup<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (next: T) => void;
  options: { id: T; label: string; icon?: LucideIcon }[];
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('inline-flex gap-0.5 border p-0.5', PR.panel2, PR.hairline, PR.radiusSm)}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[12px] font-semibold',
              PR.ease,
              active
                ? 'bg-[color:var(--blue)] text-white shadow-[0_2px_8px_color-mix(in_oklab,var(--blue)_30%,transparent)]'
                : cn(PR.dim, 'hover:text-[color:var(--t1)]'),
            )}
          >
            {Icon ? <Icon className="size-3.5 stroke-[1.6]" aria-hidden /> : null}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function PeopleHeadlineStat({
  value,
  label,
  compact,
  valueClassName,
}: {
  value: string;
  label: string;
  /** Quieter inline callout — use above charts that already carry the story. */
  compact?: boolean;
  valueClassName?: string;
}) {
  if (compact) {
    return (
      <div
        className={cn(
          'mb-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-[10px] border px-3.5 py-2.5',
          PR.hairline,
          'bg-[color:color-mix(in_oklab,var(--t1)_3%,var(--s4))]',
        )}
      >
        <p
          className={cn(
            'text-[18px] font-bold tracking-[-0.02em] tabular-nums text-[color:var(--t1)]',
            valueClassName,
          )}
        >
          {value}
        </p>
        <p className={cn('text-[12.5px] leading-snug', PR.dim)}>{label}</p>
      </div>
    );
  }

  return (
    <div className="mb-5">
      <p
        className={cn(
          'text-[32px] font-bold tracking-[-0.03em] tabular-nums',
          PR.text,
          valueClassName,
        )}
      >
        {value}
      </p>
      <p className={cn('mt-1.5 max-w-xl text-[13.5px] leading-snug', PR.dim)}>{label}</p>
    </div>
  );
}

export function PeopleBandAccentRow({
  tone,
  title,
  pct,
  countLabel,
  avatars,
  empty,
  onClick,
  selected,
}: {
  tone: 'green' | 'amber' | 'red';
  title: string;
  pct: number;
  countLabel: string;
  avatars?: string[];
  empty?: boolean;
  onClick?: () => void;
  selected?: boolean;
}) {
  const accent =
    tone === 'green' ? 'var(--g)' : tone === 'amber' ? 'var(--a)' : 'var(--r)';
  const Comp = onClick && !empty ? 'button' : 'div';
  return (
    <Comp
      type={onClick && !empty ? 'button' : undefined}
      onClick={empty ? undefined : onClick}
      className={cn(
        'flex w-full items-center gap-4 overflow-hidden border text-left',
        PR.panel2,
        PR.hairline,
        PR.radius,
        'pl-0 pr-4 py-3.5',
        PR.ease,
        onClick && !empty && 'cursor-pointer hover:-translate-y-px',
        selected && 'border-[color:var(--blue)]',
        empty && 'opacity-70',
      )}
    >
      <span className="h-12 w-[4px] shrink-0 rounded-r-full" style={{ background: accent }} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className={cn('text-[13px] font-semibold', PR.text)}>{title}</p>
          <p
            className="text-[22px] font-bold tracking-[-0.02em] tabular-nums"
            style={{ color: empty ? 'var(--t3)' : accent }}
          >
            {empty ? '—' : `${pct}%`}
          </p>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className={cn('text-[12px]', PR.faint)}>
            {empty ? 'No reps in this band' : countLabel}
          </p>
          {!empty && avatars ? <PeopleAvatarStack names={avatars} /> : null}
        </div>
      </div>
    </Comp>
  );
}
