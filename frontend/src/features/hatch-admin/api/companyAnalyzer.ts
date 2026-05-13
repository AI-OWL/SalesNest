/**
 * AI Company Analyzer API Client
 *
 * analyzeCompany uses api.post() (JSON)
 * extractDocument uses raw fetch() with FormData (multipart)
 */

import { api, getAuthToken } from '@/lib/api/authFetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// --- Types ---

export interface AnalyzeCompanyInput {
  company_name: string;
  website_url?: string;
  product_description?: string;
  value_proposition?: string;
  document_text?: string;
}

export interface AnalyzeCompanyResult {
  industry: string;
  company_description: string;
  icp_description: string;
  prospect_roles: string[];
  prospect_company_size_range: string;
  sales_methodology: string;
  common_objections: string[];
  core_value_proposition: string;
  website_scraped: boolean;
  sources_used: string[];
  analyst_snapshot?: string;
  competitive_context?: string;
  market_signals?: string;
  org_culture_ethics?: string;
  gaps_and_risks?: string;
}

export interface ExtractDocumentResult {
  text: string;
  char_count: number;
  source_type: string;
}

// --- API Functions ---

export async function analyzeCompany(data: AnalyzeCompanyInput) {
  return api.post<AnalyzeCompanyResult>(
    '/api/hatch/admin/analyze-company',
    data
  );
}

export async function extractDocument(
  file: File
): Promise<{ data: ExtractDocumentResult | null; error: string | null; status: number }> {
  const token = await getAuthToken();
  if (!token) {
    return { data: null, error: 'Not authenticated', status: 401 };
  }

  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_URL}/api/hatch/admin/extract-document`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const message =
        (errorBody as Record<string, string>).detail ||
        (errorBody as Record<string, string>).message ||
        `Upload failed (${response.status})`;
      return { data: null, error: message, status: response.status };
    }

    const data = await response.json();
    return { data: data as ExtractDocumentResult, error: null, status: response.status };
  } catch (e) {
    return {
      data: null,
      error: e instanceof Error ? e.message : 'Upload failed',
      status: 0,
    };
  }
}
