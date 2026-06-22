import type { CRMProvider } from '@/types'

export type CrmProviderMeta = {
  label: string
  initials: string
  logoColor: string
  logoBg: string
  logoBorder: string
  accentWrap: string
}

export const CRM_PROVIDER_META: Record<CRMProvider, CrmProviderMeta> = {
  hubspot: {
    label: 'HubSpot',
    initials: 'HS',
    logoColor: '#ff8a50',
    logoBg: 'color-mix(in oklab, rgb(232 96 28) 14%, var(--s3))',
    logoBorder: 'color-mix(in oklab, rgb(232 96 28) 28%, transparent)',
    accentWrap: 'bg-[color:color-mix(in_oklab,#e8601c_16%,var(--s3))]',
  },
  salesforce: {
    label: 'Salesforce',
    initials: 'SF',
    logoColor: '#38bdf8',
    logoBg: 'color-mix(in oklab, rgb(0 161 224) 14%, var(--s3))',
    logoBorder: 'color-mix(in oklab, rgb(0 161 224) 28%, transparent)',
    accentWrap: 'bg-[color:color-mix(in_oklab,#00a1e0_16%,var(--s3))]',
  },
  followupboss: {
    label: 'Follow Up Boss',
    initials: 'FU',
    logoColor: '#f87171',
    logoBg: 'color-mix(in oklab, rgb(180 35 24) 14%, var(--s3))',
    logoBorder: 'color-mix(in oklab, rgb(180 35 24) 28%, transparent)',
    accentWrap: 'bg-[color:color-mix(in_oklab,#b42318_14%,var(--s3))]',
  },
}

export function crmProviderMeta(id: CRMProvider): CrmProviderMeta {
  return CRM_PROVIDER_META[id]
}
