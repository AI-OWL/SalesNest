'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface CompanyBasicsStepProps {
  companyName: string;
  websiteUrl: string;
  onCompanyNameChange: (value: string) => void;
  onWebsiteUrlChange: (value: string) => void;
}

export function CompanyBasicsStep({
  companyName,
  websiteUrl,
  onCompanyNameChange,
  onWebsiteUrlChange,
}: CompanyBasicsStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="company_name">Company Name *</Label>
        <Input
          id="company_name"
          value={companyName}
          onChange={(e) => onCompanyNameChange(e.target.value)}
          placeholder="Your company name"
          autoFocus
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="website_url">Website URL</Label>
        <Input
          id="website_url"
          value={websiteUrl}
          onChange={(e) => onWebsiteUrlChange(e.target.value)}
          placeholder="https://yourcompany.com"
        />
        <p className="text-xs text-muted-foreground">
          Adding your website helps AI build a more accurate profile.
        </p>
      </div>
    </div>
  );
}
