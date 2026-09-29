import type { CRMProvider } from '@/types'

export type ConnectGuideId = CRMProvider | 'gmail' | 'pipedrive' | 'zoho' | 'outreach'

export type CrmConnectGuide = {
  id: ConnectGuideId
  title: string
  summary: string
  steps: string[]
  whatSyncs: string[]
  tips?: string[]
  comingSoon?: boolean
}

const GUIDES: Record<ConnectGuideId, CrmConnectGuide> = {
  hubspot: {
    id: 'hubspot',
    title: 'Connect HubSpot',
    summary:
      'Use OAuth with a HubSpot admin account. SalesNest reads deals and contacts to pull pipeline stages, lost-deal reasons, and objection context into Company Information.',
    steps: [
      'Sign in to HubSpot with an account that can authorize apps (Super Admin or a user with App Marketplace access).',
      'On this page, click **+ Connect CRM** on the HubSpot card.',
      'When HubSpot opens, review the requested scopes (`crm.objects.contacts.read`, `crm.objects.deals.read`) and click **Connect app**.',
      'You will return to SalesNest automatically. The connect flow runs a first **deal sync** — wait for it to finish.',
      'Open **Settings** to set how many days of deal history to pull (not just 90 days), then run **Sync now** anytime to refresh.',
    ],
    whatSyncs: [
      'Open and closed deals with stages and amounts',
      'Lost-deal reasons mapped to objection drills',
      'Pipeline highlights for Company Information coaching context',
    ],
    tips: [
      'If sync returns zero deals, confirm closed/lost deals exist in HubSpot and that your portal granted deal read access.',
      'Stale sync warnings mean you should run **Sync now** so coaching uses fresh pipeline data.',
    ],
  },
  salesforce: {
    id: 'salesforce',
    title: 'Connect Salesforce',
    summary:
      'Authorize via Salesforce OAuth. SalesNest reads opportunities and related account context for stage-aware coaching and win/loss intelligence.',
    steps: [
      'Use a Salesforce user with permission to authorize connected apps (typically System Administrator or Integration User).',
      'Click **+ Connect CRM** on the Salesforce card.',
      'Log in on the Salesforce screen and approve access (`api`, `refresh_token`).',
      'After redirect, SalesNest starts the first **deal sync** — keep this tab open until complete.',
      'Use **Sync now** on the card to refresh opportunities and objections in Company Information.',
    ],
    whatSyncs: [
      'Opportunity stages, amounts, and close outcomes',
      'Account context for AE prep scenarios',
      'Lost reasons and competitive notes where available',
    ],
    tips: [
      'Sandbox orgs work the same way — connect the org your reps actually sell from.',
      'If OAuth fails, ask your Salesforce admin to allow the SalesNest connected app for your profile.',
    ],
  },
  followupboss: {
    id: 'followupboss',
    title: 'Connect Follow Up Boss',
    summary:
      'Follow Up Boss uses an API key instead of OAuth. Best for real-estate teams — syncs people and activity context (deal-style enrichment is limited compared to HubSpot/Salesforce).',
    steps: [
      'In Follow Up Boss, go to **Admin → Settings → API** and copy your API key (admin access required).',
      'On the Follow Up Boss card here, click **+ Connect CRM** — an API key field appears.',
      'Paste the key (format `fub-…`) and click **Submit key**.',
      'After a successful connection, run **Sync now** to pull contacts into SalesNest.',
      'Review Company Information onboarding steps to see FUB-sourced context alongside manual answers.',
    ],
    whatSyncs: [
      'Contacts and lead activity from Follow Up Boss',
      'Speed-to-lead and journey context for coaching prompts',
      'Team task patterns where available',
    ],
    tips: [
      'Treat the API key like a password — rotate it in FUB if it is ever exposed.',
      'For full pipeline + objection enrichment, HubSpot or Salesforce is recommended.',
    ],
  },
  gmail: {
    id: 'gmail',
    title: 'Gmail (coming soon)',
    summary: 'Gmail integration is on the roadmap. It will ingest thread tone and follow up patterns for coaching.',
    steps: [
      'This connector is not available yet.',
      'Use **Request an integration** at the bottom of this page to tell us your Gmail / Google Workspace setup.',
      'Until then, add email snippets manually under Company Information or connect HubSpot/Salesforce for deal context.',
    ],
    whatSyncs: ['Not available yet'],
    comingSoon: true,
  },
  pipedrive: {
    id: 'pipedrive',
    title: 'Pipedrive (coming soon)',
    summary: 'Pipedrive support is planned — deals, stages, and lost reasons for rep coaching.',
    steps: [
      'This connector is not available yet.',
      'Request Pipedrive via **Don\'t see your CRM?** so we can prioritize your workspace.',
      'Connect HubSpot or Salesforce today if you need pipeline sync in Company Information.',
    ],
    whatSyncs: ['Not available yet'],
    comingSoon: true,
  },
  zoho: {
    id: 'zoho',
    title: 'Zoho CRM (coming soon)',
    summary: 'Zoho CRM integration is planned for multi module sync across global teams.',
    steps: [
      'This connector is not available yet.',
      'Submit a request from this page with your Zoho edition and region.',
      'Use an available CRM connector in the meantime for DNA enrichment.',
    ],
    whatSyncs: ['Not available yet'],
    comingSoon: true,
  },
  outreach: {
    id: 'outreach',
    title: 'Outreach (coming soon)',
    summary: 'Outreach integration will bring sequences and reply patterns into outbound coaching.',
    steps: [
      'This connector is not available yet.',
      'Tell us you use Outreach via the integration request link below.',
      'Connect your CRM first — most teams pair Outreach with HubSpot or Salesforce.',
    ],
    whatSyncs: ['Not available yet'],
    comingSoon: true,
  },
}

export function getCrmConnectGuide(id: string): CrmConnectGuide | null {
  if (id in GUIDES) return GUIDES[id as ConnectGuideId]
  return null
}
