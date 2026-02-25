'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GraduationCap, X, Sparkles, Users, BarChart3 } from 'lucide-react';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { HatchLearnMoreModal } from '../../components/HatchLearnMoreModal';
import { Card, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function HatchDecisionPage() {
  const router = useRouter();
  const { setHatchEnabled } = useOnboardingStore();
  const [showLearnMore, setShowLearnMore] = useState(false);

  function handleEnableHatch() {
    setHatchEnabled(true);
    router.push('/onboarding/team/step-5');
  }

  function handleSkipHatch() {
    setHatchEnabled(false);
    router.push('/onboarding/team/step-5');
  }

  return (
    <OnboardingStepWrapper>
      <div className="space-y-6">
        <div className="text-center">
          <h2 className="text-xl font-bold text-foreground">Enable Hatch?</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Hatch is our AI-powered onboarding and coaching program
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Enable Hatch Card */}
          <Card
            className="relative p-6 cursor-pointer border-2 border-primary/20 hover:border-primary hover:shadow-lg transition-all bg-gradient-to-br from-primary/5 to-transparent"
            onClick={handleEnableHatch}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <CardTitle className="text-lg">Enable Hatch</CardTitle>
              </div>

              <CardDescription className="text-sm text-foreground/80">
                Perfect for teams that want to accelerate rep performance from day one.
              </CardDescription>

              <ul className="space-y-2 text-sm text-muted-foreground">
                <li className="flex items-start gap-2">
                  <Sparkles className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                  <span>AI-powered coaching for new hires</span>
                </li>
                <li className="flex items-start gap-2">
                  <Users className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                  <span>Structured onboarding programs</span>
                </li>
                <li className="flex items-start gap-2">
                  <BarChart3 className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                  <span>Track rep progress and readiness</span>
                </li>
              </ul>

              <Button className="w-full mt-2 shadow-btn-3d hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[3px] transition-all duration-100">
                Enable Hatch
              </Button>
            </div>
          </Card>

          {/* Skip Card */}
          <Card
            className="relative p-6 cursor-pointer border hover:border-border-strong hover:shadow-md transition-all"
            onClick={handleSkipHatch}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <X className="h-6 w-6" />
                </div>
                <CardTitle className="text-lg">No thanks</CardTitle>
              </div>

              <CardDescription className="text-sm text-foreground/80">
                Skip for now and focus on core sales training features.
              </CardDescription>

              <p className="text-sm text-muted-foreground">
                You can always enable Hatch later from your team settings when you're ready to
                set up structured onboarding for your reps.
              </p>

              <Button variant="outline" className="w-full mt-2">
                Skip for Now
              </Button>
            </div>
          </Card>
        </div>

        <div className="text-center">
          <button
            onClick={() => setShowLearnMore(true)}
            className="text-sm text-primary hover:underline"
          >
            Learn more about Hatch
          </button>
        </div>
      </div>

      <HatchLearnMoreModal
        open={showLearnMore}
        onClose={() => setShowLearnMore(false)}
      />
    </OnboardingStepWrapper>
  );
}
