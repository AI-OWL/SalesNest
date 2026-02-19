'use client';

import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface FirstActionCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  selected: boolean;
  onClick: () => void;
  index?: number;
}

export function FirstActionCard({
  icon,
  title,
  description,
  selected,
  onClick,
  index = 0,
}: FirstActionCardProps) {
  return (
    <Card
      variant="interactive"
      onClick={onClick}
      className={cn(
        'p-0 animate-slide-up',
        selected && 'border-primary ring-2 ring-primary/20'
      )}
      style={{ animationDelay: `${index * 100}ms` }}
    >
      <CardHeader className="flex flex-row items-center gap-3 p-4">
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
            selected
              ? 'bg-primary text-primary-foreground'
              : 'bg-primary/10 text-primary'
          )}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <CardTitle className="text-sm">{title}</CardTitle>
          <CardDescription className="text-xs mt-0.5">
            {description}
          </CardDescription>
        </div>
      </CardHeader>
    </Card>
  );
}
