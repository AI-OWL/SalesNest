'use client';

import { cn } from '@/lib/utils';

const fontApp = 'var(--font-app)';

export function CheckpointUnpreparedView({
  title,
  onContinue,
  adminFallbackWarning = false,
  className,
}: {
  title?: string;
  onContinue: () => void;
  /** Admin / preview: surface that stored content is a catalog fallback. */
  adminFallbackWarning?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-[var(--lesson-content-max,640px)] flex-col',
        'px-6 pt-4 pb-6 sm:px-10 sm:pt-6 lg:px-12',
        className,
      )}
      style={{ fontFamily: fontApp }}
    >
      {adminFallbackWarning ? (
        <p
          className="mb-5 rounded-xl border border-[color:color-mix(in_oklab,var(--a)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-3 text-sm text-[color:var(--a)]"
          role="status"
        >
          This block is using catalog fallback questions — regenerate the knowledge check or
          post-read checks for this module.
        </p>
      ) : null}

      <header className="mb-7">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
          Checkpoint
        </p>
        {title ? (
          <h2 className="mt-2 text-[1.45rem] font-semibold leading-snug tracking-tight text-[color:var(--t1)] sm:text-[1.65rem]">
            {title}
          </h2>
        ) : null}
      </header>

      <div
        className={cn(
          'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]',
          'px-5 py-6 sm:px-7 sm:py-8',
        )}
      >
        <p className="text-sn-base leading-relaxed text-[color:var(--t1)]">
          This check is being prepared.
        </p>
        <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">
          You can continue through the module and come back when your lesson-specific questions are
          ready.
        </p>
        <button
          type="button"
          onClick={onContinue}
          className={cn(
            'mt-6 inline-flex items-center justify-center rounded-xl px-5 py-2.5',
            'text-sn-sm font-semibold text-white',
            'bg-[color:var(--blue)] hover:opacity-95',
          )}
        >
          Continue
        </button>
      </div>
    </div>
  );
}