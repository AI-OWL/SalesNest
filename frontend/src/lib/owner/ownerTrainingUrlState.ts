/** Owner training hub top-level tabs (`?area=`). Inner portfolio views use `?view=`. */

export const OWNER_TRAINING_AREAS = [
  { id: 'dna' as const, label: 'Company information' },
  { id: 'courses' as const, label: 'Course library' },
  { id: 'portfolio' as const, label: 'Adoption & practice' },
] as const;

export type OwnerTrainingArea = (typeof OWNER_TRAINING_AREAS)[number]['id'];

const AREA_IDS = new Set(OWNER_TRAINING_AREAS.map((t) => t.id));

export function normalizeOwnerTrainingArea(raw: string | null): OwnerTrainingArea {
  if (raw && AREA_IDS.has(raw as OwnerTrainingArea)) return raw as OwnerTrainingArea;
  return 'dna';
}

export const OWNER_TRAINING_VIEWS = ['dna', 'modules'] as const;
export type OwnerTrainingPortfolioView = (typeof OWNER_TRAINING_VIEWS)[number];

export function normalizeOwnerTrainingView(raw: string | null): OwnerTrainingPortfolioView {
  if (raw === 'dna' || raw === 'modules') return raw;
  if (raw === 'objections') return 'modules';
  return 'modules';
}

export function ownerTrainingHref(area: OwnerTrainingArea = 'dna'): string {
  return `/owner/training?area=${area}`;
}

export function isOwnerTrainingHubPath(pathname: string): boolean {
  const path = pathname.split('?')[0] ?? pathname;
  return path === '/owner/training' || path.startsWith('/owner/training/');
}

export function isOwnerTrainingLegacyPath(pathname: string): boolean {
  const path = pathname.split('?')[0] ?? pathname;
  return path === '/owner/training-dna' || path.startsWith('/owner/training-dna/');
}