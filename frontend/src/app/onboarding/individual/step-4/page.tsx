'use client';

import { useRouter } from 'next/navigation';
import { Mail, Database, MessageSquare } from 'lucide-react';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { OnboardingProgress } from '../../components/OnboardingProgress';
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

export default function IndividualStep4Page() {
  const router = useRouter();
  const { integrations, setIntegrations } = useOnboardingStore();

  function toggleIntegration(id: string) {
    if (integrations.includes(id)) {
      setIntegrations(integrations.filter((i) => i !== id));
    } else {
      setIntegrations([...integrations, id]);
    }
  }

  return (
    <>
      <OnboardingProgress step={5} totalSteps={6} pathLabel="Nest Setup" />
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          Connect your tools
        </h2>
        <p className="text-sm text-muted-foreground">
          Optional — you can always set these up later.
        </p>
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
          onClick={() => router.push('/onboarding/individual/step-5')}
          className="w-full"
        >
          {integrations.length > 0 ? 'Continue' : 'Skip for Now'}
        </Button>
      </div>
    </>
  );
}
