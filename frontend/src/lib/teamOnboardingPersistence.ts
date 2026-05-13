import type { PricingModelValue } from '@/features/onboarding/TeamWhatYouSellStep';
import { PRICING_MODEL_OPTIONS } from '@/features/onboarding/TeamWhatYouSellStep';
import type { TeamOnboardingFlowProgress } from '@/lib/onboardingComplete';

/** Embedded company DNA: 8 content steps (0–7) + review at 8 */
export const TEAM_COMPANY_WIZARD_REVIEW_INDEX = 8;
/** Block 2: 7 questions (0–6) + review at 7 */
export const TEAM_SELL_WIZARD_REVIEW_INDEX = 7;
/** Block 3: 6 questions (0–5) + review at 6 */
export const TEAM_ICP_WIZARD_REVIEW_INDEX = 6;
/** Block 4: 5 questions + review at 5 */
export const TEAM_GREAT_WIZARD_REVIEW_INDEX = 5;
/** Block 5: 4 questions + review at 4 */
export const TEAM_CULTURE_WIZARD_REVIEW_INDEX = 4;

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function getTeamOnboardingDraft(profile: Record<string, unknown> | null | undefined): Record<
  string,
  unknown
> | null {
  if (!profile) return null;
  const od = profile.onboarding_data;
  if (!isRecord(od)) return null;
  const draft = od.team_onboarding_draft;
  if (!isRecord(draft)) return null;
  return draft;
}

export function shouldOfferTeamResume(draft: Record<string, unknown> | null | undefined): boolean {
  if (!draft || !isRecord(draft)) return false;
  const fp = draft.flow_progress;
  if (isRecord(fp) && typeof fp.team_flow_step === 'number' && fp.team_flow_step > 0) return true;
  if (isRecord(draft.company_identity) && Object.keys(draft.company_identity).length > 0) return true;
  if (isRecord(draft.what_you_sell_block) && Object.keys(draft.what_you_sell_block).length > 0) return true;
  if (isRecord(draft.icp_block) && Object.keys(draft.icp_block).length > 0) return true;
  if (isRecord(draft.great_looks_block) && Object.keys(draft.great_looks_block).length > 0) return true;
  if (isRecord(draft.culture_block) && Object.keys(draft.culture_block).length > 0) return true;
  if (isRecord(draft.enrichment) && Object.keys(draft.enrichment).length > 0) return true;
  return false;
}

function clamp(n: number, min: number, max: number): number {
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function parseFlowProgress(raw: unknown): TeamOnboardingFlowProgress {
  if (!isRecord(raw)) {
    return { team_flow_step: 0 };
  }
  const step = typeof raw.team_flow_step === 'number' ? clamp(raw.team_flow_step, 0, 6) : 0;
  const company_wizard_index =
    typeof raw.company_wizard_index === 'number'
      ? clamp(raw.company_wizard_index, 0, TEAM_COMPANY_WIZARD_REVIEW_INDEX)
      : undefined;
  const sell_wizard_index =
    typeof raw.sell_wizard_index === 'number'
      ? clamp(raw.sell_wizard_index, 0, TEAM_SELL_WIZARD_REVIEW_INDEX)
      : undefined;
  const icp_wizard_index =
    typeof raw.icp_wizard_index === 'number'
      ? clamp(raw.icp_wizard_index, 0, TEAM_ICP_WIZARD_REVIEW_INDEX)
      : undefined;
  const great_wizard_index =
    typeof raw.great_wizard_index === 'number'
      ? clamp(raw.great_wizard_index, 0, TEAM_GREAT_WIZARD_REVIEW_INDEX)
      : undefined;
  const culture_wizard_index =
    typeof raw.culture_wizard_index === 'number'
      ? clamp(raw.culture_wizard_index, 0, TEAM_CULTURE_WIZARD_REVIEW_INDEX)
      : undefined;
  return {
    team_flow_step: step,
    ...(company_wizard_index !== undefined ? { company_wizard_index } : {}),
    ...(sell_wizard_index !== undefined ? { sell_wizard_index } : {}),
    ...(icp_wizard_index !== undefined ? { icp_wizard_index } : {}),
    ...(great_wizard_index !== undefined ? { great_wizard_index } : {}),
    ...(culture_wizard_index !== undefined ? { culture_wizard_index } : {}),
  };
}

export function pricingModelFromDraft(raw: unknown): PricingModelValue | '' {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  return PRICING_MODEL_OPTIONS.some((o) => o.value === s) ? (s as PricingModelValue) : '';
}
