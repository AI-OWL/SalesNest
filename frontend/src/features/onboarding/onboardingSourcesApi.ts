/**
 * Onboarding source APIs — no admin org required (anonymous onboarding OK).
 * Scrapes primary + extra URLs, extracts documents, runs enrichment LLM.
 */

import { api } from '@/lib/api/authFetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export type ScrapedUrlExcerpt = {
  url: string;
  excerpt: string;
  char_count: number;
  is_primary?: boolean;
};

export type OnboardingAnalyzeSourcesInput = {
  company_name: string;
  website_url?: string;
  additional_urls?: string[];
  product_description?: string;
  value_proposition?: string;
  document_text?: string;
};

export type OnboardingAnalyzeSourcesResult = {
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
  scraped_url_excerpts?: ScrapedUrlExcerpt[];
};

export type OnboardingExtractDocumentResult = {
  text: string;
  char_count: number;
  source_type: string;
};

export async function analyzeOnboardingCompany(data: OnboardingAnalyzeSourcesInput) {
  return api.post<OnboardingAnalyzeSourcesResult>('/api/onboarding/analyze-sources', data, {
    skipAuth: true,
  });
}

export async function extractOnboardingDocument(
  file: File,
): Promise<{ data: OnboardingExtractDocumentResult | null; error: string | null; status: number }> {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_URL}/api/onboarding/extract-document`, {
      method: 'POST',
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

    const data = (await response.json()) as OnboardingExtractDocumentResult;
    return { data, error: null, status: response.status };
  } catch (e) {
    return {
      data: null,
      error: e instanceof Error ? e.message : 'Upload failed',
      status: 0,
    };
  }
}
