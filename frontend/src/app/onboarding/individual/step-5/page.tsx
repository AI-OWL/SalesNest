'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, Database, MessageSquare } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { completeIndividualOnboarding } from '@/lib/onboardingComplete';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { IntegrationCard } from '../../components/IntegrationCard';
import { Button } from '@/components/ui/button';

const INTEGRATIONS = [
  {
    id: 'email',
    name: 'Email',
    description: 'Sync your email conversations',
    icon: <Mail className="h-4 w-4" />,
  },
  {
    id: 'crm',
    name: 'CRM',
    description: 'Connect Salesforce, HubSpot, etc.',
    icon: <Database className="h-4 w-4" />,
  },
  {
    id: 'slack',
    name: 'Slack',
    description: 'Get coaching tips in Slack',
    icon: <MessageSquare className="h-4 w-4" />,
  },
];

export default function IndividualStep5Page() {
  const router = useRouter();
  const { user } = useAuthStore();
  const {
    roleType,
    industries,
    outreachTypes,
    improvementGoals,
    individualWhatSelling,
    individualWhoYouSellTo,
    individualCompanyWebsite,
    integrations,
    setIntegrations,
  } = useOnboardingStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleIntegration(id: string) {
    if (integrations.includes(id)) {
      setIntegrations(integrations.filter((i) => i !== id));
    } else {
      setIntegrations([...integrations, id]);
    }
  }

  async function handleComplete() {
    if (!roleType) return;

    // No user or anonymous user → must create account first
    if (!user || user.is_anonymous) {
      router.push('/onboarding/individual/signup');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await completeIndividualOnboarding({
        role_type: roleType,
        industries,
        outreach_types: outreachTypes,
        improvement_goals: improvementGoals,
        what_selling: individualWhatSelling,
        who_you_sell_to: individualWhoYouSellTo,
        company_website: individualCompanyWebsite || undefined,
        integrations,
        commitment_accepted: true,
      });
      router.replace('/home');
    } catch (err: any) {
      setError(err.message || 'Failed to complete onboarding');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <OnboardingStepWrapper>
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">
            Connect your tools
          </h2>
          <p className="text-sm text-muted-foreground">
            Optional — you can always set these up later.
          </p>
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}
          <div className="grid gap-3">
            {INTEGRATIONS.map((integration) => (
              <IntegrationCard
                key={integration.id}
                name={integration.name}
                description={integration.description}
                icon={integration.icon}
                connected={integrations.includes(integration.id)}
                onToggle={() => toggleIntegration(integration.id)}
              />
            ))}
          </div>
          <Button
            onClick={handleComplete}
            disabled={loading}
            className="w-full shadow-btn-3d transition-colors duration-100 hover:bg-primary-hover active:shadow-btn-3d-active active:translate-y-[3px]"
            size="lg"
          >
            {loading
              ? 'Setting up your Nest...'
              : integrations.length > 0
                ? 'Continue'
                : 'Skip for Now'}
          </Button>
        </div>
      </OnboardingStepWrapper>
    </>
  );
}
