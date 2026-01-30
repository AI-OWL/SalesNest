'use client';

import { User, Users, Building2, ChevronRight } from 'lucide-react';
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
    disabled: false,
  },
  {
    id: 'team' as OnboardingPath,
    icon: Users,
    title: 'Team',
    description: 'I lead or belong to a sales team.',
    disabled: false,
  },
  {
    id: 'organization' as OnboardingPath,
    icon: Building2,
    title: 'Organization',
    description: 'Contact sales for enterprise setup',
    disabled: true,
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
        {paths.map((path, index) => {
          const Icon = path.icon;
          return (
            <Card
              key={path.id}
              variant="interactive"
              onClick={() => !path.disabled && onSelect(path.id)}
              className={`p-0 animate-slide-up ${
                path.disabled ? 'opacity-50 cursor-not-allowed' : ''
              }`}
              style={{ animationDelay: `${index * 150}ms` }}
            >
              <CardHeader className="flex flex-row items-center gap-4 p-5">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${
                  path.disabled ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'
                }`}>
                  <Icon className="h-6 w-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-lg font-semibold">{path.title}</CardTitle>
                  <CardDescription className="text-sm mt-0.5">
                    {path.description}
                  </CardDescription>
                </div>
                {!path.disabled && (
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                )}
              </CardHeader>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
