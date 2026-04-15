const STORAGE_KEY = 'sn-hatch-research-v1';

export type HatchResearchTarget = {
  /** Display name shown in UI */
  companyLabel: string;
  /** Slug used as `company_id` in intelligence APIs */
  companyId: string;
  /** Primary market / metro / region for generation */
  location: string;
};

export function slugifyCompanyId(name: string): string {
  const s = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s || 'company';
}

export function loadHatchResearchTarget(): HatchResearchTarget | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HatchResearchTarget>;
    if (!parsed.companyId || !parsed.companyLabel) return null;
    return {
      companyLabel: String(parsed.companyLabel),
      companyId: String(parsed.companyId),
      location: typeof parsed.location === 'string' ? parsed.location : '',
    };
  } catch {
    return null;
  }
}

export function saveHatchResearchTarget(target: HatchResearchTarget): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
  } catch {
    /* ignore */
  }
}
