'use client';

import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from 'lucide-react';

import { cn } from '@/lib/utils';

export type TNoteType =
  | 'default'
  | 'success'
  | 'warning'
  | 'error'
  | 'alert'
  | 'secondary'
  | 'violet'
  | 'cyan'
  | 'lite'
  | 'ghost'
  | 'tertiary'
  | 'rotate-ccw';

const sizes = {
  small: 'min-h-[34px] px-2 py-1.5 text-[13px]',
  medium: 'min-h-10 px-3 py-2 text-[14px]',
  large: 'min-h-12 px-3 py-[11px] text-base',
} as const;

export interface NoteProps {
  size?: keyof typeof sizes;
  action?: React.ReactNode;
  type?: TNoteType;
  fill?: boolean;
  disabled?: boolean;
  label?: string | boolean;
  /** Uses SalesNest workspace tokens (--s*, --line, --t*, --r, --a, …); matches Command Center surfaces. */
  variant?: 'default' | 'workspace';
  /** Optional class on the outer shell (e.g. w-full). */
  className?: string;
  children: React.ReactNode;
}

const iconByType: Record<TNoteType, LucideIcon> = {
  default: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: OctagonAlert,
  alert: AlertTriangle,
  secondary: Info,
  violet: Info,
  cyan: Info,
  lite: Info,
  ghost: Info,
  tertiary: Info,
  'rotate-ccw': Info,
};

function defaultTone(type: TNoteType, fill: boolean): string | undefined {
  if (
    type === 'default' ||
    type === 'tertiary' ||
    type === 'lite' ||
    type === 'ghost' ||
    type === 'rotate-ccw'
  ) {
    return cn('border border-slate-600 text-slate-100', fill ? 'bg-slate-800/80' : 'bg-transparent');
  }
  switch (type) {
    case 'success':
      return cn(
        'border border-sky-600/60 text-sky-100',
        fill ? 'border-sky-800/40 bg-sky-950/50' : 'bg-transparent',
      );
    case 'warning':
      return cn(
        'border border-amber-600/55 text-amber-50',
        fill ? 'border-amber-900/40 bg-amber-950/35' : 'bg-transparent',
      );
    case 'error':
    case 'alert':
      return cn(
        'border border-red-600/55 text-red-50',
        fill ? 'border-red-900/40 bg-red-950/35' : 'bg-transparent',
      );
    case 'secondary':
      return cn(
        'border border-slate-500/60 text-slate-100',
        fill ? 'border-slate-600 bg-slate-800' : 'bg-transparent',
      );
    case 'violet':
      return cn(
        'border border-violet-600/50 text-violet-100',
        fill ? 'border-violet-900/40 bg-violet-950/40' : 'bg-transparent',
      );
    case 'cyan':
      return cn(
        'border border-teal-600/50 text-teal-100',
        fill ? 'border-teal-900/40 bg-teal-950/35' : 'bg-transparent',
      );
    default:
      return undefined;
  }
}

function workspaceTone(type: TNoteType, fill: boolean): string {
  const base = cn(
    'border text-[color:var(--t1)]',
    fill ? 'border-[color:var(--line2)] bg-[color:var(--s3)]' : 'border-[color:var(--line)] bg-transparent',
  );
  switch (type) {
    case 'warning':
      return cn(
        base,
        'border-[color:var(--ab)]',
        fill && 'border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)]',
      );
    case 'error':
    case 'alert':
      return cn(base, fill && 'border-[color:rgba(255,69,58,0.35)] bg-[color:var(--rt)]');
    case 'success':
      return cn(base, fill && 'border-[color:var(--gb)] bg-[color:var(--gt)] text-[color:var(--t1)]');
    case 'violet':
      return cn(base, fill && 'border-[color:color-mix(in_oklab,var(--pu)_42%,transparent)] bg-[color:var(--put)]');
    case 'cyan':
      return cn(
        base,
        fill &&
          'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--t1)] [&_.text-slot]:text-[color:var(--t2)]',
      );
    case 'secondary':
      return cn(base, fill && 'border-[color:var(--line2)] bg-[color:var(--s4)]');
    case 'default':
    case 'tertiary':
    case 'lite':
    case 'ghost':
    case 'rotate-ccw':
    default:
      return cn(base);
  }
}

/**
 * Inline note / callout. `variant="workspace"` aligns with `--s*` / `--line` / semantic tokens (`tokens.css`).
 */
export function Note({
  size = 'medium',
  action,
  type = 'default',
  fill = false,
  disabled = false,
  label = true,
  variant = 'default',
  className,
  children,
}: NoteProps) {
  const Icon = iconByType[type];

  const workspaceIconClass =
    type === 'error' || type === 'alert'
      ? 'text-[color:var(--r)]'
      : type === 'warning'
        ? 'text-[color:var(--a)]'
        : type === 'success'
          ? 'text-[color:var(--g)]'
          : type === 'cyan'
            ? 'text-[color:var(--blue)]'
            : type === 'violet'
              ? 'text-[color:var(--pu)]'
              : type === 'secondary'
                ? 'text-[color:var(--t2)]'
                : 'text-[color:var(--t2)]';

  return (
    <div
      className={cn(
        'box-border flex w-full min-w-0 grow items-start justify-between gap-3 rounded-md border font-sans leading-6 [font-family:var(--font-inter),system-ui,sans-serif]',
        sizes[size],
        variant === 'workspace'
          ? workspaceTone(type, fill)
          : cn(defaultTone(type, fill), disabled && 'border-slate-700/50 bg-transparent text-slate-500'),
        className,
      )}
    >
      <div className="m-0 flex min-w-0 flex-1 items-start gap-2.5">
        {((typeof label !== 'string' && label !== false) || label === undefined) && !disabled ? (
          <span
            className={cn(
              'mt-0.5 flex size-4 shrink-0 opacity-90 [&_svg]:size-4',
              variant === 'workspace' ? workspaceIconClass : 'text-current',
            )}
            aria-hidden
          >
            <Icon strokeWidth={2} />
          </span>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {typeof label === 'string' ? (
            <span className="font-semibold text-current">
              {label}
              {': '}
            </span>
          ) : null}
          <div
            className={cn(
              'text-slot min-w-0 text-[13px] leading-snug [&_strong]:text-inherit',
              variant === 'workspace'
                ? 'text-[color:var(--t2)] [&_.text-accent-ws]:font-semibold [&_.text-accent-ws]:text-[color:var(--a)]'
                : 'text-slate-300 [&_strong]:text-slate-100',
            )}
          >
            {children}
          </div>
        </div>
      </div>
      {action ? <div className="flex shrink-0 items-center self-center">{action}</div> : null}
    </div>
  );
}
