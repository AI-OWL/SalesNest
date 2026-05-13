/** Same threshold as module ideas / dashboard “unlock builds” messaging (overall DNA health). */
export const DNA_OVERALL_MIN_FOR_DNA_MODULE_BUILDER = 40

export function isDnaUnlockedForDnaModuleBuilder(overallPercent: number | null | undefined): boolean {
  return typeof overallPercent === 'number' && overallPercent >= DNA_OVERALL_MIN_FOR_DNA_MODULE_BUILDER
}

export function overallHealthFromWire(health: { overall?: number } | null | undefined): number | null {
  if (!health || typeof health.overall !== 'number') return null
  return Math.min(100, Math.max(0, Math.round(health.overall)))
}
