'use client';

import { Loader2, Sparkles } from 'lucide-react';

/** Shared with Company Information and Product & Messaging setup steps */
export const HATCH_SETUP_INPUT_CLASS =
  'flex h-11 w-full rounded-xl border border-input bg-background px-4 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors';

export const HATCH_SETUP_TEXTAREA_CLASS =
  'flex min-h-[100px] w-full rounded-xl border border-input bg-background px-4 py-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors resize-y';

export const HATCH_SETUP_SELECT_CLASS =
  'flex h-11 w-full rounded-xl border border-input bg-background px-4 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 cursor-pointer';

export function HatchSetupAiActionButton({
  loading,
  onClick,
  disabled,
  label,
  loadingLabel,
}: {
  loading: boolean;
  onClick: () => void;
  disabled?: boolean;
  label: string;
  loadingLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-violet-500/35 bg-gradient-to-r from-violet-600/15 to-fuchsia-600/10 px-3 py-1.5 text-sn-sm font-semibold text-violet-900 shadow-sm ring-1 ring-inset ring-black/5 transition-colors hover:from-violet-600/25 hover:to-fuchsia-600/18 hover:text-violet-950 disabled:opacity-40 dark:text-violet-50 dark:ring-white/10 dark:hover:text-white"
    >
      {loading ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : (
        <Sparkles className="h-3 w-3" />
      )}
      {loading ? loadingLabel ?? '…' : label}
    </button>
  );
}

export function HatchSetupFieldGroup({ children }: { children: React.ReactNode }) {
  return <div className="space-y-1.5">{children}</div>;
}
