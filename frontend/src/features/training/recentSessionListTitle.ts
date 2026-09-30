/**
 * Primary label for a training session row — aligned with home dashboard and /sessions table.
 */

export interface RecentSessionTitleInput {
  lead_id?: string | null
  lead_display_name?: string | null
  lead_source?: string | null
  persona_name?: string | null
  metadata?: Record<string, unknown> | null
}

function trimStr(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

export function recentSessionListTitle(s: RecentSessionTitleInput): string {
  const meta = (s.metadata ?? {}) as Record<string, unknown>
  const scenarioTitle = trimStr(meta.scenario_title)
  const leadSource = trimStr(s.lead_source)
  const leadId = s.lead_id
  const isPlayground = meta.mode === 'playground' && !leadId
  const isAiPracticeLead = Boolean(leadId) && leadSource === 'ai_practice'
  const apiName = trimStr(s.lead_display_name)
  const persona = trimStr(s.persona_name)

  if (meta.mode === 'uploaded_call') {
    return scenarioTitle || 'Uploaded call'
  }
  if (isPlayground) {
    return scenarioTitle || persona || 'Hatch Practice Session'
  }
  if (isAiPracticeLead) {
    return scenarioTitle || apiName || persona || 'Hatch Practice Session'
  }
  if (leadId) {
    return apiName || persona || 'Lead session'
  }
  return scenarioTitle || persona || 'Hatch Practice Session'
}
