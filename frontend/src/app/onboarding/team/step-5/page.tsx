'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { completeTeamOnboarding } from '@/lib/onboardingComplete';
import { sendInvitations } from '@/features/invitations/api';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';

export default function TeamStep5Page() {
  const router = useRouter();
  const { user } = useAuthStore();
  const {
    organizationName,
    industry,
    whatSelling,
    teamSize,
    leadAcquisitionMethods,
    connectionMethod,
    teamComparisonEnabled,
    setTeamComparisonEnabled,
    hatchEnabled,
    invitations,
  } = useOnboardingStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleComplete() {
    if (!connectionMethod || !teamSize) return;

    // No user or anonymous user → must create account first
    if (!user || user.is_anonymous) {
      router.push('/onboarding/team/signup');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await completeTeamOnboarding({
        organization_name: organizationName,
        industry,
        what_selling: whatSelling,
        team_size: teamSize,
        lead_acquisition_methods: leadAcquisitionMethods,
        connection_method: connectionMethod,
        team_comparison_enabled: teamComparisonEnabled,
        hatch_enabled: hatchEnabled,
      });

      // Send invitations if any were filled
      const filledInvites = invitations.filter((i) => i.email.trim() !== '');
      if (filledInvites.length > 0) {
        try {
          const emails = filledInvites.map((i) => i.email);
          await sendInvitations(emails, 'rep', hatchEnabled);
        } catch {
          // Non-blocking — invitations can be resent later
        }
      }

      router.replace(hatchEnabled ? '/hatch/admin' : '/dashboard');
    } catch (err: any) {
      setError(err.message || 'Failed to complete onboarding');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <OnboardingProgress step={5} totalSteps={5} pathLabel="Team Setup" />
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            Team Preferences
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Configure how your team uses SalesNest.
          </p>
        </div>

        <div className="space-y-4 rounded-lg border border-border p-4 bg-surface">
          <div className="flex items-start gap-3">
            <Checkbox
              id="comparison"
              checked={teamComparisonEnabled}
              onCheckedChange={(checked) =>
                setTeamComparisonEnabled(checked === true)
              }
            />
            <div>
              <label
                htmlFor="comparison"
                className="text-sm font-medium text-foreground cursor-pointer"
              >
                Enable Team Comparison
              </label>
              <p className="text-xs text-muted-foreground mt-0.5">
                Allow reps to see anonymized performance comparisons with
                teammates.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <p className="text-sm text-destructive">{error}</p>
        )}

        <Button
          onClick={handleComplete}
          disabled={loading}
          className="w-full"
          size="lg"
        >
          {loading ? 'Setting up your team...' : 'Complete Team Setup'}
        </Button>
      </div>
    </>
  );
}
