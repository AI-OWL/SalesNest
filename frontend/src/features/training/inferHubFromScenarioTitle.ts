/**
 * Infer Training Hub industry/focus from a practice session title.
 * Used by the Hatch coach banner — must not override the org's real vertical
 * with weak title keywords (e.g. "First-Time Buyer" is common in auto + RE).
 */

export type HubTitleGuess = { industryId: string; focusId: string }

const AUTO_TITLE =
  /\b(dealership|dealer|showroom|vehicle|vehicles|car|cars|suv|truck|trucks|fleet|trade-?in|lease-?end|ev\b|electric vehicle|internet lead|walk-?in|oem|vin|msrp|f&i|finance and insurance|test drive|lot\b)\b/i

const RE_TITLE =
  /\b(real\s*estate|realtor|listing|open[\s-]?house|staging|hoa|condo|property|mortgage|refinance|rate lock|cap rate|wholesaler|assignment contract|off-market|due diligence|landlord|tenant|buyer'?s agent|listing agent)\b/i

/**
 * Guess hub + focus from a scenario/session title.
 * Automobile is checked before real estate so dealership titles are not
 * mislabeled as residential from words like "buyer" / "first-time".
 */
export function inferHubFromScenarioTitle(title: string): HubTitleGuess | null {
  const t = title.toLowerCase().trim()
  if (!t) return null

  if (AUTO_TITLE.test(t)) {
    if (/\b(fleet|b2b|commercial account)\b/i.test(t)) {
      return { industryId: 'automobile', focusId: 'auto-fleet' }
    }
    if (/\b(trade-?in|appraisal)\b/i.test(t)) {
      return { industryId: 'automobile', focusId: 'auto-trade' }
    }
    if (/\b(ev|electric|charging|range anxiety)\b/i.test(t)) {
      return { industryId: 'automobile', focusId: 'auto-ev' }
    }
    if (/\b(lease|end of term|loyalty)\b/i.test(t)) {
      return { industryId: 'automobile', focusId: 'auto-lease' }
    }
    if (/\b(internet|digital|phone lead|outbound)\b/i.test(t)) {
      return { industryId: 'automobile', focusId: 'auto-digital' }
    }
    if (/\b(payment|tiktok|just looking|cross-?shop|spouse|family)\b/i.test(t)) {
      return { industryId: 'automobile', focusId: 'auto-shopper-archetypes' }
    }
    return { industryId: 'automobile', focusId: 'auto-showroom' }
  }

  // Real estate only when the title has RE-specific language — not bare "buyer".
  if (RE_TITLE.test(t)) {
    if (/\b(commercial|office|industrial|retail\s+space|leasing|landlord\s+of\s+office)\b/i.test(t)) {
      return { industryId: 'real-estate', focusId: 'commercial-agents' }
    }
    if (/\b(wholesale|assignment|distressed|off-market)\b/i.test(t)) {
      return { industryId: 'real-estate', focusId: 'wholesaler' }
    }
    if (/\b(investor|portfolio|cap rate)\b/i.test(t)) {
      return { industryId: 'real-estate', focusId: 'investor' }
    }
    if (/\b(mortgage|refinance|loan officer|rate lock|bridge loan|underwriting)\b/i.test(t)) {
      return { industryId: 'real-estate', focusId: 'real-estate-finance' }
    }
    return { industryId: 'real-estate', focusId: 'residential-agents' }
  }

  if (/\b(saas|demo|software|subscription|enterprise|b2b|procurement|pipeline|crm)\b/i.test(t)) {
    if (/\b(renewal|expansion|upsell|churn)\b/i.test(t)) {
      return { industryId: 'saas', focusId: 'saas-renewal' }
    }
    if (/\b(pricing|contract|security|legal|msa)\b/i.test(t)) {
      return { industryId: 'saas', focusId: 'saas-pricing' }
    }
    return { industryId: 'saas', focusId: 'saas-discovery' }
  }

  if (/\b(insurance|policy|claim|underwriting|premium)\b/i.test(t)) {
    if (/\b(claim|adjuster|service)\b/i.test(t)) return { industryId: 'insurance', focusId: 'ins-claims' }
    if (/\b(renewal|retention)\b/i.test(t)) return { industryId: 'insurance', focusId: 'ins-renewal' }
    return { industryId: 'insurance', focusId: 'ins-new' }
  }

  if (/\b(bank|lending|credit|wealth|treasury|fintech)\b/i.test(t) && !/\bmortgage\b/i.test(t)) {
    if (/\b(wealth|invest|advisory)\b/i.test(t)) return { industryId: 'finance', focusId: 'fin-wealth' }
    if (/\b(loan|lending|credit)\b/i.test(t)) return { industryId: 'finance', focusId: 'fin-lending' }
    return { industryId: 'finance', focusId: 'fin-business' }
  }

  if (/\b(hospital|clinic|provider|ehr|healthcare|patient|payer|benefits)\b/i.test(t)) {
    if (/\b(payer|benefits|employer)\b/i.test(t)) return { industryId: 'healthcare', focusId: 'hc-payer' }
    return { industryId: 'healthcare', focusId: 'hc-provider' }
  }

  if (/\b(retail|store|e-?commerce|sku|inventory|shop)\b/i.test(t)) {
    if (/\b(e-?commerce|marketplace|dtc|online)\b/i.test(t)) {
      return { industryId: 'retail', focusId: 'retail-ecom' }
    }
    return { industryId: 'retail', focusId: 'retail-store' }
  }

  if (/\b(recruit|staffing|talent|hr|hiring|candidate)\b/i.test(t)) {
    if (/\b(hiring manager|hm\b|client|req)\b/i.test(t)) {
      return { industryId: 'recruiting', focusId: 'rec-hm' }
    }
    return { industryId: 'recruiting', focusId: 'rec-candidate' }
  }

  return null
}
