/**
 * Shared visual language for universal checkpoints — open layout, blue actions.
 */

export const cpChipBase =
  'rounded-xl border px-4 py-2.5 text-left text-sm font-medium transition-colors duration-200 disabled:cursor-default';

export const cpChipIdle =
  'border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] text-[color:var(--t1)] enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]';

export const cpChipCorrect =
  'border-[color:var(--blue)] bg-[color:var(--blue)] text-white';

export const cpChipWrong =
  'border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)]';

export const cpChipMuted = 'opacity-40';

export const cpSurface =
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]';

export const cpSurfaceSuccess =
  'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))]';

export const cpPrimaryBtn =
  'rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-default disabled:opacity-70';

export const cpPrimaryBtnDone =
  'rounded-xl border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] px-5 py-2.5 text-sm font-semibold text-[color:var(--blue)]';

/** Split "Checkpoint · Fill in the blank" into eyebrow + heading. */
export function splitCheckpointTitle(title: string): { eyebrow: string; heading: string } {
  const sep = title.indexOf('·');
  if (sep === -1) {
    return { eyebrow: 'Check', heading: title.trim() || 'Practice' };
  }
  const left = title.slice(0, sep).trim();
  const right = title.slice(sep + 1).trim();
  return {
    eyebrow: left || 'Check',
    heading: right || title.trim(),
  };
}
