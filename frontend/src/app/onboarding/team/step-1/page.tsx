'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { BubbleMultiSelect } from '../../components/BubbleMultiSelect';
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

const LEAD_METHODS = [
  'Inbound Marketing',
  'Outbound Prospecting',
  'Referrals',
  'LinkedIn',
  'Events',
  'Partners',
  'Cold Email',
  'Cold Calls',
];

export default function TeamStep1Page() {
  const router = useRouter();
  const {
    organizationName,
    setOrganizationName,
    industry,
    setIndustry,
    whatSelling,
    setWhatSelling,
    teamSize,
    setTeamSize,
    leadAcquisitionMethods,
    setLeadAcquisitionMethods,
  } = useOnboardingStore();

  const canContinue =
    organizationName.trim().length >= 2 &&
    industry !== '' &&
    whatSelling.trim().length >= 3 &&
    teamSize !== null &&
    teamSize >= 1;

  return (
    <>
      <OnboardingProgress step={1} totalSteps={5} pathLabel="Team Setup" />
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          Tell us about your team
        </h2>

        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium text-foreground mb-1 block">
              Team / Company Name
            </label>
            <Input
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="Acme Sales Team"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-foreground mb-1 block">
              Industry
            </label>
            <Select value={industry} onValueChange={setIndustry}>
              <SelectTrigger>
                <SelectValue placeholder="Select industry" />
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

          <div>
            <label className="text-sm font-medium text-foreground mb-1 block">
              What does your team sell?
            </label>
            <Input
              value={whatSelling}
              onChange={(e) => setWhatSelling(e.target.value)}
              placeholder="e.g. CRM software for real estate teams"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-foreground mb-1 block">
              Team Size
            </label>
            <Input
              type="number"
              min={1}
              value={teamSize ?? ''}
              onChange={(e) => setTeamSize(parseInt(e.target.value) || 0)}
              placeholder="Number of team members"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-foreground mb-1 block">
              How does your team acquire leads?
            </label>
            <BubbleMultiSelect
              options={LEAD_METHODS}
              selected={leadAcquisitionMethods}
              onChange={setLeadAcquisitionMethods}
            />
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
    </>
  );
}
