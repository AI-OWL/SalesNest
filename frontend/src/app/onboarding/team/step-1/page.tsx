'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const INDUSTRIES = [
  'SaaS',
  'Real Estate',
  'Healthcare',
  'Finance',
  'Staffing',
  'Ecommerce',
  'Automotive',
  'Insurance',
  'Consulting',
  'Other',
];

export default function TeamStep1Page() {
  const router = useRouter();
  const {
    organizationName,
    setOrganizationName,
    industry,
    setIndustry,
  } = useOnboardingStore();

  const [customIndustry, setCustomIndustry] = useState('');

  const selectedIndustry = useMemo(() => {
    if (!industry) return '';
    return INDUSTRIES.includes(industry) ? industry : 'Other';
  }, [industry]);

  useEffect(() => {
    if (selectedIndustry === 'Other' && industry !== 'Other') {
      setCustomIndustry(industry);
      return;
    }
    if (selectedIndustry !== 'Other') {
      setCustomIndustry('');
    }
  }, [industry, selectedIndustry]);

  const canContinue =
    organizationName.trim().length >= 2 &&
    selectedIndustry !== '' &&
    (selectedIndustry !== 'Other' || customIndustry.trim().length >= 2);

  function handleContinue() {
    if (selectedIndustry === 'Other') {
      setIndustry(customIndustry.trim());
    }
    router.push('/onboarding/team/step-2');
  }

  return (
    <OnboardingStepWrapper>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-foreground">
            Tell us about your company
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            We'll use this to customize your experience.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-foreground mb-1.5 block">
              Company Name
            </label>
            <Input
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="Acme Inc."
            />
          </div>

          <div>
            <label className="text-sm font-medium text-foreground mb-1.5 block">
              Industry
            </label>
            <Select
              value={selectedIndustry}
              onValueChange={(value) => {
                if (value === 'Other') {
                  setIndustry('Other');
                  return;
                }
                setIndustry(value);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select your industry" />
              </SelectTrigger>
              <SelectContent>
                {INDUSTRIES.map((ind) => (
                  <SelectItem key={ind} value={ind}>
                    {ind}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selectedIndustry === 'Other' && (
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">
                Describe your industry
              </label>
              <Input
                value={customIndustry}
                onChange={(e) => setCustomIndustry(e.target.value)}
                placeholder="e.g. Logistics, Manufacturing"
              />
            </div>
          )}
        </div>

        <Button
          onClick={handleContinue}
          disabled={!canContinue}
          className="w-full shadow-btn-3d transition-colors duration-100 hover:bg-primary-hover active:shadow-btn-3d-active active:translate-y-[3px]"
          size="lg"
        >
          Continue
        </Button>
      </div>
    </OnboardingStepWrapper>
  );
}
