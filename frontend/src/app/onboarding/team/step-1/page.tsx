'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingContainer } from '../../components/OnboardingContainer';
import { OnboardingProgress } from '../../components/OnboardingProgress';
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

  const canContinue =
    organizationName.trim().length >= 2 && industry !== '';

  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <OnboardingContainer>
        <OnboardingProgress step={1} totalSteps={5} pathLabel="Team Setup" />
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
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
              <Select value={industry} onValueChange={setIndustry}>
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
          </div>

          <Button
            onClick={() => router.push('/onboarding/team/step-2')}
            disabled={!canContinue}
            className="w-full"
          >
            Continue
          </Button>
        </div>
      </OnboardingContainer>
    </div>
  );
}
