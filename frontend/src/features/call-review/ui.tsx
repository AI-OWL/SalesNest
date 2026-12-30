import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { FOCUS_RING, scoreTone } from '@/components/overview/huddleUi';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';

export const SURFACE = cn(REP_CARD_SURFACE, 'h-auto');
export const MUTED = 'text-[color:var(--t2)]';
export const INK = 'text-[color:var(--t1)]';
export const WELL = 'bg-[color:color-mix(in_oklab,var(--t1)_4%,transparent)]';
export const NEUTRAL = cn(WELL, MUTED);
export const GREEN = 'bg-[color:var(--gt)] text-[color:color-mix(in_oklab,var(--g)_70%,var(--t1))]';
export const SECTION_LABEL = cn('text-[11px] font-semibold uppercase tracking-[0.07em]', MUTED);

export function Pill({ tone = NEUTRAL, children, className }: { tone?: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-medium', tone, className)}>
      {children}
    </span>
  );
}

export function ScorePill({ score }: { score: number | null }) {
  if (score == null) return <span className={cn('text-[13px]', MUTED)}>No score</span>;
  return <Pill tone={scoreTone(score).pill} className="tabular-nums">{score}/100</Pill>;
}

export function FilterChip({
  on,
  count,
  dot,
  onClick,
  children,
}: {
  on: boolean;
  count?: number;
  dot?: 'red' | 'amber';
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-[13px] font-medium transition-colors',
        FOCUS_RING,
        on
          ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] dark:bg-[color:var(--s3)] dark:hover:bg-[color:var(--s4)]',
      )}
    >
      {dot && !on ? <span aria-hidden className={cn('size-1.5 rounded-full', dot === 'red' ? 'bg-[color:var(--r)]' : 'bg-[color:var(--a)]')} /> : null}
      {children}
      {count != null ? <span className="tabular-nums opacity-70">{count}</span> : null}
    </button>
  );
}

export function EmptyState({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className={cn(SURFACE, 'items-center px-5 py-14 text-center')} role="status">
      <span className={cn('mb-3 flex size-11 items-center justify-center rounded-full', OVERVIEW_PILL.blue)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <p className={cn('text-[15px] font-medium', INK)}>{title}</p>
      {text ? <p className={cn('mt-1 max-w-md text-[13px] leading-relaxed', MUTED)}>{text}</p> : null}
      {children ? <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function callWhen(iso: string): string {
  const d = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${day}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

export const callLength = (s: number | null) =>
  s == null ? null : `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export const joined = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' · ');
