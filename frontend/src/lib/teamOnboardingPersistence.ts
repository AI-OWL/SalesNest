import type { PricingModelValue } from '@/features/onboarding/TeamWhatYouSellStep';
import { PRICING_MODEL_OPTIONS } from '@/features/onboarding/TeamWhatYouSellStep';
import type { TeamOnboardingFlowProgress } from '@/lib/onboardingComplete';

/** Embedded company setup: name → industry → niche (0 to 2) + review at 3 when sources collected at entry */
export const TEAM_COMPANY_WIZARD_REVIEW_INDEX = 3;
export const COMPANY_WIZARD_SCHEMA_VERSION = 3;

/** Remap saved wizard index across schema versions. */
export function migrateCompanyWizardIndex(index: number, schemaVersion?: number): number {
  if (schemaVersion === COMPANY_WIZARD_SCHEMA_VERSION) {
    return clamp(index, 0, TEAM_COMPANY_WIZARD_REVIEW_INDEX);
  }
  if (schemaVersion === 2) {
    // v2: sources(0) name(1) industry(2) niche(3) review(4) → v3 drops sources
    const v2ToV3 = [0, 0, 1, 2, 3] as const;
    return v2ToV3[index] ?? clamp(index > 0 ? index - 1 : 0, 0, TEAM_COMPANY_WIZARD_REVIEW_INDEX);
  }
  const legacyToV2 = [1, 2, 0, 3, 4] as const;
  const viaV2 = legacyToV2[index] ?? index;
  const v2ToV3 = [0, 0, 1, 2, 3] as const;
  return v2ToV3[viaV2] ?? clamp(viaV2 > 0 ? viaV2 - 1 : 0, 0, TEAM_COMPANY_WIZARD_REVIEW_INDEX);
}
/** Sales team structure: 3 questions (0 to 2) + review at 3 */
export const TEAM_SALES_TEAM_WIZARD_REVIEW_INDEX = 3;

/** Remap saved wizard index when sales-team-size question was removed (v3 flow). */
export function migrateTeamStructureWizardIndex(index: number): number {
  if (index >= 4) return TEAM_SALES_TEAM_WIZARD_REVIEW_INDEX;
  if (index === 3) return 2;
  return clamp(index, 0, TEAM_SALES_TEAM_WIZARD_REVIEW_INDEX);
}

/** Products & services: 4 questions (0 to 3) + review at 4 */
export const TEAM_SELL_WIZARD_REVIEW_INDEX = 4;
/** ICP: 4 questions (0 to 3) + review at 4 */
export const TEAM_ICP_WIZARD_REVIEW_INDEX = 4;
/** Training: 3 questions (0 to 2) + review at 3 */
export const TEAM_GREAT_WIZARD_REVIEW_INDEX = 3;
/** Culture: 3 questions (0 to 2) + review at 3 */
export const TEAM_CULTURE_WIZARD_REVIEW_INDEX = 3;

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

export function parseTeamUploadMode(
  draft: Record<string, unknown> | null | undefined,
): 'single' | 'sections' | null {
  if (!draft) return null;
  const raw = draft.upload_mode;
  return raw === 'single' || raw === 'sections' ? raw : null;
}

export function shouldOfferTeamResume(draft: Record<string, unknown> | null | undefined): boolean {
  if (!draft || !isRecord(draft)) return false;
  const fp = draft.flow_progress;
  if (isRecord(fp) && typeof fp.team_flow_step === 'number' && fp.team_flow_step > 0) return true;
  if (isRecord(draft.company_identity) && Object.keys(draft.company_identity).length > 0) return true;
  if (isRecord(draft.what_you_sell_block) && Object.keys(draft.what_you_sell_block).length > 0) return true;
  if (isRecord(draft.icp_block) && Object.keys(draft.icp_block).length > 0) return true;
  if (isRecord(draft.sales_team_block) && Object.keys(draft.sales_team_block).length > 0) return true;
  if (isRecord(draft.sales_process_block) && Object.keys(draft.sales_process_block).length > 0) return true;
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
  const step = typeof raw.team_flow_step === 'number' ? clamp(raw.team_flow_step, 0, 8) : 0;
  const company_wizard_index =
    typeof raw.company_wizard_index === 'number'
      ? migrateCompanyWizardIndex(
          raw.company_wizard_index,
          typeof raw.company_wizard_schema_version === 'number'
            ? raw.company_wizard_schema_version
            : undefined,
        )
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
  const team_structure_wizard_index =
    typeof raw.team_structure_wizard_index === 'number'
      ? migrateTeamStructureWizardIndex(raw.team_structure_wizard_index)
      : undefined;
  const process_wizard_index =
    typeof raw.process_wizard_index === 'number' ? clamp(raw.process_wizard_index, 0, 2) : undefined;
  return {
    team_flow_step: step,
    ...(company_wizard_index !== undefined ? { company_wizard_index } : {}),
    ...(sell_wizard_index !== undefined ? { sell_wizard_index } : {}),
    ...(icp_wizard_index !== undefined ? { icp_wizard_index } : {}),
    ...(great_wizard_index !== undefined ? { great_wizard_index } : {}),
    ...(culture_wizard_index !== undefined ? { culture_wizard_index } : {}),
    ...(team_structure_wizard_index !== undefined ? { team_structure_wizard_index } : {}),
    ...(process_wizard_index !== undefined ? { process_wizard_index } : {}),
  };
}

export function pricingModelFromDraft(
  raw: unknown,
  custom?: unknown,
): { model: PricingModelValue | ''; custom: string } {
  const s = String(raw ?? '').trim();
  const customStr = String(custom ?? '').trim();
  if (PRICING_MODEL_OPTIONS.some((o) => o.value === s)) {
    return { model: s as PricingModelValue, custom: s === 'other' ? customStr : '' };
  }
  if (customStr) return { model: 'other', custom: customStr };
  return { model: '', custom: '' };
}
