import type { AnalyzeCompanyResult } from '@/features/hatch-admin/api/companyAnalyzer';
import { inferCanonicalIndustryIdFromPayload } from '@/features/onboarding/localCoachHints';

export type IndustryOption = { id: string; label: string };

export const HOW_YOU_SELL_OPTIONS = [
  'Outbound',
  'Inbound',
  'Enterprise field sales',
  'Mid-market / SMB',
  'Channel & partners',
  'Product-led',
  'Other',
] as const;

export type HowYouSellOption = (typeof HOW_YOU_SELL_OPTIONS)[number];

export type ProfileEnrichmentSnapshot = {
  companyName: string;
  verticalId: string;
  customVertical: string;
  industrySubvertical: string;
  companyStage: string;
  whatSelling: string;
  geography: string;
  headcountTotal: string;
};

export type ProfileEnrichmentPatch = Partial<ProfileEnrichmentSnapshot> & {
  industryId?: string;
  industryCustom?: string;
  howYouSellOther?: string;
};

function normalizeUrl(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export function inferHowYouSellFromText(text: string): HowYouSellOption | '' {
  const lower = text.toLowerCase();
  if (!lower.trim()) return '';
  if (/enterprise|field sales|strategic account|complex sale/.test(lower)) return 'Enterprise field sales';
  if (/inbound|marketing.?led|demand gen|content.?led/.test(lower)) return 'Inbound';
  if (/outbound|prospecting|cold call|sdr|bdr/.test(lower)) return 'Outbound';
  if (/channel|partner|reseller|alliances|distribution/.test(lower)) return 'Channel & partners';
  if (/product.?led|plg|self.?serve|freemium/.test(lower)) return 'Product-led';
  if (/smb|mid.?market|commercial|velocity/.test(lower)) return 'Mid-market / SMB';
  return '';
}

/** Build field updates from website/doc analysis , only fills empty current values. */
export function buildProfileEnrichmentPatch(
  data: AnalyzeCompanyResult,
  current: ProfileEnrichmentSnapshot,
): ProfileEnrichmentPatch {
  const patch: ProfileEnrichmentPatch = {};

  const pitch = [data.core_value_proposition, data.company_description].filter(Boolean).join(' , ').trim();
  if (!current.whatSelling.trim() && pitch) {
    patch.whatSelling = pitch.slice(0, 7800);
  }

  const niche = [
    data.icp_description,
    data.prospect_roles?.length ? `Buyers: ${data.prospect_roles.join(', ')}` : '',
    data.prospect_company_size_range,
  ]
    .filter(Boolean)
    .join(' · ')
    .trim();
  if (!current.industrySubvertical.trim() && niche) {
    patch.industrySubvertical = niche.slice(0, 500);
  }

  if (!current.verticalId.trim() && data.industry?.trim()) {
    const id = inferCanonicalIndustryIdFromPayload({ industry_label: data.industry });
    if (id && id !== 'other') {
      patch.industryId = id;
      patch.verticalId = id;
    } else if (!current.customVertical.trim()) {
      patch.industryCustom = data.industry.trim().slice(0, 120);
      patch.customVertical = patch.industryCustom;
      patch.verticalId = 'other';
      patch.industryId = 'other';
    }
  }

  if (!current.customVertical.trim()) {
    const industryDesc = [
      data.industry?.trim(),
      data.company_description?.split('.')[0]?.split(/[\u2014,]/)[0]?.trim(),
    ]
      .filter(Boolean)
      .join(' , ');
    if (industryDesc) patch.customVertical = industryDesc.slice(0, 400);
  }

  const motion = inferHowYouSellFromText(
    [data.sales_methodology, data.company_description, data.core_value_proposition].filter(Boolean).join(' '),
  );
  if (!current.companyStage.trim() && motion) {
    patch.companyStage = motion;
  } else if (!current.companyStage.trim() && data.sales_methodology?.trim()) {
    const custom = data.sales_methodology.trim().slice(0, 120);
    patch.companyStage = 'Other';
    patch.howYouSellOther = custom;
  }

  if (!current.geography.trim() && data.market_signals?.trim()) {
    patch.geography = data.market_signals.trim().slice(0, 200);
  }

  if (!current.headcountTotal.trim() && data.prospect_company_size_range?.trim()) {
    const range = data.prospect_company_size_range.trim();
    const nums = range.match(/\d+/g);
    if (nums?.length) patch.headcountTotal = nums[nums.length - 1]!.slice(0, 6);
  }

  return patch;
}

export function isValidEnrichmentUrl(raw: string): boolean {
  const site = normalizeUrl(raw);
  if (!site) return false;
  try {
    new URL(site);
    return true;
  } catch {
    return false;
  }
}

export function enrichmentRequestKey(companyName: string, website: string): string {
  return `${companyName.trim().toLowerCase()}|${normalizeUrl(website).toLowerCase()}`;
}
