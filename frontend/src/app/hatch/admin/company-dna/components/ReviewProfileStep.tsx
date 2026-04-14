'use client';

import {
  AlertTriangle,
  Globe,
  FileText,
  MessageSquare,
  Sparkles,
  Building2,
  Target,
  Lightbulb,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import type { AnalyzeCompanyResult } from '@/features/hatch-admin/api/companyAnalyzer';
import {
  buildCustomMethodology,
  CUSTOM_METHODOLOGY_MIN_LENGTH,
  getCustomMethodologyDetail,
  getMethodologySelectValue,
  METHODOLOGY_OPTION_LABELS,
  METHODOLOGY_SELECT_VALUES,
} from '@/features/hatch-admin/lib/salesMethodology';

const PROSPECT_SIZES = ['1-10', '11-50', '51-200', '201-1000', '1001-5000', '5000+'];

interface ReviewProfileStepProps {
  analysis: AnalyzeCompanyResult;
  onFieldChange: <K extends keyof AnalyzeCompanyResult>(
    field: K,
    value: AnalyzeCompanyResult[K]
  ) => void;
}

export function ReviewProfileStep({
  analysis,
  onFieldChange,
}: ReviewProfileStepProps) {
  return (
    <div className="space-y-6">
      {/* Sources indicator */}
      <div className="flex flex-wrap gap-2 mb-2">
        {analysis.sources_used.map((source) => (
          <span
            key={source}
            className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary"
          >
            {source === 'website' && <Globe className="h-3 w-3" />}
            {source === 'product_description' && <FileText className="h-3 w-3" />}
            {source === 'value_proposition' && <MessageSquare className="h-3 w-3" />}
            {source === 'uploaded_document' && <FileText className="h-3 w-3" />}
            {source.replace('_', ' ')}
          </span>
        ))}
        <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-accent-foreground">
          <Sparkles className="h-3 w-3" />
          AI-generated
        </span>
      </div>

      {/* Website scrape warning */}
      {!analysis.website_scraped && analysis.sources_used.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 p-3">
          <AlertTriangle className="h-4 w-4 text-warning mt-0.5 flex-shrink-0" />
          <p className="text-sm text-muted-foreground">
            Website couldn&apos;t be analyzed. Profile was generated from your other inputs.
          </p>
        </div>
      )}

      {/* Section 1: Company Overview */}
      <section className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Building2 className="h-4 w-4 text-primary" />
          </div>
          <h3 className="text-base font-semibold">Company Overview</h3>
        </div>
        <div className="rounded-xl bg-card border border-border p-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="industry">Industry</Label>
            <Input
              id="industry"
              value={analysis.industry}
              onChange={(e) => onFieldChange('industry', e.target.value)}
              placeholder="e.g., SaaS, Healthcare, Finance"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company_description">Company Description</Label>
            <textarea
              id="company_description"
              value={analysis.company_description}
              onChange={(e) => onFieldChange('company_description', e.target.value)}
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Target Customer */}
      <section className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Target className="h-4 w-4 text-primary" />
          </div>
          <h3 className="text-base font-semibold">Target Customer</h3>
        </div>
        <div className="rounded-xl bg-card border border-border p-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="icp_description">Ideal Customer Profile</Label>
            <textarea
              id="icp_description"
              value={analysis.icp_description}
              onChange={(e) => onFieldChange('icp_description', e.target.value)}
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-2">
            <Label>Prospect Roles</Label>
            <DynamicListInput
              items={analysis.prospect_roles}
              onChange={(roles) => onFieldChange('prospect_roles', roles)}
              placeholder="Add a role (e.g., CTO, VP Sales)..."
              maxItems={10}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="prospect_company_size_range">Target Company Size</Label>
            <select
              id="prospect_company_size_range"
              value={analysis.prospect_company_size_range}
              onChange={(e) =>
                onFieldChange('prospect_company_size_range', e.target.value)
              }
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select target size</option>
              {PROSPECT_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} employees
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Section 3: Sales Strategy */}
      <section className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Lightbulb className="h-4 w-4 text-primary" />
          </div>
          <h3 className="text-base font-semibold">Sales Strategy</h3>
        </div>
        <div className="rounded-xl bg-card border border-border p-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sales_methodology">Sales Methodology</Label>
            <select
              id="sales_methodology"
              value={getMethodologySelectValue(analysis.sales_methodology)}
              onChange={(e) => {
                const v = e.target.value;
                onFieldChange('sales_methodology', v === 'Custom' ? 'Custom' : v);
              }}
              className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select methodology</option>
              {METHODOLOGY_SELECT_VALUES.map((m) => (
                <option key={m} value={m}>
                  {METHODOLOGY_OPTION_LABELS[m] ?? m}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              Use <span className="font-medium text-foreground">Custom / mixed</span> if your team combines
              techniques—then describe how below.
            </p>
            {getMethodologySelectValue(analysis.sales_methodology) === 'Custom' ? (
              <div className="space-y-2 pt-1">
                <Label htmlFor="sales_methodology_custom">Describe your approach</Label>
                <textarea
                  id="sales_methodology_custom"
                  value={getCustomMethodologyDetail(analysis.sales_methodology)}
                  onChange={(e) =>
                    onFieldChange('sales_methodology', buildCustomMethodology(e.target.value))
                  }
                  rows={4}
                  placeholder="e.g. SPIN for discovery, Challenger in demos, elements of Sandler on objections…"
                  className="flex min-h-[100px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <p className="text-xs text-muted-foreground">
                  At least {CUSTOM_METHODOLOGY_MIN_LENGTH} characters recommended before saving Company DNA.
                </p>
              </div>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="core_value_proposition">Value Proposition</Label>
            <textarea
              id="core_value_proposition"
              value={analysis.core_value_proposition}
              onChange={(e) =>
                onFieldChange('core_value_proposition', e.target.value)
              }
              rows={3}
              className="flex min-h-[80px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-2">
            <Label>Common Objections</Label>
            <DynamicListInput
              items={analysis.common_objections}
              onChange={(objections) => onFieldChange('common_objections', objections)}
              placeholder="Add an objection..."
              maxItems={15}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
