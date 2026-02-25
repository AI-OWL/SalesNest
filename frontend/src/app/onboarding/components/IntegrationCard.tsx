'use client';

import { Check } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface IntegrationCardProps {
  name: string;
  description: string;
  icon: React.ReactNode;
  connected: boolean;
  onToggle: () => void;
}

export function IntegrationCard({
  name,
  description,
  icon,
  connected,
  onToggle,
}: IntegrationCardProps) {
  return (
    <Card variant={connected ? 'elevated' : 'default'} className={`p-0 transition-shadow ${connected ? 'shadow-glow' : ''}`}>
      <CardHeader className="flex flex-row items-center gap-3 p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-alt">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <CardTitle className="text-sm">{name}</CardTitle>
          <CardDescription className="text-xs">{description}</CardDescription>
        </div>
        <Button
          variant={connected ? 'default' : 'outline'}
          size="sm"
          onClick={onToggle}
        >
          {connected ? (
            <>
              <Check className="h-3 w-3 mr-1" />
              Connected
            </>
          ) : (
            'Connect'
          )}
        </Button>
      </CardHeader>
    </Card>
  );
}
