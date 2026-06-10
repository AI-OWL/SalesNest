'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dumbbell, UserPlus, ClipboardList } from 'lucide-react';
import { OnboardingStepWrapper } from '../../components/OnboardingStepWrapper';
import { FirstActionCard } from '../../components/FirstActionCard';
import { Button } from '@/components/ui/button';

const FIRST_ACTIONS = [
  {
    id: 'practice',
    icon: <Dumbbell className="h-5 w-5" />,
    title: 'Start a Practice Session',
    description: 'Jump into a roleplay with a Hatch prospect.',
    route: '/training',
  },
  {
    id: 'sessions',
    icon: <ClipboardList className="h-5 w-5" />,
    title: 'Review past sessions',
    description: 'See call history and replays.',
    route: '/team',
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
    <OnboardingStepWrapper>
      <div className="space-y-6">
        <div className="text-center">
          <h2 className="text-xl font-bold text-black dark:text-foreground">
            You&apos;re all set!
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            What would you like to do first?
          </p>
        </div>
        <div className="grid gap-3">
          {FIRST_ACTIONS.map((action, index) => (
            <FirstActionCard
              key={action.id}
              icon={action.icon}
              title={action.title}
              description={action.description}
              selected={selected === action.id}
              onClick={() => setSelected(action.id)}
              index={index}
            />
          ))}
        </div>
        <Button
          onClick={handleGo}
          disabled={!selected}
          className="w-full shadow-btn-3d transition-colors duration-100 hover:bg-primary-hover active:shadow-btn-3d-active active:translate-y-[3px]"
          size="lg"
        >
          Let&apos;s Go
        </Button>
      </div>
    </OnboardingStepWrapper>
  );
}
