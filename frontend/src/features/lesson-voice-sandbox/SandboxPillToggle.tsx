'use client';

/**
 * Sandbox-only pill toggle — used in the settings popover (not chip buttons).
 */

import { cn } from '@/lib/utils';

const fontApp = 'var(--font-app)';

export interface SandboxPillToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function SandboxPillToggle({
  label,
  checked,
  onChange,
  disabled = false,
}: SandboxPillToggleProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4',
        disabled && 'opacity-50',
      )}
      style={{ fontFamily: fontApp }}
    >
      <span className="text-sm font-medium text-[color:var(--t1)]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={`${label} ${checked ? 'on' : 'off'}`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-7 w-[3.25rem] shrink-0 rounded-full transition-colors duration-200',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s1)]',
          'disabled:cursor-not-allowed',
          checked ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--s4)]',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'translate-x-[1.35rem]' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  );
}
