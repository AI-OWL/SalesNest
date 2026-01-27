'use client';

import { Mail, Database, Pencil } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { ConnectionMethodOption } from '@/types/onboarding';
import { cn } from '@/lib/utils';

interface ConnectionMethodCardProps {
  selected: ConnectionMethodOption | null;
  onSelect: (method: ConnectionMethodOption) => void;
}

const methods = [
  {
    id: 'email' as ConnectionMethodOption,
    icon: Mail,
    title: 'Email Integration',
    description: 'Connect your email to auto-sync conversations.',
  },
  {
    id: 'crm' as ConnectionMethodOption,
    icon: Database,
    title: 'CRM Integration',
    description: 'Connect your CRM for lead and deal sync.',
  },
  {
    id: 'manual' as ConnectionMethodOption,
    icon: Pencil,
    title: 'Manual Entry',
    description: 'Add leads and log activities manually.',
  },
];

export function ConnectionMethodCard({
  selected,
  onSelect,
}: ConnectionMethodCardProps) {
  return (
    <div className="grid gap-3">
      {methods.map((method) => {
        const Icon = method.icon;
        const isSelected = selected === method.id;
        return (
          <Card
            key={method.id}
            variant="interactive"
            onClick={() => onSelect(method.id)}
            className={cn('p-0', isSelected && 'border-primary ring-2 ring-primary/20')}
          >
            <CardHeader className="flex flex-row items-center gap-3 p-4">
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                  isSelected
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-surface-alt text-muted-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <CardTitle className="text-sm">{method.title}</CardTitle>
                <CardDescription className="text-xs">
                  {method.description}
                </CardDescription>
              </div>
            </CardHeader>
          </Card>
        );
      })}
    </div>
  );
}
