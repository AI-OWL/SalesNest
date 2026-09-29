import type { CRMProvider } from '@/types'

export type CrmDnaMappingRow = {
  id: string
  crmSource: string
  companyDnaTarget: string
  detail: string
}

export type CrmDnaMappingProfile = {
  title: string
  summary: string
  rows: CrmDnaMappingRow[]
}

const DEAL_CRM_ROWS: CrmDnaMappingRow[] = [
  {
    id: 'deals',
    crmSource: 'Open & closed deals / opportunities',
    companyDnaTarget: 'Pipeline intelligence',
    detail: 'Stages, amounts, and velocity inform coaching scenarios.',
  },
  {
    id: 'objections',
    crmSource: 'Lost-deal reasons & objection notes',
    companyDnaTarget: 'Objections profile',
    detail: 'Real loss reasons power objection drills and talk tracks.',
  },
  {
    id: 'competitors',
    crmSource: 'Competitive mentions on deals',
    companyDnaTarget: 'Competitors profile',
    detail: 'Who you lose to and why — surfaced in DNA cards.',
  },
  {
    id: 'cycle',
    crmSource: 'Close dates & stage history',
    companyDnaTarget: 'Sales cycle & deal size',
    detail: 'Typical cycle length and ACV shape program difficulty.',
  },
]

const PROFILES: Record<CRMProvider, CrmDnaMappingProfile> = {
  hubspot: {
    title: 'HubSpot → Company Information',
    summary:
      'Sync pulls HubSpot deals and lost-reason fields, then enriches Company Information for onboarding steps and Hatch coaching.',
    rows: DEAL_CRM_ROWS,
  },
  salesforce: {
    title: 'Salesforce → Company Information',
    summary:
      'Opportunities, stages, and loss reasons map into the same DNA surfaces — pipeline, objections, and competitive context.',
    rows: DEAL_CRM_ROWS.map((r) =>
      r.id === 'deals'
        ? {
            ...r,
            crmSource: 'Opportunities (open, won, lost)',
          }
        : r,
    ),
  },
  followupboss: {
    title: 'Follow Up Boss → Company Information',
    summary:
      'FUB sync focuses on people and activity. Full deal-level objection mining works best with HubSpot or Salesforce.',
    rows: [
      {
        id: 'contacts',
        crmSource: 'People & lead records',
        companyDnaTarget: 'Buyer context',
        detail: 'Names, sources, and journey data for role play setup.',
      },
      {
        id: 'activity',
        crmSource: 'Tasks, calls & follow-ups',
        companyDnaTarget: 'Speed-to-lead coaching',
        detail: 'Response patterns inform timing and persistence drills.',
      },
      {
        id: 'notes',
        crmSource: 'Conversation notes',
        companyDnaTarget: 'Talk-track hints',
        detail: 'Snippets can supplement manual DNA answers.',
      },
    ],
  },
}

export function getCrmDnaMappingProfile(provider: CRMProvider): CrmDnaMappingProfile {
  return PROFILES[provider]
}

export function crmMappingButtonLabel(provider: CRMProvider): string {
  if (provider === 'followupboss') return 'Contacts & activity'
  return 'Deals & objections'
}
