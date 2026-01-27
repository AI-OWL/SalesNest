'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import { InsightsDisplay } from '@/features/hatch-admin/components/InsightsDisplay';
import type { CompanyDnaInput } from '@/features/hatch-admin/api';

const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];
const PROSPECT_SIZES = ['1-10', '11-50', '51-200', '201-1000', '1001-5000', '5000+'];
const METHODOLOGIES = ['MEDDIC', 'Challenger Sale', 'SPIN Selling', 'Sandler', 'Solution Selling', 'Custom'];

export default function CompanyDnaPage() {
  const router = useRouter();
  const {
    companyDna,
    loading,
    saving,
    generatingInsights,
    error,
    fetchCompanyDna,
    saveCompanyDna,
    generateInsights,
    clearError,
  } = useHatchAdminStore();

  const [form, setForm] = useState<CompanyDnaInput>({
    company_name: '',
    industry: '',
    company_size: '',
    company_one_pager: '',
    company_description: '',
    company_website: '',
    prospect_roles: [],
    icp_description: '',
    prospect_company_size_range: '',
    sales_methodology: '',
  });

  useEffect(() => {
    fetchCompanyDna();
  }, [fetchCompanyDna]);

  // Populate form when data loads
  useEffect(() => {
    if (companyDna) {
      setForm({
        company_name: companyDna.company_name || '',
        industry: companyDna.industry || '',
        company_size: companyDna.company_size || '',
        company_one_pager: companyDna.company_one_pager || '',
        company_description: companyDna.company_description || '',
        company_website: companyDna.company_website || '',
        prospect_roles: companyDna.prospect_roles || [],
        icp_description: companyDna.icp_description || '',
        prospect_company_size_range: companyDna.prospect_company_size_range || '',
        sales_methodology: companyDna.sales_methodology || '',
      });
    }
  }, [companyDna]);

  const updateField = (field: keyof CompanyDnaInput, value: string | string[]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    clearError();
    if (!form.company_name.trim()) return;
    const success = await saveCompanyDna(form);
    if (success) {
      router.push('/hatch/admin/sales-outcomes');
    }
  };

  const handleGenerateInsights = async () => {
    clearError();
    await generateInsights();
  };

  if (loading && !companyDna) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Company DNA</h1>
        <p className="text-muted-foreground mt-1">
          Define your company identity, ICP, and sales approach.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Company Info Section */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Company Info</h2>

        <div className="space-y-2">
          <Label htmlFor="company_name">Company Name *</Label>
          <Input
            id="company_name"
            value={form.company_name}
            onChange={(e) => updateField('company_name', e.target.value)}
            placeholder="Your company name"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="industry">Industry</Label>
            <Input
              id="industry"
              value={form.industry || ''}
              onChange={(e) => updateField('industry', e.target.value)}
              placeholder="e.g., SaaS, Healthcare, Finance"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company_size">Company Size</Label>
            <select
              id="company_size"
              value={form.company_size || ''}
              onChange={(e) => updateField('company_size', e.target.value)}
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select size</option>
              {COMPANY_SIZES.map((s) => (
                <option key={s} value={s}>{s} employees</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="company_website">Website</Label>
          <Input
            id="company_website"
            value={form.company_website || ''}
            onChange={(e) => updateField('company_website', e.target.value)}
            placeholder="https://yourcompany.com"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="company_description">Company Description</Label>
          <textarea
            id="company_description"
            value={form.company_description || ''}
            onChange={(e) => updateField('company_description', e.target.value)}
            placeholder="Briefly describe what your company does..."
            rows={3}
            className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="company_one_pager">Company One-Pager</Label>
          <textarea
            id="company_one_pager"
            value={form.company_one_pager || ''}
            onChange={(e) => updateField('company_one_pager', e.target.value)}
            placeholder="Paste your company's one-pager or elevator pitch..."
            rows={4}
            className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </section>

      {/* Target Buyer Section */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Target Buyer</h2>

        <div className="space-y-2">
          <Label>Prospect Roles</Label>
          <DynamicListInput
            items={form.prospect_roles || []}
            onChange={(roles) => updateField('prospect_roles', roles)}
            placeholder="Add a role (e.g., CTO, VP Sales)..."
            maxItems={10}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="icp_description">ICP Description</Label>
          <textarea
            id="icp_description"
            value={form.icp_description || ''}
            onChange={(e) => updateField('icp_description', e.target.value)}
            placeholder="Describe your ideal customer profile..."
            rows={3}
            className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="prospect_company_size_range">Target Company Size</Label>
          <select
            id="prospect_company_size_range"
            value={form.prospect_company_size_range || ''}
            onChange={(e) => updateField('prospect_company_size_range', e.target.value)}
            className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="">Select target size</option>
            {PROSPECT_SIZES.map((s) => (
              <option key={s} value={s}>{s} employees</option>
            ))}
          </select>
        </div>
      </section>

      {/* Sales Approach Section */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Sales Approach</h2>

        <div className="space-y-2">
          <Label htmlFor="sales_methodology">Sales Methodology</Label>
          <select
            id="sales_methodology"
            value={form.sales_methodology || ''}
            onChange={(e) => updateField('sales_methodology', e.target.value)}
            className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="">Select methodology</option>
            {METHODOLOGIES.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      </section>

      {/* AI Insights Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">AI Insights</h2>
          <Button
            variant="outline"
            onClick={handleGenerateInsights}
            disabled={generatingInsights || !companyDna}
          >
            {generatingInsights ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4 mr-2" />
            )}
            {generatingInsights ? 'Generating...' : 'Generate Insights'}
          </Button>
        </div>

        {!companyDna && (
          <p className="text-sm text-muted-foreground">
            Save your Company DNA first, then generate AI insights.
          </p>
        )}

        <InsightsDisplay
          objections={companyDna?.ai_generated_objections || null}
          insights={companyDna?.ai_insights || null}
        />
      </section>

      {/* Actions */}
      <div className="flex gap-3 pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving || !form.company_name.trim()}>
          {saving ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : null}
          {saving ? 'Saving...' : 'Save & Continue'}
        </Button>
        <Button variant="outline" onClick={() => router.push('/hatch/admin')}>
          Back to Dashboard
        </Button>
      </div>
    </div>
  );
}
