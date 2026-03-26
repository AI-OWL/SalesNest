'use client';

import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function IndividualStep4Page() {
  const router = useRouter();
  const {
    individualWhatSelling,
    individualWhoYouSellTo,
    individualCompanyWebsite,
    setIndividualWhatSelling,
    setIndividualWhoYouSellTo,
    setIndividualCompanyWebsite,
  } = useOnboardingStore();

  const canContinue =
    individualWhatSelling.trim().length >= 2 &&
    individualWhoYouSellTo.trim().length >= 2;

  return (
    <>
      <OnboardingStepWrapper>
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">
            Tell us about what you sell
          </h2>
          <p className="text-sm text-muted-foreground">
            This helps us create realistic practice scenarios tailored to your
            world.
          </p>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="what-selling" className="text-sm font-medium">
                What do you sell?
              </Label>
              <Input
                id="what-selling"
                placeholder="e.g. CRM software, insurance plans, marketing services..."
                value={individualWhatSelling}
                onChange={(e) => setIndividualWhatSelling(e.target.value)}
                className="h-11"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="who-sell-to" className="text-sm font-medium">
                Who do you sell to?
              </Label>
              <Input
                id="who-sell-to"
                placeholder="e.g. VP of Sales at mid-market SaaS companies..."
                value={individualWhoYouSellTo}
                onChange={(e) => setIndividualWhoYouSellTo(e.target.value)}
                className="h-11"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="company-website"
                className="text-sm font-medium text-muted-foreground"
              >
                Company website{' '}
                <span className="text-xs">(optional — helps us personalize faster)</span>
              </Label>
              <Input
                id="company-website"
                placeholder="e.g. https://yourcompany.com"
                value={individualCompanyWebsite}
                onChange={(e) => setIndividualCompanyWebsite(e.target.value)}
                className="h-11"
              />
            </div>
          </div>

          <Button
            onClick={() => router.push('/onboarding/individual/step-5')}
            disabled={!canContinue}
            className="w-full shadow-btn-3d transition-colors duration-100 hover:bg-primary-hover active:shadow-btn-3d-active active:translate-y-[3px]"
            size="lg"
          >
            Continue
          </Button>
        </div>
      </OnboardingStepWrapper>
    </>
  );
}
