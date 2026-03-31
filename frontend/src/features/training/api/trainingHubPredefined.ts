/**
 * Predefined Training Hub scenarios (backend catalog) — Real estate library.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export interface PredefinedScenarioCard {
  id: string;
  title: string;
  focus_area: string;
  difficulty: string;
  card_description: string;
  tags: string[];
  estimated_duration_minutes: number;
}

export interface StartPredefinedSessionResponse {
  session_id: string;
  persona_id: string;
}

export async function fetchPredefinedScenarios(token: string): Promise<PredefinedScenarioCard[]> {
  const response = await fetch(`${API_URL}/api/training-hub/scenarios`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const detail = typeof err?.detail === 'string' ? err.detail : 'Failed to load predefined scenarios';
    throw new Error(detail);
  }
  return response.json();
}

export async function startPredefinedScenarioSession(
  scenarioId: string,
  token: string,
  userDisplayName?: string | null,
  callDirection: 'inbound' | 'outbound' = 'outbound',
  trainingCase: 'worst_case' | 'typical' | 'best_case' = 'typical'
): Promise<StartPredefinedSessionResponse> {
  const body: Record<string, string> = {
    call_direction: callDirection,
    training_case: trainingCase,
  };
  if (userDisplayName && userDisplayName.trim()) {
    body.user_display_name = userDisplayName.trim();
  }

  const response = await fetch(
    `${API_URL}/api/training-hub/scenarios/${encodeURIComponent(scenarioId)}/start-session`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const detail = typeof err?.detail === 'string' ? err.detail : 'Failed to start scenario session';
    throw new Error(detail);
  }
  return response.json();
}

/** Maps Training Hub Real estate subcategory id → API focus_area */
export const REAL_ESTATE_SUBCATEGORY_TO_FOCUS: Record<string, string> = {
  'residential-agents': 'residential',
  'commercial-agents': 'commercial',
  wholesaler: 'wholesaler',
  investor: 'investor',
  'real-estate-finance': 're_finance',
};

export function predefinedMatchesFocus(subcategoryId: string, card: PredefinedScenarioCard): boolean {
  const want = REAL_ESTATE_SUBCATEGORY_TO_FOCUS[subcategoryId];
  if (!want) return false;
  return card.focus_area === want;
}
