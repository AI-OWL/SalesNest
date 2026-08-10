'use client';

/**
 * Sandbox-only action bar — prominent primary CTA for /mockcourse layout iteration.
 * Same behavior contract as ActionBar; styling only differs from production.
 */

import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { SANDBOX_ACTION_BAR_CLASS } from './sandboxLayoutConstants';

export interface SandboxActionBarProps {
  onContinue: () => void;
  onBack?: () => void;
  continueDisabled?: boolean;
  continueLabel?: string;
  showBack?: boolean;
}

export function SandboxActionBar({
  onContinue,
  onBack,
  continueDisabled = false,
  continueLabel = 'Continue',
  showBack = false,
}: SandboxActionBarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Lesson actions"
      className={cn(
        SANDBOX_ACTION_BAR_CLASS,
        'z-40 border-t border-[color:var(--line2)] bg-[color:var(--s3)]',
        'shadow-[0_-4px_24px_hsl(var(--foreground)/0.06)]',
        'px-5 sm:px-8 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]',
      )}
    >
      <div className="mx-auto flex max-w-[1600px] items-center gap-4">
        {showBack && onBack ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            className={cn(
              'h-12 shrink-0 rounded-xl px-5 gap-2',
              'font-jakarta text-[0.9375rem] font-semibold tracking-[0.02em] normal-case',
              'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
            )}
          >
            <ChevronLeft className="h-5 w-5" />
            Back
          </Button>
        ) : null}

        <Button
          type="button"
          onClick={onContinue}
          disabled={continueDisabled}
          className={cn(
            'ml-auto h-14 min-w-[min(100%,280px)] rounded-xl px-10',
            'font-jakarta text-base font-bold tracking-[0.03em] normal-case',
            'inline-flex items-center justify-center gap-2',
            'transition-all duration-150 sm:min-w-[320px]',
            continueDisabled
              ? 'cursor-not-allowed bg-[color:var(--s4)] text-[color:var(--t3)]'
              : 'bg-[color:var(--blue)] text-white shadow-[0_6px_22px_rgba(79,140,255,0.35)] hover:bg-[color:var(--blue-h)] active:scale-[0.99]',
          )}
        >
          {continueLabel} →
        </Button>
      </div>
    </div>
  );
}
