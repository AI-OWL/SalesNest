'use client';

import { Check, MessageSquare, Search, Shield, Users, GitBranch } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SalesOutcomeCardProps {
  outcomeKey: string;
  selected: boolean;
  onToggle: () => void;
  className?: string;
}

const OUTCOME_CONFIG: Record<
  string,
  { label: string; description: string; icon: React.ElementType }
> = {
  clear_problem_articulation: {
    label: 'Clear Problem Articulation',
    description: 'Rep clearly identifies and articulates the prospect\'s problem',
    icon: MessageSquare,
  },
  strong_discovery: {
    label: 'Strong Discovery',
    description: 'Rep asks insightful discovery questions',
    icon: Search,
  },
  objections_handled: {
    label: 'Objections Handled Confidently',
    description: 'Rep handles objections without hesitation',
    icon: Shield,
  },
  buyer_engagement: {
    label: 'Buyer Engagement',
    description: 'Prospect asks questions and shows interest',
    icon: Users,
  },
  controlled_conversation_flow: {
    label: 'Controlled Conversation Flow',
    description: 'Rep guides the conversation effectively',
    icon: GitBranch,
  },
};

export function SalesOutcomeCard({
  outcomeKey,
  selected,
  onToggle,
  className,
}: SalesOutcomeCardProps) {
  const config = OUTCOME_CONFIG[outcomeKey];
  if (!config) return null;

  const Icon = config.icon;

  return (
    <button
      onClick={onToggle}
      className={cn(
        'relative flex flex-col items-start gap-3 p-5 rounded-xl border-2 text-left transition-all',
        selected
          ? 'border-primary bg-primary/5 shadow-glow'
          : 'border-border hover:border-primary/50 bg-card',
        className,
      )}
    >
      {selected && (
        <div className="absolute top-3 right-3">
          <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center">
            <Check className="w-4 h-4 text-primary-foreground" />
          </div>
        </div>
      )}
      <div
        className={cn(
          'w-10 h-10 rounded-lg flex items-center justify-center',
          selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <h3 className="font-semibold text-foreground">{config.label}</h3>
        <p className="text-sm text-muted-foreground mt-1">{config.description}</p>
      </div>
    </button>
  );
}
