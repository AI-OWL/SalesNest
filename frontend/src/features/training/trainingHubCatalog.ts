import type { PlaygroundScenario } from '@/features/playground/api';

/** Lucide icon keys mapped in TrainingHubBrowse */
export type TrainingHubIndustryIconId =
  | 'car'
  | 'building'
  | 'cpu'
  | 'shield'
  | 'landmark'
  | 'heart'
  | 'store'
  | 'users';

export interface TrainingHubSubcategory {
  id: string;
  label: string;
  description: string;
  /** Show every scenario already in the industry bucket */
  matchAll?: boolean;
  /** Scenario matches if any normalized tag equals one of these */
  matchTags?: string[];
  /** Extra filter on tags (used with category filter, e.g. residential vs commercial RE) */
  matchPredicate?: (tags: string[]) => boolean;
}

export interface TrainingHubCategory {
  id: string;
  label: string;
  description: string;
  iconId: TrainingHubIndustryIconId;
  scenarioBelongs: (tags: string[]) => boolean;
  subcategories: TrainingHubSubcategory[];
}

function normTags(tags: string[]): string[] {
  return tags.map((t) => String(t).toLowerCase().trim()).filter(Boolean);
}

export function tagSet(tags: string[]): Set<string> {
  return new Set(normTags(tags));
}

function hasConflictingVertical(t: Set<string>): boolean {
  const verticals = [
    'saas',
    'b2b',
    'fintech',
    'finance-vertical',
    'insurance',
    'healthcare',
    'healthcare-it',
    'medical',
    'hospital',
    'retail',
    'ecommerce',
    'recruiting',
    'staffing',
    'hr-tech',
    'talent',
  ];
  if (verticals.some((x) => t.has(x))) return true;
  return false;
}

function matchesCommercialLeasingTags(tags: string[]): boolean {
  const t = tagSet(tags);
  return (
    t.has('commercial') ||
    t.has('commercial-re') ||
    t.has('commercial-leasing') ||
    t.has('office-leasing')
  );
}

function matchesWholesalerTags(tags: string[]): boolean {
  const t = tagSet(tags);
  return (
    t.has('wholesaler') ||
    t.has('wholesale') ||
    t.has('assignment') ||
    t.has('contract-assignment') ||
    t.has('distressed') ||
    t.has('off-market')
  );
}

/** Whole real estate industry bucket (all three focus areas) */
export function isRealEstateIndustryScenario(tags: string[]): boolean {
  const t = tagSet(tags);
  if (isAutomobileScenario(tags)) return false;
  if (hasConflictingVertical(t)) return false;
  // Keep RE-specific — bare "buyer"/"first-time"/"lead" also appear on auto cards.
  const reHints = [
    'real-estate',
    'investor',
    'listing',
    'commercial-re',
    'commercial-leasing',
    'office-leasing',
    'property-management',
    'landlord',
    'tenant',
    'hoa',
    'staging',
    'wholesaler',
    'wholesale',
    'assignment',
    'contract-assignment',
    'distressed',
    'off-market',
    'real-estate-finance',
  ];
  if ([...t].some((x) => reHints.includes(x))) return true;
  return false;
}

function isSaasScenario(tags: string[]): boolean {
  if (isAutomobileScenario(tags)) return false;
  const t = tagSet(tags);
  return t.has('saas') || t.has('b2b') || t.has('software') || t.has('tech-sales');
}

function isInsuranceScenario(tags: string[]): boolean {
  return tagSet(tags).has('insurance');
}

function isFinanceScenario(tags: string[]): boolean {
  const t = tagSet(tags);
  return (
    t.has('fintech') ||
    t.has('banking') ||
    t.has('finance') ||
    t.has('wealth') ||
    t.has('lending')
  );
}

function isHealthcareScenario(tags: string[]): boolean {
  const t = tagSet(tags);
  return (
    t.has('healthcare') ||
    t.has('healthcare-it') ||
    t.has('medical') ||
    t.has('hospital') ||
    t.has('provider') ||
    t.has('payer')
  );
}

function isRetailScenario(tags: string[]): boolean {
  const t = tagSet(tags);
  return t.has('retail') || t.has('ecommerce') || t.has('consumer-goods') || t.has('store');
}

function isRecruitingScenario(tags: string[]): boolean {
  const t = tagSet(tags);
  return t.has('recruiting') || t.has('staffing') || t.has('talent') || t.has('hr-tech');
}

/** Dealership / OEM retail scenarios (tags from `automobile_scenarios.py`). */
export function isAutomobileScenario(tags: string[]): boolean {
  const t = tagSet(tags);
  return (
    t.has('automobile') ||
    t.has('automotive') ||
    t.has('dealership') ||
    t.has('fleet') ||
    (t.has('b2b') && (t.has('fleet') || t.has('automobile')))
  );
}

