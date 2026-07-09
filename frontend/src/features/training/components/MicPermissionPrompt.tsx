'use client';

import { Loader2, Mic, MicOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

type MicPermissionPromptProps = {
  state: 'pending' | 'denied';
  onAllow: () => void;
  onRetry?: () => void;
  onBack?: () => void;
  backLabel?: string;
  preparing?: boolean;
  starting?: boolean;
  /** When true, omit outer card chrome (for use inside Dialog). */
  embedded?: boolean;
};

export function MicPermissionShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 items-start justify-center px-4 pt-[clamp(2.5rem,12vh,6rem)] pb-8">
      {children}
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
    ? 'w-full text-center'
    : 'w-full max-w-[340px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-6 text-center';

  if (state === 'denied') {
    return (
      <div className={shellClass}>
        <MicOff className="mx-auto h-9 w-9 text-destructive" aria-hidden />
        <h2 className="mt-3 text-[17px] font-semibold text-foreground">Microphone blocked</h2>
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          Turn it on in your browser settings, then try again.
        </p>
        <Button
          className="mt-5 w-full bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
          onClick={onRetry ?? onAllow}
        >
          Try again
        </Button>
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="mt-3 w-full text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {backLabel}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className={shellClass}>
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[color:var(--blue)]/12">
        <Mic className="h-5 w-5 text-[color:var(--blue)]" aria-hidden />
      </div>
      <h2 className="mt-4 text-[17px] font-semibold text-foreground">Allow microphone</h2>
      <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">
        Your browser will ask once. Then you&apos;re in the call.
      </p>
      {preparing ? (
        <p className="mt-3 text-[12px] text-[color:var(--blue)]" role="status">
          Getting ready…
        </p>
      ) : null}
      <Button
        className="mt-5 w-full bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]"
        onClick={onAllow}
        disabled={starting}
      >
        {starting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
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
          className="mt-3 w-full text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        >
          {backLabel}
        </button>
      ) : null}
    </div>
  );
}

export function VoiceSessionConnecting({ label = 'Connecting…' }: { label?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-[color:var(--line2)] border-t-[color:var(--blue)]" />
      <p className="mt-4 text-[15px] font-medium text-foreground">{label}</p>
    </div>
  );
}
