'use client';

import { User, Users, Building2, ChevronRight } from 'lucide-react';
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
    iconBg: 'bg-primary/10',
    iconText: 'text-primary',
  },
  {
    id: 'team' as OnboardingPath,
    icon: Users,
    title: 'Team',
    description: 'I lead or belong to a sales team.',
    disabled: false,
    iconBg: 'bg-accent/10',
    iconText: 'text-accent',
  },
  {
    id: 'organization' as OnboardingPath,
    icon: Building2,
    title: 'Organization',
    description: 'Contact sales for enterprise setup',
    disabled: true,
    iconBg: 'bg-muted',
    iconText: 'text-muted-foreground',
  },
];

export function PathSelector({ onSelect }: PathSelectorProps) {
  return (
    <div className="space-y-5">
      <div className="mb-2 text-center">
        <p className="text-sm font-medium tracking-wide text-muted-foreground">
          How do you work?
        </p>
      </div>
      <div className="grid gap-3.5">
        {paths.map((path, index) => {
          const Icon = path.icon;
          return (
            <button
              key={path.id}
              type="button"
              onClick={() => !path.disabled && onSelect(path.id)}
              disabled={path.disabled}
              className={`w-full flex items-center gap-4 rounded-2xl border p-5 text-left animate-slide-up transition-all duration-200 ${
                path.disabled
                  ? 'cursor-not-allowed border-border bg-muted/30 opacity-50'
                  : 'cursor-pointer border-[var(--sn-border)] bg-[var(--sn-bg-card)] shadow-card-3d translate-y-0 hover:-translate-y-0.5 hover:border-border-strong hover:bg-muted/30 dark:hover:bg-[var(--sn-bg-hover)] dark:hover:border-[var(--sn-border-md)] active:shadow-card-3d-active active:translate-y-[2px]'
              }`}
              style={{ animationDelay: `${index * 150}ms` }}
            >
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 ring-border/40 ${path.iconBg} ${path.iconText}`}>
                <Icon className="h-6 w-6" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-lg font-semibold text-foreground">{path.title}</p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {path.description}
                </p>
              </div>
              {!path.disabled && (
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
