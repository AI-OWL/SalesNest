'use client';

import { Loader2, Mic, MicOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type MicPermissionPromptProps = {
  state: 'pending' | 'denied';
  onAllow: () => void;
  onRetry?: () => void;
  onBack?: () => void;
  backLabel?: string;
  preparing?: boolean;
  starting?: boolean;
};

const MIC_PROMPT_CARD_CLASS = cn(
  'w-full max-w-[min(calc(100vw-2rem),440px)] rounded-2xl border border-[color:var(--line2)]',
  'bg-[color:var(--s1)] px-7 py-8 text-center',
  'shadow-[0_24px_64px_-24px_rgba(0,0,0,0.55)] dark:shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)]',
);

export function MicPermissionShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        className="absolute inset-0 z-50 flex items-center justify-center bg-[color:color-mix(in_oklab,var(--bg)_88%,transparent)] px-4 backdrop-blur-sm"
        role="presentation"
      >
        {children}
      </div>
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
}: MicPermissionPromptProps) {
  if (state === 'denied') {
    return (
      <div className={MIC_PROMPT_CARD_CLASS} role="dialog" aria-labelledby="mic-permission-title">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-destructive/10">
          <MicOff className="size-7 text-destructive" aria-hidden />
        </div>
        <h2 id="mic-permission-title" className="mt-5 text-[1.25rem] font-semibold tracking-tight text-foreground">
          Microphone blocked
        </h2>
        <p className="mx-auto mt-2 max-w-[320px] text-[14px] leading-relaxed text-muted-foreground">
          Turn it on in your browser settings, then try again.
        </p>
        <Button
          className="mt-7 h-11 w-full rounded-xl bg-[color:var(--blue)] text-[14px] font-semibold text-white hover:bg-[color:var(--blue-h)]"
          onClick={onRetry ?? onAllow}
        >
          Try again
        </Button>
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="mt-4 w-full text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {backLabel}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className={MIC_PROMPT_CARD_CLASS} role="dialog" aria-labelledby="mic-permission-title">
      <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]">
        <Mic className="size-7 text-[color:var(--blue)]" aria-hidden />
      </div>
      <h2 id="mic-permission-title" className="mt-5 text-[1.25rem] font-semibold tracking-tight text-foreground">
        Allow microphone
      </h2>
      <p className="mx-auto mt-2 max-w-[320px] text-[14px] leading-relaxed text-muted-foreground">
        Your browser will ask once. Then you&apos;re in the call.
      </p>
      {preparing ? (
        <p className="mt-4 text-[13px] font-medium text-[color:var(--blue)]" role="status">
          Getting ready…
        </p>
      ) : null}
      <Button
        className={cn(
          'h-11 w-full rounded-xl bg-[color:var(--blue)] text-[14px] font-semibold text-white hover:bg-[color:var(--blue-h)]',
          preparing ? 'mt-3' : 'mt-6',
        )}
        onClick={onAllow}
        disabled={starting}
      >
        {starting ? (
          <>
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
            Starting…
          </>
        ) : (
          'Allow & start'
        )}
      </Button>
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          disabled={starting}
          className="mt-4 w-full text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        >
          {backLabel}
        </button>
      ) : null}
    </div>
  );
}

export function VoiceSessionConnecting({ label = 'Connecting…' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex min-h-0 flex-col items-center justify-center bg-[color:var(--bg)] px-4 py-12 text-center">
      <div className="size-11 animate-spin rounded-full border-[3px] border-[color:var(--line2)] border-t-[color:var(--blue)]" />
      <p className="mt-5 text-[16px] font-medium text-foreground">{label}</p>
    </div>
  );
}
