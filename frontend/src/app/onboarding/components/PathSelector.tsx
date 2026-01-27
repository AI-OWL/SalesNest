'use client';

import { User, Users, Building2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { OnboardingPath } from '@/types/onboarding';

interface PathSelectorProps {
  onSelect: (path: OnboardingPath) => void;
}

const paths = [
  {
    id: 'individual' as OnboardingPath,
    icon: User,
    title: 'Individual',
    description: 'I sell on my own and want to sharpen my skills.',
  },
  {
    id: 'team' as OnboardingPath,
    icon: Users,
    title: 'Team',
    description: 'I lead or belong to a sales team.',
  },
  {
    id: 'organization' as OnboardingPath,
    icon: Building2,
    title: 'Organization',
    description: 'I manage sales across departments or offices.',
  },
];

export function PathSelector({ onSelect }: PathSelectorProps) {
  return (
    <div className="space-y-4">
      <div className="text-center mb-2">
        <p className="text-sm text-muted-foreground">
          How do you work?
        </p>
      </div>
      <div className="grid gap-3">
        {paths.map((path) => {
          const Icon = path.icon;
          return (
            <Card
              key={path.id}
              variant="interactive"
              onClick={() => onSelect(path.id)}
              className="p-0"
            >
              <CardHeader className="flex flex-row items-center gap-4 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-base">{path.title}</CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    {path.description}
                  </CardDescription>
                </div>
              </CardHeader>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
