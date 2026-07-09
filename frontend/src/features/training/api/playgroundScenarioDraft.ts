/**
 * Playground scenario draft API — document upload + reviewed start.
 */

import { getAuthToken } from '@/lib/api/authFetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

function formatFastApiDetail(detail: unknown, fallback: string): string {
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) =>
        item && typeof item === 'object' && 'msg' in item ? String((item as { msg: string }).msg) : '',
      )
      .filter(Boolean);
    if (parts.length) return parts.join('; ');
  }
  return fallback;
}

export type PlaygroundScenarioDraft = {
  title: string;
  description: string | null;
  persona_name: string;
  persona_disc_type: string | null;
  difficulty: string;
  tags: string[];
  opening_line: string | null;
  situation_brief: string | null;
  objection_patterns: string[];
  user_notes: string | null;
  document_summary: string | null;
  practice_prompt: string;
  system_prompt: string | null;
  background: string | null;
  tone: string | null;
  gender: string | null;
  industry: string | null;
  source: string;
  filename: string | null;
};

export type PlaygroundConfirmedScenario = {
  title: string;
  description?: string | null;
  persona_name: string;
  persona_disc_type?: 'D' | 'I' | 'S' | 'C' | null;
  difficulty?: string;
  opening_line?: string | null;
  situation_brief?: string | null;
  objection_patterns?: string[];
  user_notes?: string | null;
  document_summary?: string | null;
  practice_prompt: string;
  system_prompt?: string | null;
  background?: string | null;
  tone?: string | null;
  gender?: string | null;
  industry?: string | null;
  source?: string | null;
};

export async function createPlaygroundScenarioDraft(input: {
  userPrompt?: string;
  file?: File | null;
}): Promise<PlaygroundScenarioDraft> {
  const token = await getAuthToken();
  if (!token) throw new Error('Not signed in');

  const form = new FormData();
  if (input.userPrompt?.trim()) form.append('user_prompt', input.userPrompt.trim());
  if (input.file) form.append('file', input.file);

  const response = await fetch(`${API_URL}/api/playground/scenarios/draft`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(formatFastApiDetail(errBody.detail, 'Failed to build scenario from document'));
  }

  return response.json() as Promise<PlaygroundScenarioDraft>;
}
