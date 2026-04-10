import type { Lead } from '@/types'

export interface LeadsLibraryInsights {
  /** Ready (research complete) count */
  readyCount: number
  /** Needs research or in flight */
  pipelineCount: number
  /** Failed enrichment */
  failedCount: number
  /** 0–100 */
  readinessPercent: number
  bullets: string[]
  /** Short CTA for the hero */
  primaryCta: string
  /** Sort key: prioritize practicing on ready leads not opened recently — we only have created_at */
  sortReadyForPractice: (a: Lead, b: Lead) => number
}

function isReal(l: Lead) {
  return (l.source as string) !== 'ai_practice'
}

export function buildLeadsLibraryInsights(leads: Lead[]): LeadsLibraryInsights {
  const real = leads.filter(isReal)
  const n = real.length
  const ready = real.filter((l) => l.enrichment_status === 'completed')
  const pending = real.filter(
    (l) =>
      l.enrichment_status === 'pending' ||
      l.enrichment_status === 'in_progress' ||
      (l.enrichment_status as string) === 'processing',
  )
  const failed = real.filter((l) => l.enrichment_status === 'failed')
  const readyCount = ready.length
  const failedCount = failed.length
  const pipelineCount = pending.length
  const readinessPercent = n > 0 ? Math.round((readyCount / n) * 100) : 0

  const bullets: string[] = []
  if (n === 0) {
    bullets.push('Import or add a lead — we’ll build a scouting report so your practice calls mirror a real buyer.')
  } else {
    if (readyCount > 0) {
      bullets.push(
        `${readyCount} contact${readyCount === 1 ? '' : 's'} ${readyCount === 1 ? 'is' : 'are'} research-ready — open the profile and run a voice session; scores show what to fix next.`,
      )
    }
    if (pipelineCount > 0) {
      bullets.push(
        `${pipelineCount} still ${pipelineCount === 1 ? 'needs' : 'need'} research — hit Play on the row or use Light/Deep in the toolbar to match how deep you want intel.`,
      )
    }
    if (failedCount > 0) {
      bullets.push(
        `${failedCount} research run${failedCount === 1 ? '' : 's'} failed — retry (try Deep once) or fix email/LinkedIn, then re-run.`,
      )
    }
    if (readinessPercent >= 70 && readyCount > 0) {
      bullets.push(
        'Strong pipeline coverage — rotate across companies and titles so you don’t over-practice one persona.',
      )
    } else if (readinessPercent < 40 && n >= 3) {
      bullets.push(
        'Push research completion above ~60% before heavy call volume — the playbook and objections get sharper with a full report.',
      )
    }
  }
  while (bullets.length > 4) bullets.pop()
  if (bullets.length === 0 && n > 0) {
    bullets.push('Select any row to see personality fit, objections, and a one-click path to practice.')
  }

  let primaryCta = 'Add your first lead'
  if (pending.length > 0) primaryCta = 'Finish research on pending leads'
  else if (readyCount > 0) primaryCta = 'Practice on a ready lead'
  else if (failed.length > 0) primaryCta = 'Retry failed research'
  else if (n > 0) primaryCta = 'Review your library'

  const sortReadyForPractice = (a: Lead, b: Lead) => {
    const score = (l: Lead) => {
      if (l.enrichment_status !== 'completed') return 0
      return 2 + new Date(l.updated_at || l.created_at).getTime() / 1e15
    }
    return score(b) - score(a)
  }

  return {
    readyCount,
    pipelineCount,
    failedCount,
    readinessPercent,
    bullets,
    primaryCta,
    sortReadyForPractice,
  }
}

export function leadRowInsight(lead: Lead): string {
  const company = lead.company_name?.trim()
  const title = lead.job_title?.trim()
  const who = title && company ? `${title} @ ${company}` : title || company || ''

  switch (lead.enrichment_status) {
    case 'completed':
      return who
        ? `Ready — tailor your opener to ${who}. Open for playbook, objections, and Start Call.`
        : 'Ready — open profile for playbook & personality fit, then Start Call when you’re set.'
    case 'in_progress':
      return company
        ? `Research in progress — we’re building intel on ${company}; playbook unlocks when done.`
        : 'Research in progress — scouting report unlocks playbook & tailored objections.'
    case 'pending':
      return who
        ? `Run research to unlock AI fit + objection map for ${who}.`
        : 'Run research to unlock AI playbook, personality read, and practice coaching.'
    case 'failed':
      return 'Research failed — fix email/LinkedIn or retry (try Deep) to regenerate the report.'
    default:
      return 'Start research to generate a scouting report and guided practice path.'
  }
}
