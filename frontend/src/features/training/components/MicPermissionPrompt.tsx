'use client';

import { Loader2, Mic, MicOff, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

type MicPermissionPromptProps = {
  state: 'pending' | 'denied';
  onAllow: () => void;
  onRetry?: () => void;
  onBack?: () => void;
  backLabel?: string;
  preparing?: boolean;
  starting?: boolean;
  /** When true, render as a self-contained floating card (Training Hub overlay). */
  embedded?: boolean;
};

export function MicPermissionShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 items-start justify-center px-4 pt-[clamp(2.5rem,12vh,6rem)] pb-8">
      {children}
    </div>
  );
}

const CARD_SHELL = cn(
  'relative w-full overflow-hidden text-center',
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]',
  'shadow-[0_24px_64px_-28px_rgba(0,0,0,0.55)]',
  'ring-1 ring-[color:color-mix(in_oklab,white_8%,transparent)]',
);

const PRIMARY_BTN = cn(
  'inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl',
  'bg-[color:var(--blue)] px-5 text-[14px] font-semibold text-white',
  'shadow-[0_8px_24px_-8px_rgba(79,142,247,0.55)]',
  'transition-[opacity,transform] hover:opacity-95 active:scale-[0.99]',
  'disabled:cursor-not-allowed disabled:opacity-50',
);

const GHOST_BTN = cn(
  'mt-3 w-full text-[13px] font-medium text-[color:var(--t2)]',
  'transition-colors hover:text-[color:var(--t1)] disabled:opacity-50',
);

function MicWaveDecor({ active }: { active?: boolean }) {
  return (
    <div className="mt-6 flex items-end justify-center gap-1" aria-hidden>
      {[0.55, 0.85, 1, 0.75, 0.5].map((scale, i) => (
        <span
          key={i}
          className={cn(
            'w-1 rounded-full bg-[color:color-mix(in_oklab,var(--t2)_45%,transparent)]',
            active && 'motion-safe:animate-pulse',
          )}
          style={{
            height: `${10 + scale * 14}px`,
            animationDelay: active ? `${i * 120}ms` : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function MicPermissionPrompt({
  state,
  onAllow,
  onRetry,
  onBack,
  backLabel = 'Back',
  preparing = false,
  starting = false,
  embedded = false,
}: MicPermissionPromptProps) {
  const shellClass = embedded
    ? cn(CARD_SHELL, 'max-w-[400px] px-6 pb-6 pt-7 sm:px-8 sm:pb-8 sm:pt-8')
    : cn(CARD_SHELL, 'max-w-[360px] px-5 py-6');

  if (state === 'denied') {
    return (
      <div className={shellClass}>
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-red-500/[0.08] to-transparent"
          aria-hidden
        />
        <div className="relative mx-auto flex size-14 items-center justify-center rounded-2xl bg-red-500/10 ring-1 ring-inset ring-red-500/25">
          <MicOff className="size-7 text-red-600 dark:text-red-400" aria-hidden />
        </div>
        <h2 className="relative mt-5 text-[18px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          Microphone blocked
        </h2>
        <p className="relative mt-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
          Allow mic access in your browser&apos;s site settings, then try again.
        </p>
        <div className="relative mt-6 space-y-2">
          <button type="button" className={PRIMARY_BTN} onClick={onRetry ?? onAllow}>
            Try again
          </button>
          {onBack ? (
            <button type="button" onClick={onBack} className={GHOST_BTN}>
              {backLabel}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={shellClass}>
      <div className="relative mx-auto flex size-16 items-center justify-center rounded-2xl bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--line2)]">
        <Mic className="size-7 text-[color:var(--t1)]" aria-hidden />
        <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]">
          <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden />
        </span>
      </div>

      <p className="relative mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
        Before you dial
      </p>
      <h2 className="relative mt-1.5 text-[20px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
        Allow microphone
      </h2>
      <p className="relative mx-auto mt-2 max-w-[28ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
        Your browser will ask once. We only use your mic for this practice call.
      </p>

      <MicWaveDecor active={preparing || starting} />

      {preparing ? (
        <p
          className="relative mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-[color:var(--s3)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]"
          role="status"
        >
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Getting your call ready…
        </p>
      ) : null}

      <div className={cn('relative space-y-2', preparing ? 'mt-4' : 'mt-6')}>
        <button
          type="button"
          className={PRIMARY_BTN}
          onClick={onAllow}
          disabled={starting}
        >
          {starting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Starting…
            </>
          ) : (
            <>
              <Mic className="size-4" aria-hidden />
              Allow & start call
            </>
          )}
        </button>
        {onBack ? (
          <button type="button" onClick={onBack} disabled={starting} className={GHOST_BTN}>
            {backLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function VoiceSessionConnecting({ label = 'Connecting…' }: { label?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-[color:var(--line2)] border-t-[color:var(--blue)]" />
      <p className="mt-4 text-[15px] font-medium text-[color:var(--t1)]">{label}</p>
    </div>
  );
}
