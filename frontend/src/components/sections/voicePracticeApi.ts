export type PracticeScenario = {
  id: string
  label: string
  summary: string
  buyer_name: string
  buyer_title: string
  gender: 'male' | 'female'
  hook: string
}

export type PracticeDomain = {
  id: string
  label: string
}

export type PracticeCatalog = {
  domains: PracticeDomain[]
}

export type ScenarioDraft = {
  draft_id: string
  domain_id: string
  domain_label: string
  scenarios: PracticeScenario[]
}

export type GatePreview = {
  email_code?: string
  phone_code?: string
}

export type GateResult = {
  lead_id: string
  email: string
  phone_e164: string
  expires_in_seconds: number
  email_delivered: boolean
  sms_delivered: boolean
  phone_channel?: 'firebase'
  delivery_note: string | null
  preview: GatePreview | null
}

export type PracticeAnalysis = {
  scores: {
    tonality: number
    pacing: number
    objection_handling: number
    talk_listen_ratio: number
    overall: number
  }
  strengths: string[]
  improvements: string[]
  what_happened: string
  coaching: {
    user_said: string
    better_approach: string
  } | null
}

export type VerifyResult = {
  verified: boolean
  session_token: string
  expires_in_seconds: number
  scenario_id: string
  buyer_name: string
}

export async function readApiError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown }
    if (typeof data.detail === 'string') return data.detail
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((item) => (item && typeof item === 'object' && 'msg' in item ? String(item.msg) : ''))
        .filter(Boolean)
        .join(' ')
    }
  } catch {
    /* non-JSON error body */
  }
  return 'Something went wrong. Try again.'
}

export function practiceHeaders(token?: string | null): HeadersInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['X-Practice-Session'] = token
  return headers
}
