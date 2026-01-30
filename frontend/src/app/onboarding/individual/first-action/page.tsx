'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dumbbell, Target, UserPlus } from 'lucide-react';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { FirstActionCard } from '../../components/FirstActionCard';
import { Button } from '@/components/ui/button';

const FIRST_ACTIONS = [
  {
    id: 'practice',
    icon: <Dumbbell className="h-5 w-5" />,
    title: 'Start a Practice Session',
    description: 'Jump into a roleplay with an AI prospect.',
    route: '/training',
  },
  {
    id: 'lead',
    icon: <Target className="h-5 w-5" />,
    title: 'Add Your First Lead',
    description: 'Import or create a lead to scout.',
    route: '/leads',
  },
  {
    id: 'persona',
    icon: <UserPlus className="h-5 w-5" />,
    title: 'Create a Persona',
    description: 'Build a buyer persona to practice with.',
    route: '/personas',
  },
];

export default function FirstActionPage() {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);

  function handleGo() {
    const action = FIRST_ACTIONS.find((a) => a.id === selected);
    if (action) {
      router.replace(action.route);
    }
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-semibold text-foreground">
          You&apos;re all set!
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          What would you like to do first?
        </p>
      </div>
      <div className="grid gap-3">
        {FIRST_ACTIONS.map((action) => (
          <FirstActionCard
            key={action.id}
            icon={action.icon}
            title={action.title}
            description={action.description}
            selected={selected === action.id}
            onClick={() => setSelected(action.id)}
          />
        ))}
      </div>
      <Button
        onClick={handleGo}
        disabled={!selected}
        className="w-full"
        size="lg"
      >
        Let&apos;s Go
      </Button>
    </div>
  );
}
