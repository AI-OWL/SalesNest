/**
 * Shared team size presets for onboarding (path picker + team / Company Information flows).
 * Backend accepts any integer team_size >= 1; presets use representative counts per band.
 */

export const TEAM_SIZE_PRESET_CUSTOM_ID = 'custom' as const;

export const TEAM_SIZE_PRESETS = [
  { id: 'under-10', label: 'Under 10', value: 9 },
  { id: '10-24', label: '10-24', value: 17 },
  { id: '25-49', label: '25-49', value: 37 },
  { id: '50-99', label: '50-99', value: 75 },
  { id: '100-plus', label: '100+', value: 120 },
] as const;

export type TeamSizePresetId = (typeof TEAM_SIZE_PRESETS)[number]['id'];

const PRESET_BY_ID = Object.fromEntries(TEAM_SIZE_PRESETS.map((p) => [p.id, p.value])) as Record<
  TeamSizePresetId,
  number
>;

/** Legacy representative sizes from older onboarding UI (1–5 / 6–15 / …). */
const LEGACY_REP_TO_PRESET_ID: Record<number, TeamSizePresetId> = {
  4: 'under-10',
  10: '10-24',
  30: '25-49',
  60: '100-plus',
};

export function teamSizeValueForPresetId(id: string): number | undefined {
  if (id === TEAM_SIZE_PRESET_CUSTOM_ID) return undefined;
  return PRESET_BY_ID[id as TeamSizePresetId];
}

export function presetOrCustomFromStoredTeamSize(stored: number): {
  presetId: TeamSizePresetId | typeof TEAM_SIZE_PRESET_CUSTOM_ID;
  customDisplay: string;
} {
  const exact = TEAM_SIZE_PRESETS.find((p) => p.value === stored);
  if (exact) return { presetId: exact.id, customDisplay: '' };
  const legacy = LEGACY_REP_TO_PRESET_ID[stored];
  if (legacy) return { presetId: legacy, customDisplay: '' };
  return { presetId: TEAM_SIZE_PRESET_CUSTOM_ID, customDisplay: String(stored) };
}

/** Resolve numeric team_size from UI preset id + optional custom digits. */
export function resolveTeamSizeFromPickerState(presetId: string, customRaw: string): number | null {
  if (!presetId) return null;
  if (presetId === TEAM_SIZE_PRESET_CUSTOM_ID) {
    const n = Number.parseInt(customRaw.trim(), 10);
    if (!Number.isFinite(n) || n < 1) return null;
    return n;
  }
  return teamSizeValueForPresetId(presetId) ?? null;
}