export const TRAINING_HUB_CATEGORIES: TrainingHubCategory[] = [
  {
    id: 'automobile',
    label: 'Automobile',
    description:
      'Dealership retail: showroom, digital leads, trade ins, EV, lease, fleet, shopper archetypes.',
    iconId: 'car',
    scenarioBelongs: isAutomobileScenario,
    subcategories: [
      {
        id: 'auto-showroom',
        label: 'Showroom and walk ins',
        description: 'First time buyers and lot conversations',
        matchTags: ['walk-in', 'first-time'],
      },
      {
        id: 'auto-shopper-archetypes',
        label: 'Shopper archetypes and stalls',
        description:
          'Payment-first buyers, TikTok researchers, browsers, cross-shops, spouse stalls, family safety',
        matchTags: [
          'payment-focus',
          'research-savvy',
          'just-looking',
          'cross-shop',
          'spouse-stall',
          'family-safety',
        ],
      },
      {
        id: 'auto-digital',
        label: 'Digital and phone leads',
        description: 'Internet leads, appointment set, and get them inside phone ups',
        matchTags: ['internet-lead', 'outbound', 'appointment', 'phone'],
      },
      {
        id: 'auto-trade',
        label: 'Trade in and objections',
        description: 'Appraisal pushback and competitive shopping',
        // Avoid "objections" alone — that string is also a DNA focus id.
        matchTags: ['trade-in', 'appraisal'],
      },
      {
        id: 'auto-ev',
        label: 'EV and electrification',
        description: 'Range, charging, and EV consultative selling',
        matchTags: ['ev', 'consultative'],
      },
      {
        id: 'auto-lease',
        label: 'Lease and retention',
        description: 'Payment buyers, end of term, loyalty',
        matchTags: ['lease', 'retention'],
      },
      {
        id: 'auto-fleet',
        label: 'Fleet and B2B',
        description: 'Commercial accounts and volume buyers',
        matchTags: ['fleet', 'b2b'],
      },
    ],
  },
  {
    id: 'real-estate',
    label: 'Real estate',
    description: 'Residential and commercial client conversations.',
    iconId: 'building',
    scenarioBelongs: isRealEstateIndustryScenario,
    subcategories: [
      {
        id: 'residential-agents',
        label: 'Residential agents',
        description: 'Listings, buyers, sellers, and leads (non investor, non commercial)',
        matchPredicate: (tags) => {
          const t = tagSet(tags);
          return (
            !matchesCommercialLeasingTags(tags) &&
            !matchesWholesalerTags(tags) &&
            !t.has('investor') &&
            !t.has('real-estate-finance')
          );
        },
      },
      {
        id: 'commercial-agents',
        label: 'Commercial agents',
        description: 'Office, retail, and industrial client work',
        matchTags: ['commercial', 'commercial-re', 'commercial-leasing', 'office-leasing'],
      },
      {
        id: 'wholesaler',
        label: 'Wholesaler',
        description: 'Assignments, distressed deals, and off market pipelines',
        matchTags: [
          'wholesaler',
          'wholesale',
          'assignment',
          'contract-assignment',
          'distressed',
          'off-market',
        ],
      },
      {
        id: 'investor',
        label: 'Investor',
        description: 'Investor buyers, landlords, and portfolio clients',
        matchTags: ['investor'],
      },
      {
        id: 'real-estate-finance',
        label: 'Real estate finance',
        description: 'Mortgages, refi, rate locks, bridge loans, and capital strategy with clients',
        matchTags: ['real-estate-finance'],
      },
    ],
  },
  {
    id: 'saas',
    label: 'SaaS and B2B',
    description: 'Software buying cycles and enterprise deals.',
    iconId: 'cpu',
    scenarioBelongs: isSaasScenario,
    subcategories: [
      {
        id: 'saas-discovery',
        label: 'Discovery and demo',
        description: 'Qualification, discovery calls, and demos',
        matchTags: ['discovery', 'demo', 'qualification'],
      },
      {
        id: 'saas-pricing',
        label: 'Pricing and procurement',
        description: 'ROI, security review, and legal',
        // Avoid sole reliance on "pricing" — that string is also a DNA focus id.
        matchTags: ['procurement', 'contract', 'security'],
      },
      {
        id: 'saas-renewal',
        label: 'Renewal and expansion',
        description: 'Upsell, renewals, and multi year deals',
        matchTags: ['renewal', 'expansion', 'upsell'],
      },
    ],
  },
  {
    id: 'insurance',
    label: 'Insurance',
    description: 'Policies, claims, and renewals.',
    iconId: 'shield',
    scenarioBelongs: isInsuranceScenario,
    subcategories: [
      {
        id: 'ins-claims',
        label: 'Claims and service',
        description: 'Claims handling and service recovery',
        matchTags: ['claims', 'adjuster', 'service'],
      },
      {
        id: 'ins-new',
        label: 'New business',
        description: 'Quoting and underwriting conversations',
        matchTags: ['new-business', 'underwriting', 'quote'],
      },
      {
        id: 'ins-renewal',
        label: 'Renewals',
        description: 'Retention and repricing',
        matchTags: ['renewal', 'retention'],
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    description: 'Banking, lending, and wealth.',
    iconId: 'landmark',
    scenarioBelongs: isFinanceScenario,
    subcategories: [
      {
        id: 'fin-lending',
        label: 'Lending',
        description: 'Loans, credit, and mortgages',
        matchTags: ['lending', 'loan', 'mortgage', 'credit'],
      },
      {
        id: 'fin-wealth',
        label: 'Wealth and investments',
        description: 'Advisory and portfolio discussions',
        matchTags: ['wealth', 'investing', 'portfolio', 'advisory'],
      },
      {
        id: 'fin-business',
        label: 'Business banking',
        description: 'Treasury, SMB, and commercial banking',
        matchTags: ['treasury', 'commercial-banking', 'smb-banking'],
      },
    ],
  },
  {
    id: 'healthcare',
    label: 'Healthcare',
    description: 'Providers, payers, and life sciences.',
    iconId: 'heart',
    scenarioBelongs: isHealthcareScenario,
    subcategories: [
      {
        id: 'hc-provider',
        label: 'Provider sales',
        description: 'Hospitals, clinics, and digital health',
        matchTags: ['provider', 'hospital', 'clinic', 'ehr'],
      },
      {
        id: 'hc-payer',
        label: 'Payer and benefits',
        description: 'Plans, employers, and benefits leaders',
        matchTags: ['payer', 'benefits', 'employer'],
      },
      {
        id: 'hc-lifesci',
        label: 'Life sciences',
        description: 'Pharma, devices, and research',
        matchTags: ['pharma', 'medical-device', 'life-sciences'],
      },
    ],
  },
  {
    id: 'retail',
    label: 'Retail',
    description: 'Stores, wholesale, and ecommerce.',
    iconId: 'store',
    scenarioBelongs: isRetailScenario,
    subcategories: [
      {
        id: 'retail-store',
        label: 'Store and field',
        description: 'In store and regional conversations',
        matchTags: ['store', 'field', 'merchandising'],
      },
      {
        id: 'retail-wholesale',
        label: 'B2B wholesale',
        description: 'Distributors and bulk buyers',
        matchTags: ['wholesale', 'distribution', 'b2b-retail'],
      },
      {
        id: 'retail-ecom',
        label: 'Ecommerce',
        description: 'Online growth and marketplace',
        matchTags: ['ecommerce', 'marketplace', 'dtc'],
      },
    ],
  },
  {
    id: 'recruiting',
    label: 'Recruiting',
    description: 'Candidates, hiring managers, and contracts.',
    iconId: 'users',
    scenarioBelongs: isRecruitingScenario,
    subcategories: [
      {
        id: 'rec-candidate',
        label: 'Candidate outreach',
        description: 'Sourcing and nurturing talent',
        matchTags: ['candidate', 'sourcing', 'outreach'],
      },
      {
        id: 'rec-hm',
        label: 'Hiring manager',
        description: 'Client and HM relationships',
        matchTags: ['hiring-manager', 'client', 'req'],
      },
      {
        id: 'rec-contract',
        label: 'Contracts and terms',
        description: 'Fees, retainers, and MSAs',
        matchTags: ['retainer', 'contract', 'fee'],
      },
    ],
  },
];

export function filterScenariosByCategory(
  scenarios: PlaygroundScenario[],
  category: TrainingHubCategory
): PlaygroundScenario[] {
  return scenarios.filter((s) => category.scenarioBelongs(s.tags || []));
}

export function filterScenariosBySubcategory(
  inCategory: PlaygroundScenario[],
  sub: TrainingHubSubcategory
): PlaygroundScenario[] {
  if (sub.matchPredicate) {
    return inCategory.filter((s) => sub.matchPredicate!(s.tags || []));
  }
  if (sub.matchAll) return inCategory;
  const tags = sub.matchTags || [];
  if (tags.length === 0) return inCategory;
  return inCategory.filter((s) => {
    const t = tagSet(s.tags || []);
    return tags.some((m) => t.has(m.toLowerCase()));
  });
}

export function countForCategory(
  scenarios: PlaygroundScenario[],
  category: TrainingHubCategory
): number {
  return filterScenariosByCategory(scenarios, category).length;
}
