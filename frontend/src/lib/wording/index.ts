export { audienceFromRole, type WordingAudience } from '@/lib/wording/audience';
export { wording, wordingFor } from '@/lib/wording/wording';
export { flockCopy } from '@/lib/wording/flock';
export {
  MIN_DOLLAR_DEALS,
  MIN_DOLLAR_WINDOW_DAYS,
  MIN_LOCATION_SESSIONS,
  READINESS_TARGET_PCT,
  buildReadinessPanel,
  firstName,
  formatLocationScore,
  formatMoney,
  getComparisonText,
  getDollarImpact,
  getRiskFallback,
  getStallBottleneck,
  isGenericAdvice,
  locationRiskRanks,
  peopleFromWorkspace,
  peerPercentile,
  repScoreLine,
  specificRecommendation,
  type KpiPerson,
  type LocationScoreInput,
  type RoleKpiPanelModel,
} from '@/lib/wording/kpiMath';
