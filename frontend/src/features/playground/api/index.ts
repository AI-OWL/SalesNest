/**
 * Playground API Client
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

function formatFastApiDetail(detail: unknown, fallback: string): string {
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => (item && typeof item === 'object' && 'msg' in item ? String((item as { msg: string }).msg) : ''))
      .filter(Boolean);
    if (parts.length) return parts.join('; ');
  }
  return fallback;
}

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
  /** First line the prospect may lead with (catalog scenarios). */
  opening_line?: string | null;
  situation_brief?: string | null;
  /** `predefined` = Training Hub catalog (slug id). `assigned` = assigned to this rep. */
  source?: string | null;
  /** Admin team scenarios: how many reps are assigned (0 = unassigned). */
  assignee_count?: number;
  completed?: boolean;
  best_score?: number | null;
  focus_ids?: string[];
}

export interface PlaygroundFocusArea {
  id: string;
  label: string;
  needles: string[];
}

export interface PlaygroundScenariosResponse {
  scenarios: PlaygroundScenario[];
  has_company_dna: boolean;
  /** Training Hub vertical slug (e.g. automobile, real-estate) from org profile/DNA. */
  hub_id?: string | null;
  focus_areas?: PlaygroundFocusArea[];
}

export interface PlaygroundStartResponse {
  session_id: string;
  persona_name: string;
}

const SCENARIOS_GET_TIMEOUT_MS = 30_000;
const SCENARIOS_GENERATE_TIMEOUT_MS = 120_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Request timed out. Please try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getPlaygroundScenarios(
  token: string
): Promise<PlaygroundScenariosResponse> {
  const response = await fetchWithTimeout(
    `${API_URL}/api/playground/scenarios`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    SCENARIOS_GET_TIMEOUT_MS,
  );
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(formatFastApiDetail(errBody.detail, 'Failed to fetch playground scenarios'));
  }
  return response.json();
}

export async function generatePlaygroundScenarios(
  token: string
): Promise<PlaygroundScenariosResponse> {
  const response = await fetchWithTimeout(
    `${API_URL}/api/playground/scenarios/generate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    SCENARIOS_GENERATE_TIMEOUT_MS,
  );
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(formatFastApiDetail(errBody.detail, 'Failed to generate scenarios'));
  }
  return response.json();
}

import type { PlaygroundConfirmedScenario } from '@/features/training/api/playgroundScenarioDraft';

export type CallDifficulty = 'easy' | 'medium' | 'hard' | 'hardcore';
export type CustomerPersonality =
  | 'kind'
  | 'generic'
  | 'introvert'
  | 'aggressive'
  | 'analytical'
  | 'skeptical'
  | 'time_pressed'
  | 'price_sensitive';
export type CustomerGender = 'female' | 'male' | 'neutral';
export type CustomerMood =
  | 'calm'
  | 'annoyed'
  | 'rushed'
  | 'distracted'
  | 'guarded'
  | 'curious'
  | 'stressed';
export type CallSituation =
  | 'at_work'
  | 'driving'
  | 'rushed'
  | 'at_home'
  | 'gym'
  | 'quiet'
  | 'coffee_shop'
  | 'airport';
export type CallAmbientMode = CallSituation | 'office' | 'home' | 'cafe';
export type CallScope = 'full_call' | 'direct_scenario';

export interface ScenarioCallSetup {
  scenario_id: string;
  difficulty: CallDifficulty;
  customer_personality: CustomerPersonality;
  customer_gender: CustomerGender;
  customer_mood: CustomerMood;
  situation: CallSituation;
  ambient_setting: CallAmbientMode;
  call_scope: CallScope;
  call_direction: 'inbound' | 'outbound';
  ambient_enabled: boolean;
  ambient_layers: string[];
  ringtone_enabled: boolean;
}

export async function startPlaygroundSession(
  data: {
    scenario_id?: string;
    custom_prompt?: string;
    confirmed_scenario?: PlaygroundConfirmedScenario;
    call_direction?: 'inbound' | 'outbound';
    training_case?: 'worst_case' | 'typical' | 'best_case';
    difficulty?: CallDifficulty;
    customer_personality?: CustomerPersonality;
    customer_gender?: CustomerGender;
    customer_mood?: CustomerMood;
    situation?: CallSituation;
    ambient_setting?: CallAmbientMode;
    ambient_enabled?: boolean;
    ambient_layers?: string[];
    ringtone_enabled?: boolean;
    call_scope?: CallScope;
    call_setup?: ScenarioCallSetup;
    /** Buyer Bots call type the session is framed as. */
    call_type?: string;
    /** DNA focus chip id from Training Hub (objections, pricing, etc.) */
    dna_focus_id?: string;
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
    const errBody = await response.json().catch(() => ({}));
    throw new Error(formatFastApiDetail(errBody.detail, 'Failed to start session'));
  }
  return response.json();
}
