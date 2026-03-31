/**
 * Playground API Client
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export interface PlaygroundScenario {
  id: string;
  title: string;
  description: string | null;
  difficulty: string;
  tags: string[];
  persona_name: string;
  persona_disc_type: string | null;
  sort_order: number;
  created_at: string;
  /** Typical voice session length (predefined hub scenarios). */
  estimated_duration_minutes?: number | null;
}

export interface PlaygroundScenariosResponse {
  scenarios: PlaygroundScenario[];
  has_company_dna: boolean;
}

export interface PlaygroundStartResponse {
  session_id: string;
  persona_name: string;
}

export async function getPlaygroundScenarios(
  token: string
): Promise<PlaygroundScenariosResponse> {
  const response = await fetch(`${API_URL}/api/playground/scenarios`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    throw new Error('Failed to fetch playground scenarios');
  }
  return response.json();
}

export async function generatePlaygroundScenarios(
  token: string
): Promise<PlaygroundScenariosResponse> {
  const response = await fetch(`${API_URL}/api/playground/scenarios/generate`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    throw new Error('Failed to generate scenarios');
  }
  return response.json();
}

export async function startPlaygroundSession(
  data: {
    scenario_id?: string;
    custom_prompt?: string;
    call_direction?: 'inbound' | 'outbound';
    training_case?: 'worst_case' | 'typical' | 'best_case';
  },
  token: string
): Promise<PlaygroundStartResponse> {
  const response = await fetch(`${API_URL}/api/playground/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Failed to start session' }));
    throw new Error(err.detail || 'Failed to start session');
  }
  return response.json();
}
